import { appendAuditEvent } from '../auth/audit-store';
import { collectExpired, deleteRecords, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  getClass,
  getDivision,
  getStudent,
  linkedContactStudentView,
  listStudentsInDivision,
} from '../roster/roster-store';
import {
  resolveTeacherContext,
  syncLeaveApprovalToAttendance,
  type AttendanceCorrectionRow,
} from '../attendance/attendance-store';

export type LeaveApplicationStatus = 'pending' | 'approved' | 'rejected';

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
};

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

function validateLeaveInput(start_date: string, end_date: string, reason: string) {
  const trimmed = reason.trim();
  if (!trimmed || trimmed.length > 500) return { ok: false as const, code: 'INVALID_INPUT' as const };
  if (!start_date || !end_date || end_date < start_date) {
    return { ok: false as const, code: 'INVALID_INPUT' as const };
  }
  return { ok: true as const, reason: trimmed };
}

async function enrichApplication(kv: KVNamespace, app: LeaveApplication) {
  const student = await getStudent(kv, app.student_id);
  const klass = student ? await getClass(kv, student.class_id) : null;
  const division = student ? await getDivision(kv, student.division_id) : null;
  return {
    ...app,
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
  },
) {
  const view = await linkedContactStudentView(kv, input.userId, input.studentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return { ok: false as const, code: 'FROZEN' as const };
    if (view.code === 'NOT_FOUND') return { ok: false as const, code: 'NOT_FOUND' as const };
    return { ok: false as const, code: 'NOT_LINKED' as const };
  }

  const reason = input.reason.trim();
  if (!reason || reason.length > 500) {
    return { ok: false as const, code: 'INVALID_INPUT' as const };
  }
  if (!input.start_date || !input.end_date || input.end_date < input.start_date) {
    return { ok: false as const, code: 'INVALID_INPUT' as const };
  }

  if (await hasOverlappingPending(kv, input.studentId, input.start_date, input.end_date)) {
    return { ok: false as const, code: 'OVERLAP' as const };
  }

  const now = new Date().toISOString();
  const app: LeaveApplication = {
    id: newId(),
    student_id: input.studentId,
    start_date: input.start_date,
    end_date: input.end_date,
    reason,
    status: 'pending',
    submitted_at: now,
    submitted_by_user_id: input.userId,
    decided_at: null,
    decided_by_user_id: null,
    decided_by_role: null,
    admin_override: false,
  };

  await putJson(kv, appKey(app.id), app);
  await appendStudentIndex(kv, input.studentId, app.id);
  await appendPendingIndex(kv, app.id);
  await appendAllIds(kv, app.id);

  return { ok: true as const, application: await enrichApplication(kv, app) };
}

async function assertLinkedContactOwnsPendingApp(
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
  if (app.status !== 'pending') return { ok: false as const, code: 'NOT_PENDING' as const };
  return { ok: true as const, application: app };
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
  },
) {
  const auth = await assertLinkedContactOwnsPendingApp(kv, input);
  if (!auth.ok) return auth;

  const validated = validateLeaveInput(input.start_date, input.end_date, input.reason);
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
    ...auth.application,
    start_date: input.start_date,
    end_date: input.end_date,
    reason: validated.reason,
  };

  await putJson(kv, appKey(updated.id), updated);
  return { ok: true as const, application: await enrichApplication(kv, updated) };
}

export async function deletePendingLeaveApplication(
  kv: KVNamespace,
  input: { userId: string; studentId: string; applicationId: string },
) {
  const auth = await assertLinkedContactOwnsPendingApp(kv, input);
  if (!auth.ok) return auth;

  await kv.delete(appKey(input.applicationId));
  await removeStudentIndex(kv, input.studentId, input.applicationId);
  await removePendingIndex(kv, input.applicationId);
  await removeAllIds(kv, input.applicationId);

  return { ok: true as const };
}

export async function listLeaveApplicationsForStudent(kv: KVNamespace, studentId: string) {
  const ids = await listStudentApplicationIds(kv, studentId);
  const data = [];
  for (const id of ids) {
    const app = await getApplication(kv, id);
    if (app) data.push(await enrichApplication(kv, app));
  }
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
  const data = [];

  for (const id of pendingIds) {
    const app = await getApplication(kv, id);
    if (!app || !studentIds.has(app.student_id)) continue;
    if (status !== 'all' && app.status !== status) continue;
    data.push(await enrichApplication(kv, app));
  }

  return { ok: true as const, data };
}

export async function listAdminLeaveApplications(
  kv: KVNamespace,
  status: LeaveApplicationStatus | 'all' = 'pending',
) {
  const allIds = (await getJson<string[]>(kv, allIdsKey)) ?? [];
  const data = [];

  for (const id of allIds) {
    const app = await getApplication(kv, id);
    if (!app) continue;
    if (status !== 'all' && app.status !== status) continue;
    data.push(await enrichApplication(kv, app));
  }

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
    const sync = await syncLeaveApprovalToAttendance(kv, {
      student_id: app.student_id,
      start_date: app.start_date,
      end_date: app.end_date,
      actor_user_id: input.userId,
      changed_by: input.role === 'admin' ? 'admin' : 'class_teacher',
      audit_action:
        input.role === 'admin' ? 'attendance.leave_admin_override' : 'attendance.leave_approve',
    });
    if (sync.ok) attendance_corrections = sync.corrections;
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
 * leave are before the cutoff. The attendance marks they produced stay.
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
  const { done, complete } = await deleteRecords(kv, ids, appKey, budget);
  if (done.length > 0) {
    await dropFromIndex(kv, pendingIndexKey, done);
    await dropFromIndex(kv, allIdsKey, done);
  }
  if (complete) await kv.delete(studentIndexKey(studentId));
  else await dropFromIndex(kv, studentIndexKey(studentId), done);
  return { deleted: done.length, complete };
}
