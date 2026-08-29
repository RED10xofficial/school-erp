import type { Context } from 'hono';

import { getAdminStudentProfile } from './student-profile-store';

import type { Env } from '../../env';
import type { AuthVars } from '../../middleware/session-auth';
import { logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import { appendAuditEvent } from '../auth/audit-store';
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
  updateLinkedContact,
  updateSubject,
  updateTeacher,
} from './roster-store';

const FEATURE = 'roster';

function err(code: string, message: string) {
  return { error: { code, message } };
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
  const teacher = await updateTeacher(c.env.KV, pathId(c, 'teacherId'), body);
  if (!teacher) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
  return c.json(teacher);
}

export async function deactivateTeacherRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const teacher = await deactivateTeacher(c.env.KV, pathId(c, 'teacherId'));
  if (!teacher) return c.json(err('NOT_FOUND', 'Teacher not found'), 404);
  return c.json(teacher);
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
  const admin = await deactivateAdmin(c.env.KV, pathId(c, 'adminId'));
  if (!admin) return c.json(err('NOT_FOUND', 'Admin not found'), 404);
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
  const lc = await updateLinkedContact(c.env.KV, pathId(c, 'linkedContactId'), body);
  if (!lc) return c.json(err('NOT_FOUND', 'Linked contact not found'), 404);
  return c.json(lc);
}

export async function deactivateLinkedContactRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const lc = await deactivateLinkedContact(c.env.KV, pathId(c, 'linkedContactId'));
  if (!lc) return c.json(err('NOT_FOUND', 'Linked contact not found'), 404);
  return c.json(lc);
}

export async function listStudentsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ items: await listStudents(c.env.KV) });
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
  try {
    const { student, link, primary } = await createStudent(c.env.KV, {
      name: body.name,
      admission_no: body.admission_no,
      class_id: body.class_id,
      division_id: body.division_id,
      primary_guardian: body.primary_guardian as Parameters<typeof createStudent>[1]['primary_guardian'],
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
  const row = await reassignPrimary(c.env.KV, studentId, linkedContactId);
  if (!row) return c.json(err('NOT_FOUND', 'Student or contact not found'), 404);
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
  let body: { student_id?: string; linked_contact_id?: string; is_primary_guardian?: boolean };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.student_id || !body.linked_contact_id) {
    return c.json(err('VALIDATION_ERROR', 'student_id and linked_contact_id required'), 400);
  }
  try {
    const link = await createStudentLink(c.env.KV, {
      student_id: body.student_id,
      linked_contact_id: body.linked_contact_id,
      is_primary_guardian: body.is_primary_guardian,
    });
    if (!link) return c.json(err('NOT_FOUND', 'Student or contact not found'), 404);
    return c.json(link, 201);
  } catch (e) {
    if (e instanceof Error && e.message === 'PRIMARY_EXISTS') {
      return c.json(err('PRIMARY_EXISTS', 'Student already has a primary guardian'), 422);
    }
    throw e;
  }
}

export async function revokeStudentLinkRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const linkId = pathId(c, 'linkId');
  const ok = await revokeStudentLink(c.env.KV, linkId);
  if (!ok) return c.json(err('NOT_FOUND', 'Link not found'), 404);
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
