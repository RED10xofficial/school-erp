import type { Context } from 'hono';

import { getAdminStudentProfile } from './student-profile-store';
import { countThreadsForAssignments } from '../chat/chat-store';

import type { Env } from '../../env';
import type { AuthVars } from '../../middleware/session-auth';
import { logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import { appendAuditEvent } from '../auth/audit-store';
import { endAllConsents } from '../consent/consent-store';
import { revokeAllSessionsForUser } from '../auth/session-store';
import { findUserById, updateUserPassword } from '../auth/user-store';
import { dropJoinCode } from '../join/join-code-store';
import {
  createClass,
  createClassTeacher,
  createDivision,
  createAdmin,
  createLinkedContact,
  createStudent,
  createStudentLink,
  createSubject,
  createTeacher,
  createTeachingAssignment,
  deleteSubject,
  deleteTeachingAssignment,
  deactivateAdmin,
  deactivateLinkedContact,
  deactivateTeacher,
  getAdmin,
  linkedContactStudentView,
  listAdmins,
  listClassTeachers,
  listClassesWithDivisions,
  linkedStudentNamesByContactId,
  listLinkedContacts,
  listStudents,
  listSubjects,
  listTeachers,
  listTeachingAssignments,
  reassignPrimary,
  revokePrimaryGuardian,
  revokeStudentLink,
  getClass,
  getDivision,
  getLinkedContact,
  getTeacher,
  handOverTeacherWork,
  hasWorkload,
  teacherWorkload,
  updateStudentLinkFlags,
  type GuardianFlags,
  updateLinkedContact,
  updateSubject,
  updateTeacher,
} from './roster-store';
import { dropPeopleOfGuardian } from '../pickup/collector-store';

const FEATURE = 'roster';

function err(code: string, message: string) {
  return { error: { code, message } };
}

const MIN_PASSWORD = 8;

function weakPassword(password: string | undefined): boolean {
  return typeof password !== 'string' || password.length < MIN_PASSWORD;
}

function isDev(env: Env): boolean {
  return String(env.ENVIRONMENT ?? 'dev') === 'dev';
}

/** Ends every session of an account (deactivated or password reset) and records who did it. */
async function endSessionsAndAudit(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
  action: string,
  record: { id: string; user_id: string },
) {
  const revoked = await revokeAllSessionsForUser(c.env.KV, record.user_id);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action,
    meta: { target_id: record.id, target_user_id: record.user_id, sessions_revoked: String(revoked) },
  });
}

/** Office sets a new password for someone locked out; the old one and every session stop working. */
async function resetAccountPassword(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
  action: string,
  record: { id: string; user_id: string; status: string } | null,
): Promise<Response> {
  let body: { password?: string } | null;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  const password = body?.password;
  if (typeof password !== 'string' || weakPassword(password)) {
    return c.json(err('VALIDATION_ERROR', `password must be at least ${MIN_PASSWORD} characters`), 400);
  }
  const user = record ? await findUserById(c.env.KV, record.user_id) : null;
  if (!record || !user) return c.json(err('NOT_FOUND', 'Account not found'), 404);
  if (record.status !== 'active') {
    return c.json(err('ACCOUNT_INACTIVE', 'This account is inactive, so its password cannot be reset'), 422);
  }
  await updateUserPassword(c.env.KV, user, password);
  await endSessionsAndAudit(c, action, record);
  logFeatureSuccess(c, FEATURE, 'reset_account_password', { target_id: record.id });
  return c.body(null, 204);
}

/** Matched route params — absent only on misconfigured routes. */
function pathId(c: Context<{ Bindings: Env; Variables: AuthVars }>, name: string): string {
  return c.req.param(name) ?? '';
}

export async function listTeachersRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listTeachers(c.env.KV) });
}

export async function createTeacherRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { email?: string; display_name?: string; password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.email || !body.display_name || !body.password) {
    return c.json(err('VALIDATION_ERROR', 'email, display_name, password required'), 400);
  }
  if (weakPassword(body.password)) {
    return c.json(err('VALIDATION_ERROR', `password must be at least ${MIN_PASSWORD} characters`), 400);
  }
  try {
    const teacher = await createTeacher(c.env.KV, {
      email: body.email,
      display_name: body.display_name,
      password: body.password,
    });
    logFeatureSuccess(c, FEATURE, 'create_teacher', { duration_ms: Date.now() - start });
    return c.json(teacher, 201);
  } catch (e) {
    logFeatureError(c, FEATURE, 'create_teacher', e);
    if (e instanceof Error && e.message === 'USER_EXISTS') {
      return c.json(err('VALIDATION_ERROR', 'User already exists'), 422);
    }
    throw e;
  }
}

export async function updateTeacherRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { display_name?: string; email?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  let teacher;
  try {
    teacher = await updateTeacher(c.env.KV, pathId(c, 'teacherId'), body);
  } catch (e) {
    if (e instanceof Error && e.message === 'USER_EXISTS') {
      return c.json(err('VALIDATION_ERROR', 'User already exists'), 422);
    }
    throw e;
  }
  if (!teacher) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
  return c.json(teacher);
}

export async function deactivateTeacherRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const teacherId = pathId(c, 'teacherId');
  let body: { handover_to_teacher_id?: unknown } = {};
  try {
    body = (await c.req.json()) ?? {};
  } catch {
    // No body: plain deactivation, allowed only when the teacher holds no active work.
  }
  if (body.handover_to_teacher_id !== undefined && typeof body.handover_to_teacher_id !== 'string') {
    return c.json(err('VALIDATION_ERROR', 'handover_to_teacher_id must be a string'), 400);
  }
  if (!(await getTeacher(c.env.KV, teacherId))) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);

  if (body.handover_to_teacher_id) {
    const res = await runHandover(c, teacherId, body.handover_to_teacher_id);
    if (res) return res;
  } else if (hasWorkload(await teacherWorkload(c.env.KV, teacherId))) {
    return c.json(
      err('HANDOVER_REQUIRED', 'Choose a teacher to take over this teacher’s classes and parent chats first'),
      422,
    );
  }

  const teacher = await deactivateTeacher(c.env.KV, teacherId);
  if (!teacher) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
  await endSessionsAndAudit(c, 'roster.teacher_deactivate', teacher);
  return c.json(teacher);
}

export async function resetTeacherPasswordRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const teacher = await getTeacher(c.env.KV, pathId(c, 'teacherId'));
  return resetAccountPassword(c, 'roster.teacher_password_reset', teacher);
}

/** What a teacher still holds: classes/subjects taught, class-teacher role, and parent chats affected. */
export async function getTeacherHandoverRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const teacherId = pathId(c, 'teacherId');
  if (!(await getTeacher(c.env.KV, teacherId))) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
  const work = await teacherWorkload(c.env.KV, teacherId);
  const kv = c.env.KV;
  const label = async (classId: string, divisionId: string) => {
    const [klass, division] = await Promise.all([getClass(kv, classId), getDivision(kv, divisionId)]);
    return `${klass?.name ?? '—'} · ${division?.name ?? '—'}`;
  };
  const [subjects, threadCount, assignmentRows, classTeacherOf] = await Promise.all([
    listSubjects(kv),
    countThreadsForAssignments(kv, work.teaching_assignments),
    Promise.all(
      work.teaching_assignments.map(async (a) => ({
        id: a.id,
        class_label: await label(a.class_id, a.division_id),
        subject_id: a.subject_id,
      })),
    ),
    work.class_teacher ? label(work.class_teacher.class_id, work.class_teacher.division_id) : null,
  ]);
  return c.json({
    teaching_assignments: assignmentRows.map(({ subject_id, ...row }) => ({
      ...row,
      subject_name: subjects.find((s) => s.id === subject_id)?.name ?? '—',
    })),
    class_teacher_of: classTeacherOf,
    chat_thread_count: threadCount,
  });
}

/** Hands an (often already inactive) teacher's remaining work to another teacher. */
export async function handOverTeacherRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { to_teacher_id?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (typeof body.to_teacher_id !== 'string' || !body.to_teacher_id) {
    return c.json(err('VALIDATION_ERROR', 'to_teacher_id required'), 400);
  }
  const teacherId = pathId(c, 'teacherId');
  if (!(await getTeacher(c.env.KV, teacherId))) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
  const res = await runHandover(c, teacherId, body.to_teacher_id);
  if (res) return res;
  return c.json({ ok: true });
}

/** Runs the handover and audits it; returns an error response, or null on success. */
async function runHandover(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
  fromTeacherId: string,
  toTeacherId: string,
): Promise<Response | null> {
  try {
    const result = await handOverTeacherWork(c.env.KV, fromTeacherId, toTeacherId);
    if (!result) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'roster.teacher_handover',
      meta: {
        from_teacher_id: fromTeacherId,
        to_teacher_id: toTeacherId,
        moved_assignments: String(result.moved_assignments),
        class_teacher_moved: String(result.class_teacher_moved),
      },
    });
    logFeatureSuccess(c, FEATURE, 'teacher_handover', { moved_assignments: result.moved_assignments });
    return null;
  } catch (e) {
    const code = e instanceof Error ? e.message : '';
    const messages: Record<string, string> = {
      HANDOVER_SAME_TEACHER: 'Choose a different teacher to take over',
      HANDOVER_TARGET_INVALID: 'The teacher taking over must be an active teacher',
      CLASS_TEACHER_CONFLICT: 'That teacher is already a class teacher; choose someone else',
    };
    if (messages[code]) return c.json(err(code, messages[code]!), 422);
    throw e;
  }
}

export async function listAdminsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listAdmins(c.env.KV) });
}

export async function createAdminRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { email?: string; display_name?: string; password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.email || !body.display_name || !body.password) {
    return c.json(err('VALIDATION_ERROR', 'email, display_name, password required'), 400);
  }
  if (weakPassword(body.password)) {
    return c.json(err('VALIDATION_ERROR', `password must be at least ${MIN_PASSWORD} characters`), 400);
  }
  try {
    const admin = await createAdmin(c.env.KV, {
      email: body.email,
      display_name: body.display_name,
      password: body.password,
    });
    logFeatureSuccess(c, FEATURE, 'create_admin', { duration_ms: Date.now() - start });
    return c.json(admin, 201);
  } catch (e) {
    logFeatureError(c, FEATURE, 'create_admin', e);
    if (e instanceof Error && e.message === 'USER_EXISTS') {
      return c.json(err('VALIDATION_ERROR', 'User already exists'), 422);
    }
    throw e;
  }
}

export async function deactivateAdminRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const adminId = pathId(c, 'adminId');
  const target = await getAdmin(c.env.KV, adminId);
  if (!target) return c.json(err('NOT_FOUND', 'Admin not found'), 404);
  if (target.user_id === c.get('userId')) {
    return c.json(err('VALIDATION_ERROR', 'You cannot deactivate your own admin account'), 422);
  }
  const admin = await deactivateAdmin(c.env.KV, adminId);
  if (!admin) return c.json(err('NOT_FOUND', 'Admin not found'), 404);
  await endSessionsAndAudit(c, 'roster.admin_deactivate', admin);
  return c.json(admin);
}

export async function listLinkedContactsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const items = await listLinkedContacts(c.env.KV);
  const studentNamesByContact = await linkedStudentNamesByContactId(c.env.KV);
  return c.json({
    items: items.map((lc) => ({
      id: lc.id,
      display_name: lc.display_name,
      email: lc.email,
      phone: lc.phone,
      status: lc.status,
      linked_student_names: studentNamesByContact.get(lc.id) ?? [],
    })),
  });
}

export async function createLinkedContactRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { email?: string; display_name?: string; password?: string; phone?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.email || !body.display_name || !body.password) {
    return c.json(err('VALIDATION_ERROR', 'email, display_name, password required'), 400);
  }
  if (weakPassword(body.password)) {
    return c.json(err('VALIDATION_ERROR', `password must be at least ${MIN_PASSWORD} characters`), 400);
  }
  try {
    const lc = await createLinkedContact(c.env.KV, {
      email: body.email,
      display_name: body.display_name,
      password: body.password,
      phone: body.phone,
    });
    logFeatureSuccess(c, FEATURE, 'create_linked_contact', { duration_ms: Date.now() - start });
    return c.json(lc, 201);
  } catch (e) {
    logFeatureError(c, FEATURE, 'create_linked_contact', e);
    if (e instanceof Error && e.message === 'USER_EXISTS') {
      return c.json(err('VALIDATION_ERROR', 'User already exists'), 422);
    }
    throw e;
  }
}

export async function updateLinkedContactRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { display_name?: string; email?: string; phone?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  let lc;
  try {
    lc = await updateLinkedContact(c.env.KV, pathId(c, 'linkedContactId'), body);
  } catch (e) {
    if (e instanceof Error && e.message === 'USER_EXISTS') {
      return c.json(err('VALIDATION_ERROR', 'User already exists'), 422);
    }
    throw e;
  }
  if (!lc) return c.json(err('NOT_FOUND', 'Linked contact not found'), 404);
  return c.json(lc);
}

export async function deactivateLinkedContactRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const lc = await deactivateLinkedContact(c.env.KV, pathId(c, 'linkedContactId'));
  if (!lc) return c.json(err('NOT_FOUND', 'Linked contact not found'), 404);
  await endSessionsAndAudit(c, 'roster.linked_contact_deactivate', lc);
  return c.json(lc);
}

export async function resetLinkedContactPasswordRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const lc = await getLinkedContact(c.env.KV, pathId(c, 'linkedContactId'));
  const res = await resetAccountPassword(c, 'roster.linked_contact_password_reset', lc);
  // An older slip must not open the account the office has just secured (F50).
  if (lc && res.ok) await dropJoinCode(c.env.KV, lc.id);
  return res;
}

export async function listStudentsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  // `left=1`: also children who have left, for certificates (F42).
  return c.json({ items: await listStudents(c.env.KV, { includeLeft: c.req.query('left') === '1' }) });
}

export async function createStudentRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: {
    name?: string;
    admission_no?: string;
    class_id?: string;
    division_id?: string;
    primary_guardian?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.primary_guardian) {
    return c.json(err('PRIMARY_GUARDIAN_REQUIRED', 'PrimaryGuardian required at student create'), 422);
  }
  if (!body.name || !body.admission_no || !body.class_id || !body.division_id) {
    return c.json(err('VALIDATION_ERROR', 'Missing required student fields'), 400);
  }
  const inlineGuardian = (body.primary_guardian as { create_linked_contact?: { password?: string } })
    .create_linked_contact;
  if (inlineGuardian && weakPassword(inlineGuardian.password)) {
    return c.json(err('VALIDATION_ERROR', `password must be at least ${MIN_PASSWORD} characters`), 400);
  }
  try {
    const { student, link, primary } = await createStudent(c.env.KV, {
      name: body.name,
      admission_no: body.admission_no,
      class_id: body.class_id,
      division_id: body.division_id,
      primary_guardian: body.primary_guardian as Parameters<typeof createStudent>[1]['primary_guardian'],
      // Demo parent sees every new child only in local dev; never with real children's data.
      linkDemoParent: isDev(c.env),
    });
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'roster.student_create',
      meta: { student_id: student.id, primary_link_id: link.id },
    });
    logFeatureSuccess(c, FEATURE, 'create_student', {
      duration_ms: Date.now() - start,
      student_id: student.id,
    });
    return c.json(
      {
        id: student.id,
        name: student.name,
        admission_no: student.admission_no,
        class_id: student.class_id,
        division_id: student.division_id,
        status: student.status,
        primary_guardian: {
          link_id: link.id,
          linked_contact_id: primary.id,
          display_name: primary.display_name,
          link_status: link.status,
        },
      },
      201,
    );
  } catch (e) {
    logFeatureError(c, FEATURE, 'create_student', e);
    if (e instanceof Error && (e.message === 'PRIMARY_REQUIRED' || e.message === 'LC_NOT_FOUND')) {
      const code = e.message === 'LC_NOT_FOUND' ? 'NOT_FOUND' : 'PRIMARY_GUARDIAN_REQUIRED';
      const msg =
        e.message === 'LC_NOT_FOUND' ? 'Linked contact not found' : 'PrimaryGuardian required at student create';
      return c.json(err(code, msg), e.message === 'LC_NOT_FOUND' ? 404 : 422);
    }
    throw e;
  }
}

export async function reassignPrimaryRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { linked_contact_id?: string; consent_purpose?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.linked_contact_id || body.consent_purpose !== 'processing') {
    return c.json(err('VALIDATION_ERROR', 'linked_contact_id and consent required'), 422);
  }
  const studentId = pathId(c, 'studentId');
  const linkedContactId = body.linked_contact_id;
  let row: Awaited<ReturnType<typeof reassignPrimary>>;
  try {
    row = await reassignPrimary(c.env.KV, studentId, linkedContactId);
  } catch (e) {
    if (e instanceof Error && e.message === 'GUARDIAN_RESTRICTED') {
      return c.json(err('GUARDIAN_RESTRICTED', 'Remove the restriction before making this guardian primary'), 422);
    }
    throw e;
  }
  if (!row) return c.json(err('NOT_FOUND', 'Student or contact not found'), 404);
  await endAllConsents(c.env.KV, studentId, 'school'); // F16, F28: the new primary guardian must be asked again.
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'roster.reassign_primary',
    meta: { student_id: studentId, linked_contact_id: linkedContactId },
  });
  logFeatureSuccess(c, FEATURE, 'reassign_primary', {
    duration_ms: Date.now() - start,
    student_id: studentId,
  });
  return c.json(row);
}

export async function createStudentLinkRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { student_id?: string; linked_contact_id?: string; is_primary_guardian?: boolean } & Record<
    string,
    unknown
  >;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.student_id || !body.linked_contact_id) {
    return c.json(err('VALIDATION_ERROR', 'student_id and linked_contact_id required'), 400);
  }
  const flags = parseGuardianFlags(body);
  if (!flags) return c.json(err('VALIDATION_ERROR', 'Guardian flags must be true or false'), 400);
  try {
    const link = await createStudentLink(c.env.KV, {
      student_id: body.student_id,
      linked_contact_id: body.linked_contact_id,
      is_primary_guardian: body.is_primary_guardian,
      ...flags,
    });
    if (!link) return c.json(err('NOT_FOUND', 'Student or contact not found'), 404);
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'roster.create_link',
      meta: { link_id: link.id, student_id: link.student_id, ...flagMeta(flags) },
    });
    return c.json(link, 201);
  } catch (e) {
    const mapped = linkFlagError(e);
    if (mapped) return c.json(err(mapped.code, mapped.message), 422);
    throw e;
  }
}

const FLAG_KEYS = ['is_fee_payer', 'can_pickup', 'is_restricted'] as const;

/** Picks the guardian flags from a body; null when one is present but not a boolean. */
function parseGuardianFlags(body: Record<string, unknown>): Partial<GuardianFlags> | null {
  const out: Partial<GuardianFlags> = {};
  for (const key of FLAG_KEYS) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'boolean') return null;
    out[key] = body[key];
  }
  return out;
}

function flagMeta(flags: Partial<GuardianFlags>): Record<string, string> {
  return Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, String(v)]));
}

function linkFlagError(e: unknown): { code: string; message: string } | null {
  if (!(e instanceof Error)) return null;
  switch (e.message) {
    case 'PRIMARY_EXISTS':
      return { code: 'PRIMARY_EXISTS', message: 'Student already has a primary guardian' };
    case 'LINK_EXISTS':
      return { code: 'LINK_EXISTS', message: 'This contact is already linked to the student' };
    case 'PRIMARY_RESTRICTED':
      return { code: 'PRIMARY_RESTRICTED', message: 'The primary guardian cannot be restricted' };
    case 'GUARDIAN_RESTRICTED':
      return { code: 'GUARDIAN_RESTRICTED', message: 'A restricted guardian cannot pay fees or pick up' };
    default:
      return null;
  }
}

export async function updateStudentLinkFlagsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  const flags = body && typeof body === 'object' ? parseGuardianFlags(body) : null;
  if (!flags || Object.keys(flags).length === 0) {
    return c.json(err('VALIDATION_ERROR', 'Send at least one of is_fee_payer, can_pickup, is_restricted'), 400);
  }
  const linkId = pathId(c, 'linkId');
  try {
    const link = await updateStudentLinkFlags(c.env.KV, linkId, flags);
    if (!link) return c.json(err('NOT_FOUND', 'Link not found'), 404);
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'roster.update_link_flags',
      meta: { link_id: linkId, student_id: link.student_id, ...flagMeta(flags) },
    });
    logFeatureSuccess(c, FEATURE, 'update_link_flags', { link_id: linkId });
    return c.json(link);
  } catch (e) {
    const mapped = linkFlagError(e);
    if (mapped) return c.json(err(mapped.code, mapped.message), 422);
    throw e;
  }
}

export async function revokeStudentLinkRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const linkId = pathId(c, 'linkId');
  const link = await revokeStudentLink(c.env.KV, linkId);
  if (!link) return c.json(err('NOT_FOUND', 'Link not found'), 404);
  await dropPeopleOfGuardian(c.env.KV, link.student_id, link.linked_contact_id);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'roster.revoke_link',
    meta: { link_id: linkId },
  });
  logFeatureSuccess(c, FEATURE, 'revoke_link', { link_id: linkId });
  return c.body(null, 204);
}

export async function revokePrimaryGuardianRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const linkId = pathId(c, 'linkId');
  const link = await revokePrimaryGuardian(c.env.KV, linkId);
  if (!link) return c.json(err('NOT_FOUND', 'Primary link not found'), 404);
  await endAllConsents(c.env.KV, link.student_id, 'school');
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'roster.revoke_primary',
    meta: { link_id: linkId, student_id: link.student_id },
  });
  logFeatureSuccess(c, FEATURE, 'revoke_primary', {
    duration_ms: Date.now() - start,
    student_id: link.student_id,
  });
  return c.json(link);
}

export async function listClassesRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listClassesWithDivisions(c.env.KV) });
}

export async function createClassRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { name?: string; grade?: string; kind?: 'standard' | 'special' };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.name?.trim()) {
    return c.json(err('VALIDATION_ERROR', 'name required'), 400);
  }
  const kind = body.kind === 'special' ? 'special' : 'standard';
  if (kind === 'standard' && !body.grade?.trim()) {
    return c.json(err('VALIDATION_ERROR', 'grade required for standard classes'), 400);
  }
  return c.json(
    await createClass(c.env.KV, { name: body.name, grade: body.grade, kind }),
    201,
  );
}

export async function createDivisionRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { name?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.name) return c.json(err('VALIDATION_ERROR', 'name required'), 400);
  const division = await createDivision(c.env.KV, pathId(c, 'classId'), body.name);
  if (!division) return c.json(err('NOT_FOUND', 'Class not found'), 404);
  return c.json(division, 201);
}

export async function listSubjectsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listSubjects(c.env.KV) });
}

export async function createSubjectRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { name?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.name) return c.json(err('VALIDATION_ERROR', 'name required'), 400);
  return c.json(await createSubject(c.env.KV, body.name), 201);
}

export async function updateSubjectRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { name?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.name?.trim()) return c.json(err('VALIDATION_ERROR', 'name required'), 400);
  const subject = await updateSubject(c.env.KV, pathId(c, 'subjectId'), body.name);
  if (!subject) return c.json(err('NOT_FOUND', 'Subject not found'), 404);
  return c.json(subject);
}

export async function deleteSubjectRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const subjectId = pathId(c, 'subjectId');
  const result = await deleteSubject(c.env.KV, subjectId);
  if (result === 'not_found') return c.json(err('NOT_FOUND', 'Subject not found'), 404);
  if (result === 'in_use') {
    return c.json(
      err('SUBJECT_IN_USE', 'Remove teaching assignments for this subject before deleting it'),
      422,
    );
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'roster.delete_subject',
    meta: { subject_id: subjectId },
  });
  logFeatureSuccess(c, FEATURE, 'delete_subject', { subject_id: subjectId });
  return c.body(null, 204);
}

export async function listClassTeachersRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listClassTeachers(c.env.KV) });
}

export async function createClassTeacherRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { teacher_id?: string; class_id?: string; division_id?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.teacher_id || !body.class_id || !body.division_id) {
    return c.json(err('VALIDATION_ERROR', 'teacher_id, class_id, division_id required'), 400);
  }
  const row = await createClassTeacher(c.env.KV, {
    teacher_id: body.teacher_id,
    class_id: body.class_id,
    division_id: body.division_id,
  });
  if (!row) return c.json(err('NOT_FOUND', 'Teacher, class, or division not found'), 404);
  return c.json(row, 201);
}

export async function listTeachingAssignmentsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listTeachingAssignments(c.env.KV) });
}

export async function createTeachingAssignmentRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: {
    teacher_id?: string;
    class_id?: string;
    division_id?: string;
    subject_id?: string;
    starts_on?: string;
    ends_on?: string | null;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.teacher_id || !body.class_id || !body.division_id || !body.subject_id || !body.starts_on) {
    return c.json(err('VALIDATION_ERROR', 'Missing required assignment fields'), 400);
  }
  const row = await createTeachingAssignment(c.env.KV, {
    teacher_id: body.teacher_id,
    class_id: body.class_id,
    division_id: body.division_id,
    subject_id: body.subject_id,
    starts_on: body.starts_on,
    ends_on: body.ends_on,
  });
  if (!row) return c.json(err('NOT_FOUND', 'Assignment target not found'), 404);
  return c.json(row, 201);
}

export async function deleteTeachingAssignmentRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const assignmentId = pathId(c, 'assignmentId');
  const ok = await deleteTeachingAssignment(c.env.KV, assignmentId);
  if (!ok) return c.json(err('NOT_FOUND', 'Teaching assignment not found'), 404);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'roster.delete_teaching_assignment',
    meta: { assignment_id: assignmentId },
  });
  logFeatureSuccess(c, FEATURE, 'delete_teaching_assignment', { assignment_id: assignmentId });
  return c.body(null, 204);
}

export async function getAdminStudentProfileRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const profile = await getAdminStudentProfile(c.env.KV, pathId(c, 'studentId'));
  if (!profile) return c.json(err('NOT_FOUND', 'Student not found'), 404);
  logFeatureSuccess(c, FEATURE, 'student_profile');
  return c.json(profile);
}

export async function getLinkedContactStudentRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const result = await linkedContactStudentView(c.env.KV, c.get('userId'), pathId(c, 'studentId'));
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Student not found'), 404);
    if (result.code === 'FROZEN') return c.json(err('FROZEN', 'Student access is frozen'), 403);
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }
  return c.json(result.view);
}
