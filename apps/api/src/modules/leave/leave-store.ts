import { addDays } from '../../lib/dated-keys';
import { appendAuditEvent } from '../auth/audit-store';
import { todayIst } from '../fees/fees-store';
import { claimFiles, dropFiles, getFileRecord, planFileDeletion, takeFiles, type FileRef } from '../files/file-store';
import { collectExpired, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  getClass,
  getDivision,
  getStudent,
  linkedContactStudentView,
  listStudentsInDivision,
} from '../roster/roster-store';
import {
  resolveTeacherContext,
  syncHalfLeaveToAttendance,
  syncLeaveApprovalToAttendance,
  type AttendanceCorrectionRow,
  type DayHalf,
} from '../attendance/attendance-store';

export type LeaveApplicationStatus = 'pending' | 'approved' | 'rejected';

/** Half a day only for a leave of one day (F49). */
export type DayPart = 'full' | DayHalf;
export const DAY_PARTS: readonly DayPart[] = ['full', 'morning', 'afternoon'];

/** Medical certificates are deleted this many days after the last day of leave (F49). */
export const CERTIFICATE_DAYS = 30;
const MAX_LEAVE_DAYS = 366;
/** Newest applications looked at per child in the class teacher's list. */
const RECENT_PER_CHILD = 10;

export type LeaveApplication = {
  id: string;
  student_id: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: LeaveApplicationStatus;
  submitted_at: string;
  submitted_by_user_id: string;
  decided_at: string | null;
  decided_by_user_id: string | null;
  decided_by_role: 'class_teacher' | 'admin' | null;
  admin_override: boolean;
  /** Missing in applications from before F49: the whole day. */
  day_part?: DayPart;
  certificates?: Certificate[];
};

/** Without the file name, as that can already tell what the child has. `added` is a date in India. */
type Certificate = { id: string; added: string };

const appKey = (id: string) => `leave:app:${id}`;
const studentIndexKey = (studentId: string) => `leave:student:${studentId}:ids`;
const pendingIndexKey = 'leave:pending-ids';
const allIdsKey = 'leave:all-ids';

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function newId(): string {
  return `leave_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

async function listStudentApplicationIds(kv: KVNamespace, studentId: string): Promise<string[]> {
  return (await getJson<string[]>(kv, studentIndexKey(studentId))) ?? [];
}

async function getApplication(kv: KVNamespace, id: string): Promise<LeaveApplication | null> {
  return getJson<LeaveApplication>(kv, appKey(id));
}

async function appendStudentIndex(kv: KVNamespace, studentId: string, appId: string): Promise<void> {
  const ids = await listStudentApplicationIds(kv, studentId);
  if (!ids.includes(appId)) {
    ids.unshift(appId);
    await putJson(kv, studentIndexKey(studentId), ids);
  }
}

async function appendPendingIndex(kv: KVNamespace, appId: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, pendingIndexKey)) ?? [];
  if (!ids.includes(appId)) {
    ids.unshift(appId);
    await putJson(kv, pendingIndexKey, ids);
  }
}

async function appendAllIds(kv: KVNamespace, appId: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, allIdsKey)) ?? [];
  if (!ids.includes(appId)) {
    ids.unshift(appId);
    await putJson(kv, allIdsKey, ids);
  }
}

async function removePendingIndex(kv: KVNamespace, appId: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, pendingIndexKey)) ?? [];
  const next = ids.filter((id) => id !== appId);
  await putJson(kv, pendingIndexKey, next);
}

async function removeStudentIndex(kv: KVNamespace, studentId: string, appId: string): Promise<void> {
  const ids = await listStudentApplicationIds(kv, studentId);
  await putJson(
    kv,
    studentIndexKey(studentId),
    ids.filter((id) => id !== appId),
  );
}

async function removeAllIds(kv: KVNamespace, appId: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, allIdsKey)) ?? [];
  await putJson(
    kv,
    allIdsKey,
    ids.filter((id) => id !== appId),
  );
}

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value);

function validateLeaveInput(start_date: string, end_date: string, reason: string, day_part: DayPart) {
  const trimmed = reason.trim();
  if (!trimmed || trimmed.length > 500) return { ok: false as const, code: 'INVALID_INPUT' as const };
  if (!isDate(start_date) || !isDate(end_date) || end_date < start_date) {
    return { ok: false as const, code: 'INVALID_INPUT' as const };
  }
  if (end_date >= addDays(start_date, MAX_LEAVE_DAYS) || start_date > addDays(todayIst(), MAX_LEAVE_DAYS)) {
    return { ok: false as const, code: 'INVALID_INPUT' as const };
  }
  if (day_part !== 'full' && start_date !== end_date) return { ok: false as const, code: 'INVALID_INPUT' as const };
  return { ok: true as const, reason: trimmed };
}

/** Certificates can be added until the last one would be deleted anyway. */
const certificatesOpen = (app: LeaveApplication) =>
  app.status !== 'rejected' && todayIst() <= addDays(app.end_date, CERTIFICATE_DAYS);

/** The last day a certificate can be opened; one that comes after the leave is kept just as long. */
const lastDay = (app: LeaveApplication, { added }: Certificate) =>
  addDays(app.end_date > added ? app.end_date : added, CERTIFICATE_DAYS);

const openCertificates = (app: LeaveApplication): Certificate[] =>
  (app.certificates ?? []).filter((certificate) => todayIst() <= lastDay(app, certificate));

/** Plans the deletion of each certificate of `after`, in place of what was planned for `before`. */
async function planCertificates(kv: KVNamespace, after: LeaveApplication, before?: LeaveApplication): Promise<void> {
  const planned = new Map((before?.certificates ?? []).map((c) => [c.id, lastDay(before!, c)]));
  const next = new Map((after.certificates ?? []).map((c) => [c.id, lastDay(after, c)]));
  for (const id of new Set([...next.keys(), ...planned.keys()])) {
    await planFileDeletion(kv, id, next.get(id) ?? null, planned.get(id));
  }
}

async function certificatesOf(kv: KVNamespace, app: LeaveApplication): Promise<FileRef[]> {
  const rows = await Promise.all(openCertificates(app).map(({ id }) => getFileRecord(kv, id)));
  return rows.flatMap((row) => (row ? [{ id: row.id, name: row.name, type: row.type, size: row.size }] : []));
}

async function enrichApplication(kv: KVNamespace, app: LeaveApplication) {
  const student = await getStudent(kv, app.student_id);
  const klass = student ? await getClass(kv, student.class_id) : null;
  const division = student ? await getDivision(kv, student.division_id) : null;
  const certificates = await certificatesOf(kv, app);
  return {
    ...app,
    day_part: app.day_part ?? 'full',
    certificates,
    /** By then all of them are gone. */
    certificates_until: certificates.length > 0 ? openCertificates(app).map((c) => lastDay(app, c)).sort().at(-1)! : null,
    can_change_certificates: certificatesOpen(app),
    student_display_name: student?.name ?? '',
    admission_no: student?.admission_no ?? '',
    class_name: klass?.name ?? '',
    division_name: division?.name ?? '',
  };
}

async function hasOverlappingPending(
  kv: KVNamespace,
  studentId: string,
  startDate: string,
  endDate: string,
  excludeId?: string,
): Promise<boolean> {
  const ids = await listStudentApplicationIds(kv, studentId);
  await Promise.all(ids.map((id) => getApplication(kv, id)));
  for (const id of ids) {
    if (excludeId && id === excludeId) continue;
    const app = await getApplication(kv, id);
    if (!app || app.status !== 'pending') continue;
    if (rangesOverlap(startDate, endDate, app.start_date, app.end_date)) return true;
  }
  return false;
}

export async function createLeaveApplication(
  kv: KVNamespace,
  input: {
    userId: string;
    studentId: string;
    start_date: string;
    end_date: string;
    reason: string;
    day_part?: DayPart;
    /** Ids of files this user has uploaded. */
    files?: unknown;
  },
) {
  const view = await linkedContactStudentView(kv, input.userId, input.studentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return { ok: false as const, code: 'FROZEN' as const };
    if (view.code === 'NOT_FOUND') return { ok: false as const, code: 'NOT_FOUND' as const };
    return { ok: false as const, code: 'NOT_LINKED' as const };
  }

  const day_part = input.day_part ?? 'full';
  const validated = validateLeaveInput(input.start_date, input.end_date, input.reason, day_part);
  if (!validated.ok) return validated;

  if (await hasOverlappingPending(kv, input.studentId, input.start_date, input.end_date)) {
    return { ok: false as const, code: 'OVERLAP' as const };
  }

  const files = await takeFiles(kv, input.userId, input.files);
  if (!files) return { ok: false as const, code: 'BAD_FILES' as const };

  const now = new Date().toISOString();
  const app: LeaveApplication = {
    id: newId(),
    student_id: input.studentId,
    start_date: input.start_date,
    end_date: input.end_date,
    day_part,
    reason: validated.reason,
    status: 'pending',
    submitted_at: now,
    submitted_by_user_id: input.userId,
    decided_at: null,
    decided_by_user_id: null,
    decided_by_role: null,
    admin_override: false,
    certificates: files.map((file) => ({ id: file.id, added: todayIst() })),
  };

  await putJson(kv, appKey(app.id), app);
  await planCertificates(kv, app);
  await claimFiles(kv, files, { kind: 'leave', id: app.id });
  await appendStudentIndex(kv, input.studentId, app.id);
  await appendPendingIndex(kv, app.id);
  await appendAllIds(kv, app.id);

  return { ok: true as const, application: await enrichApplication(kv, app) };
}

async function linkedContactApplication(
  kv: KVNamespace,
  input: { userId: string; studentId: string; applicationId: string },
) {
  const view = await linkedContactStudentView(kv, input.userId, input.studentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return { ok: false as const, code: 'FROZEN' as const };
    if (view.code === 'NOT_FOUND') return { ok: false as const, code: 'NOT_FOUND' as const };
    return { ok: false as const, code: 'NOT_LINKED' as const };
  }

  const app = await getApplication(kv, input.applicationId);
  if (!app) return { ok: false as const, code: 'NOT_FOUND' as const };
  if (app.student_id !== input.studentId) {
    return { ok: false as const, code: 'FORBIDDEN' as const };
  }
  return { ok: true as const, application: app };
}

async function assertLinkedContactOwnsPendingApp(kv: KVNamespace, input: Parameters<typeof linkedContactApplication>[1]) {
  const own = await linkedContactApplication(kv, input);
  if (own.ok && own.application.status !== 'pending') return { ok: false as const, code: 'NOT_PENDING' as const };
  return own;
}

/**
 * F49 — the certificates of a leave, as a whole new list. Also after approval: a family often gets
 * the certificate only when the child is well again.
 */
export async function setLeaveCertificates(
  kv: KVNamespace,
  input: { userId: string; studentId: string; applicationId: string; files: unknown[] },
) {
  const own = await linkedContactApplication(kv, input);
  if (!own.ok) return own;
  const app = own.application;
  if (!certificatesOpen(app)) return { ok: false as const, code: 'CLOSED' as const };
  const before = await certificatesOf(kv, app);
  const files = await takeFiles(kv, input.userId, input.files, before);
  if (!files) return { ok: false as const, code: 'BAD_FILES' as const };
  const updated: LeaveApplication = {
    ...app,
    certificates: files.map(
      (file) => app.certificates?.find((old) => old.id === file.id) ?? { id: file.id, added: todayIst() },
    ),
  };
  await putJson(kv, appKey(app.id), updated);
  await planCertificates(kv, updated, app);
  await claimFiles(kv, files, { kind: 'leave', id: app.id }, before);
  return { ok: true as const, application: await enrichApplication(kv, updated) };
}

/** The guardians of the child, the class teacher and the office; no other teacher. */
export async function mayOpenCertificate(
  kv: KVNamespace,
  who: { userId: string; isAdmin: boolean; activeMode: string | null; activeStudentId: string | null },
  applicationId: string,
  fileId: string,
): Promise<boolean> {
  const app = await getApplication(kv, applicationId);
  if (!app || !openCertificates(app).some((certificate) => certificate.id === fileId)) return false;
  if (who.activeMode === 'LinkedContact') return (await linkedContactStudentView(kv, who.userId, app.student_id)).ok;
  if (who.isAdmin) return true;
  return who.activeMode === 'Teacher' && (await assertTeacherForStudent(kv, who.userId, app.student_id)).ok;
}

/** With an application that is deleted. */
async function dropCertificates(kv: KVNamespace, app: LeaveApplication): Promise<void> {
  if (!app.certificates?.length) return;
  await dropFiles(kv, app.certificates);
  await planCertificates(kv, { ...app, certificates: [] }, app);
}

export async function updatePendingLeaveApplication(
  kv: KVNamespace,
  input: {
    userId: string;
    studentId: string;
    applicationId: string;
    start_date: string;
    end_date: string;
    reason: string;
    /** Missing from an app of before F49. */
    day_part?: DayPart;
  },
) {
  const auth = await assertLinkedContactOwnsPendingApp(kv, input);
  if (!auth.ok) return auth;

  const { application: app } = auth;
  const day_part = input.day_part ?? (input.start_date === input.end_date ? (app.day_part ?? 'full') : 'full');
  const validated = validateLeaveInput(input.start_date, input.end_date, input.reason, day_part);
  if (!validated.ok) return validated;

  if (
    await hasOverlappingPending(
      kv,
      input.studentId,
      input.start_date,
      input.end_date,
      input.applicationId,
    )
  ) {
    return { ok: false as const, code: 'OVERLAP' as const };
  }

  const updated: LeaveApplication = {
    ...app,
    start_date: input.start_date,
    end_date: input.end_date,
    day_part,
    reason: validated.reason,
  };

  await putJson(kv, appKey(updated.id), updated);
  await planCertificates(kv, updated, app);
  return { ok: true as const, application: await enrichApplication(kv, updated) };
}

export async function deletePendingLeaveApplication(
  kv: KVNamespace,
  input: { userId: string; studentId: string; applicationId: string },
) {
  const auth = await assertLinkedContactOwnsPendingApp(kv, input);
  if (!auth.ok) return auth;

  await kv.delete(appKey(input.applicationId));
  await dropCertificates(kv, auth.application);
  await removeStudentIndex(kv, input.studentId, input.applicationId);
  await removePendingIndex(kv, input.applicationId);
  await removeAllIds(kv, input.applicationId);

  return { ok: true as const };
}

export async function listLeaveApplicationsForStudent(kv: KVNamespace, studentId: string) {
  const ids = await listStudentApplicationIds(kv, studentId);
  const apps = await Promise.all(ids.map((id) => getApplication(kv, id)));
  const data = await Promise.all(apps.flatMap((app) => (app ? [enrichApplication(kv, app)] : [])));
  return { ok: true as const, data };
}

export async function listTeacherLeaveApplications(
  kv: KVNamespace,
  userId: string,
  status: LeaveApplicationStatus | 'all' = 'pending',
) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) return { ok: false as const, code: ctx.code };

  const students = await listStudentsInDivision(kv, ctx.classTeacher.division_id);
  const studentIds = new Set(students.map((s) => s.id));
  const pendingIds = (await getJson<string[]>(kv, pendingIndexKey)) ?? [];
  const apps = await Promise.all(pendingIds.map((id) => getApplication(kv, id)));
  const data = await Promise.all(
    apps.flatMap((app) => (app && studentIds.has(app.student_id) && (status === 'all' || app.status === status) ? [enrichApplication(kv, app)] : [])),
  );

  return { ok: true as const, data };
}

/** F49 — the class teacher's answered applications whose certificates may still be there or come. */
export async function listRecentLeaveOfClass(kv: KVNamespace, userId: string) {
  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) return { ok: false as const, code: ctx.code };
  const since = addDays(todayIst(), -CERTIFICATE_DAYS);
  const students = await listStudentsInDivision(kv, ctx.classTeacher.division_id);
  const perChild = await Promise.all(
    students.map(async (student) => {
      const ids = (await listStudentApplicationIds(kv, student.id)).slice(0, RECENT_PER_CHILD);
      const apps = await Promise.all(ids.map((id) => getApplication(kv, id)));
      return apps.filter((app) => app && app.status !== 'pending' && app.end_date >= since);
    }),
  );
  const recent = perChild.flat().sort((a, b) => b!.start_date.localeCompare(a!.start_date));
  return { ok: true as const, data: await Promise.all(recent.map((app) => enrichApplication(kv, app!))) };
}

export async function listAdminLeaveApplications(
  kv: KVNamespace,
  status: LeaveApplicationStatus | 'all' = 'pending',
) {
  const allIds = (await getJson<string[]>(kv, allIdsKey)) ?? [];
  const apps = await Promise.all(allIds.map((id) => getApplication(kv, id)));
  const data = await Promise.all(
    apps.flatMap((app) => (app && (status === 'all' || app.status === status) ? [enrichApplication(kv, app)] : [])),
  );

  return { ok: true as const, data };
}

async function assertTeacherForStudent(kv: KVNamespace, userId: string, studentId: string) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };

  const ctx = await resolveTeacherContext(kv, userId);
  if (!ctx.ok) return { ok: false as const, code: ctx.code };
  if (ctx.classTeacher.division_id !== student.division_id) {
    return { ok: false as const, code: 'FORBIDDEN' as const };
  }
  return { ok: true as const, student };
}

export async function decideLeaveApplication(
  kv: KVNamespace,
  input: {
    applicationId: string;
    userId: string;
    decision: 'approve' | 'reject';
    role: 'class_teacher' | 'admin';
  },
) {
  const app = await getApplication(kv, input.applicationId);
  if (!app) return { ok: false as const, code: 'NOT_FOUND' as const };
  if (app.status !== 'pending') return { ok: false as const, code: 'NOT_PENDING' as const };

  if (input.role === 'class_teacher') {
    const auth = await assertTeacherForStudent(kv, input.userId, app.student_id);
    if (!auth.ok) return auth;
  }

  const now = new Date().toISOString();
  const approved = input.decision === 'approve';
  const updated: LeaveApplication = {
    ...app,
    status: approved ? 'approved' : 'rejected',
    decided_at: now,
    decided_by_user_id: input.userId,
    decided_by_role: input.role,
    admin_override: input.role === 'admin',
  };

  await putJson(kv, appKey(app.id), updated);
  await removePendingIndex(kv, app.id);

  let attendance_corrections: AttendanceCorrectionRow[] = [];
  if (approved) {
    const by = {
      student_id: app.student_id,
      actor_user_id: input.userId,
      changed_by: input.role,
      audit_action:
        input.role === 'admin' ? 'attendance.leave_admin_override' : 'attendance.leave_approve',
    };
    if (app.day_part && app.day_part !== 'full') {
      attendance_corrections = await syncHalfLeaveToAttendance(kv, { ...by, date: app.start_date, half: app.day_part });
    } else {
      const sync = await syncLeaveApprovalToAttendance(kv, { ...by, start_date: app.start_date, end_date: app.end_date });
      if (sync.ok) attendance_corrections = sync.corrections;
    }
  }

  const auditAction =
    input.role === 'admin'
      ? approved
        ? 'leave.admin_approve'
        : 'leave.admin_reject'
      : approved
        ? 'leave.approve'
        : 'leave.reject';

  await appendAuditEvent(kv, {
    actorUserId: input.userId,
    action: auditAction,
    meta: {
      application_id: app.id,
      student_id: app.student_id,
      start_date: app.start_date,
      end_date: app.end_date,
      day_part: app.day_part ?? 'full',
      decision: input.decision,
      admin_override: input.role === 'admin' ? 'true' : 'false',
    },
  });

  return {
    ok: true as const,
    application: await enrichApplication(kv, updated),
    attendance_corrections,
  };
}

export async function getLeaveApplication(kv: KVNamespace, id: string) {
  const app = await getApplication(kv, id);
  if (!app) return { ok: false as const, code: 'NOT_FOUND' as const };
  return { ok: true as const, application: await enrichApplication(kv, app) };
}

/**
 * F29 — deletes leave applications, reasons included, once both the submission and the last day of
 * leave are before the cutoff. Certificates (F49) are long gone by then. The attendance marks they produced stay.
 */
export async function purgeLeaveApplications(
  kv: KVNamespace,
  cutoff: string,
  budget: OpBudget,
): Promise<{ deleted: number; complete: boolean }> {
  if (!budget.take(5)) return { deleted: 0, complete: false };
  const expired = await collectExpired<LeaveApplication>(
    kv,
    ((await getJson<string[]>(kv, allIdsKey)) ?? []).reverse(),
    appKey,
    (app) => app.submitted_at,
    cutoff,
    budget,
    (app) => app.end_date,
  );
  const byStudent = new Map<string, string[]>();
  for (const app of expired.rows) {
    await kv.delete(appKey(app.id));
    byStudent.set(app.student_id, [...(byStudent.get(app.student_id) ?? []), app.id]);
  }
  for (const [studentId, ids] of byStudent) await dropFromIndex(kv, studentIndexKey(studentId), ids);
  if (expired.ids.length > 0) {
    await dropFromIndex(kv, pendingIndexKey, expired.ids);
    await dropFromIndex(kv, allIdsKey, expired.ids);
  }
  return { deleted: expired.rows.length, complete: expired.complete };
}

export async function countStudentLeave(kv: KVNamespace, studentId: string): Promise<number> {
  return (await listStudentApplicationIds(kv, studentId)).length;
}

/** F31 — deletes a child's leave applications. Leave days stay marked in the attendance register. */
export async function eraseStudentLeave(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(7)) return { deleted: 0, complete: false };
  const ids = await listStudentApplicationIds(kv, studentId);
  const done: string[] = [];
  let complete = true;
  for (const id of ids) {
    // The application, and at most five certificates with their notes.
    if (!budget.take(8)) {
      complete = false;
      break;
    }
    const app = await getApplication(kv, id);
    await kv.delete(appKey(id));
    if (app) await dropCertificates(kv, app);
    done.push(id);
  }
  if (done.length > 0) {
    await dropFromIndex(kv, pendingIndexKey, done);
    await dropFromIndex(kv, allIdsKey, done);
  }
  if (complete) await kv.delete(studentIndexKey(studentId));
  else await dropFromIndex(kv, studentIndexKey(studentId), done);
  return { deleted: done.length, complete };
}
