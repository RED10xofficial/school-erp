import type { Context } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logAuthFailure, logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import type { AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyAttendance } from '../push/notify';
import {
  findLinkedContactByUserId,
  hasLinkedStudentsForContact,
  linkedContactStudentView,
  selectableStudentIdsForContact,
} from '../roster/roster-store';
import {
  adminOverrideAttendance,
  getAdminAttendanceDay,
  getAdminAttendanceSchoolDay,
  getAdminDivisionAttendanceRange,
  getAdminSchoolAttendanceRange,
  getAdminStudentAttendanceHistory,
  getTeacherAttendanceSheet,
  listLinkedContactAttendance,
  listLinkedContactAttendanceMonth,
  isValidAttendanceMonth,
  patchTeacherAttendanceMark,
  submitTeacherAttendanceDay,
  type AttendanceMarkStatus,
} from './attendance-store';
import { childLowAttendance, classLowAttendance, schoolLowAttendance, setLowLimit } from './low-attendance';

const FEATURE = 'attendance';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function pathId(c: Context<{ Bindings: Env; Variables: AuthVars }>, name: string): string {
  return c.req.param(name) ?? '';
}

/** HH:MM the child arrived, `null` for not late; leaving it out keeps the saved time. */
const lateSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullish();

const LATE_FUTURE = err('LATE_FUTURE', 'The arrival time has not come yet');

const MARK_STATUSES = new Set<AttendanceMarkStatus>(['present', 'absent', 'leave']);

function logAttendanceFailure(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
  action: string,
  reason: string,
  fields: Record<string, unknown> = {},
) {
  logFeatureError(c, FEATURE, action, reason, fields);
}

export async function getTeacherAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const date = c.req.query('date')?.trim();
  if (!date) return c.json(err('VALIDATION_ERROR', 'date is required'), 400);

  const result = await getTeacherAttendanceSheet(
    c.env.KV,
    c.get('userId'),
    date,
    c.req.query('division_id')?.trim() || undefined,
  );
  if (!result.ok) {
    return c.json(err('FORBIDDEN', 'ClassTeacher not assigned for this class'), 403);
  }
  return c.json(result.sheet);
}

export async function putTeacherAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { date?: string; division_id?: unknown; marks?: Array<{ student_id?: string; status?: string; late_at?: unknown }> };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  if (!body.date || !Array.isArray(body.marks) || body.marks.length === 0) {
    return c.json(err('VALIDATION_ERROR', 'date and marks are required'), 400);
  }

  const marks = [];
  for (const row of body.marks) {
    const studentId = row.student_id?.trim();
    const status = row.status?.trim() as AttendanceMarkStatus;
    const late = lateSchema.safeParse(row.late_at);
    if (!studentId || !status || !MARK_STATUSES.has(status) || !late.success) {
      return c.json(err('VALIDATION_ERROR', 'Invalid mark row'), 422);
    }
    marks.push({ student_id: studentId, status, late_at: late.data });
  }

  const result = await submitTeacherAttendanceDay(c.env.KV, c.get('userId'), {
    date: body.date,
    division_id: typeof body.division_id === 'string' ? body.division_id : undefined,
    marks,
  });
  if (!result.ok) {
    if (result.code === 'NO_CLASS_TEACHER' || result.code === 'NOT_TEACHER' || result.code === 'FORBIDDEN') {
      logAttendanceFailure(c, 'submit_day', result.code, { date: body.date });
      return c.json(err('FORBIDDEN', 'ClassTeacher not assigned for this class'), 403);
    }
    if (result.code === 'LATE_FUTURE') {
      logAttendanceFailure(c, 'submit_day', result.code, { date: body.date });
      return c.json(LATE_FUTURE, 422);
    }
    if (result.code === 'INVALID_STUDENT') {
      logAttendanceFailure(c, 'submit_day', result.code, { date: body.date });
      return c.json(err('VALIDATION_ERROR', 'Student not in class or not editable'), 422);
    }
    logAttendanceFailure(c, 'submit_day', 'SUBMIT_FAILED', { date: body.date });
    return c.json(err('VALIDATION_ERROR', 'Submit failed'), 422);
  }
  logFeatureSuccess(c, FEATURE, 'submit_day', {
    date: body.date,
    mark_count: result.result.mark_count,
  });
  await afterResponse(c, notifyAttendance(c.env, body.date, result.saved));
  return c.json(result.result);
}

export async function patchTeacherAttendanceRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  let body: { date?: string; status?: string; late_at?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  const date = body.date?.trim();
  const status = body.status?.trim() as AttendanceMarkStatus;
  const late = lateSchema.safeParse(body.late_at);
  if (!date || !status || !MARK_STATUSES.has(status) || !late.success) {
    return c.json(err('VALIDATION_ERROR', 'date and valid status are required'), 400);
  }

  const result = await patchTeacherAttendanceMark(
    c.env.KV,
    c.get('userId'),
    pathId(c, 'studentId'),
    { date, status, late_at: late.data },
  );
  if (!result.ok) {
    const studentId = pathId(c, 'studentId');
    if (result.code === 'FORBIDDEN' || result.code === 'NO_CLASS_TEACHER' || result.code === 'NOT_TEACHER') {
      logAttendanceFailure(c, 'correct_mark', result.code, { student_id: studentId, date });
      return c.json(err('FORBIDDEN', 'Not ClassTeacher for this student'), 403);
    }
    if (result.code === 'NOT_FOUND') {
      logAttendanceFailure(c, 'correct_mark', result.code, { student_id: studentId, date });
      return c.json(err('NOT_FOUND', 'Student not found'), 404);
    }
    if (result.code === 'LATE_FUTURE') {
      logAttendanceFailure(c, 'correct_mark', result.code, { student_id: studentId, date });
      return c.json(LATE_FUTURE, 422);
    }
    if (result.code === 'INVALID_STATUS') {
      logAttendanceFailure(c, 'correct_mark', result.code, { student_id: studentId, date });
      return c.json(err('VALIDATION_ERROR', 'Cannot set status for this date'), 422);
    }
    logAttendanceFailure(c, 'correct_mark', 'CORRECTION_FAILED', { student_id: studentId, date });
    return c.json(err('VALIDATION_ERROR', 'Correction failed'), 422);
  }
  await afterResponse(c, notifyAttendance(c.env, date, [
    { student_id: result.result.student_id, status, late_at: result.result.late_at },
  ]));
  logFeatureSuccess(c, FEATURE, 'correct_mark', {
    student_id: result.result.student_id,
    date: result.result.date,
    audit_id: result.result.audit_id,
  });
  return c.json(result.result);
}

export async function getLinkedContactAttendanceRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const start = Date.now();
  const month = c.req.query('month')?.trim();
  if (month && !isValidAttendanceMonth(month)) {
    logFeatureError(c, FEATURE, 'month_calendar', 'INVALID_MONTH', { month });
    return c.json(err('VALIDATION_ERROR', 'month must be YYYY-MM'), 400);
  }

  const activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get('userId'));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 0 && (await hasLinkedStudentsForContact(c.env.KV, lc.id))) {
        logAuthFailure(c, 'FROZEN', 'attendance month_calendar');
        return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
      }
    }
    logFeatureError(c, FEATURE, month ? 'month_calendar' : 'list_parent', 'NO_ACTIVE_CHILD');
    return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  }

  const view = await linkedContactStudentView(c.env.KV, c.get('userId'), activeStudentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') {
      logAuthFailure(c, 'FROZEN', month ? 'attendance month_calendar' : 'attendance list_parent');
      return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    }
    if (view.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, month ? 'month_calendar' : 'list_parent', view.code, {
        student_id: activeStudentId,
      });
      return c.json(err('NOT_FOUND', 'Student not found'), 404);
    }
    logAuthFailure(c, view.code, month ? 'attendance month_calendar' : 'attendance list_parent');
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }

  const limitRaw = c.req.query('limit');
  const limit = limitRaw ? Number(limitRaw) : undefined;

  if (month) {
    const monthPage = await listLinkedContactAttendanceMonth(
      c.env.KV,
      c.get('userId'),
      activeStudentId,
      month,
    );
    if (!monthPage.ok) {
      if (monthPage.code === 'INVALID_MONTH') {
        logFeatureError(c, FEATURE, 'month_calendar', monthPage.code, { month });
        return c.json(err('VALIDATION_ERROR', 'month must be YYYY-MM'), 400);
      }
      logFeatureError(c, FEATURE, 'month_calendar', monthPage.code, {
        student_id: activeStudentId,
        month,
      });
      return c.json(err('NOT_FOUND', 'Student not found'), 404);
    }
    logFeatureSuccess(c, FEATURE, 'month_calendar', {
      month,
      student_id: activeStudentId,
      day_count: monthPage.items.length,
      duration_ms: Date.now() - start,
    });
    return c.json({
      student: {
        student_id: view.view.id,
        display_name: view.view.name,
        class_name: view.view.class_name,
        division_name: view.view.division_name,
      },
      month: monthPage.month,
      items: monthPage.items,
    });
  }

  const page = await listLinkedContactAttendance(c.env.KV, c.get('userId'), activeStudentId, {
    limit: Number.isFinite(limit) ? limit : undefined,
  });
  if (!page.ok) {
    logFeatureError(c, FEATURE, 'list_parent', page.code ?? 'NOT_FOUND', {
      student_id: activeStudentId,
    });
    return c.json(err('NOT_FOUND', 'Student not found'), 404);
  }

  logFeatureSuccess(c, FEATURE, 'list_parent', {
    student_id: activeStudentId,
    count: page.items.length,
    duration_ms: Date.now() - start,
  });
  return c.json({
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name,
    },
    items: page.items,
    next_cursor: null,
  });
}

export async function getAdminStudentAttendanceHistoryRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const studentId = pathId(c, 'studentId').trim();
  if (!studentId) return c.json(err('VALIDATION_ERROR', 'studentId required'), 400);

  const from = c.req.query('from')?.trim() || undefined;
  const to = c.req.query('to')?.trim() || undefined;
  const limitRaw = c.req.query('limit')?.trim();
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;

  const result = await getAdminStudentAttendanceHistory(c.env.KV, studentId, { from, to, limit });
  if (!result.ok) return c.json(err('NOT_FOUND', 'Student not found'), 404);
  return c.json(result.history);
}

export async function getAdminDivisionAttendanceRangeRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const divisionId = pathId(c, 'divisionId').trim();
  if (!divisionId) return c.json(err('VALIDATION_ERROR', 'divisionId required'), 400);

  const from = c.req.query('from')?.trim() || undefined;
  const to = c.req.query('to')?.trim() || undefined;
  const limitRaw = c.req.query('limit')?.trim();
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;

  const result = await getAdminDivisionAttendanceRange(c.env.KV, divisionId, { from, to, limit });
  if (!result.ok) return c.json(err('NOT_FOUND', 'Division not found'), 404);
  return c.json(result.range);
}

export async function getAdminAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const divisionId = c.req.query('division_id')?.trim();
  const date = c.req.query('date')?.trim();
  const from = c.req.query('from')?.trim() || undefined;
  const to = c.req.query('to')?.trim() || undefined;
  const limitRaw = c.req.query('limit')?.trim();
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;

  if (!divisionId) {
    if (from || to) {
      const result = await getAdminSchoolAttendanceRange(c.env.KV, { from, to, limit });
      return c.json(result.school_range);
    }
    if (!date) {
      return c.json(err('VALIDATION_ERROR', 'date is required'), 400);
    }
    const result = await getAdminAttendanceSchoolDay(c.env.KV, date);
    return c.json(result.school_day);
  }

  if (!date) {
    return c.json(err('VALIDATION_ERROR', 'date is required'), 400);
  }

  const result = await getAdminAttendanceDay(c.env.KV, divisionId, date);
  if (!result.ok) return c.json(err('NOT_FOUND', 'Division not found'), 404);
  return c.json(result.day);
}

export async function postAdminAttendanceOverrideRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  let body: {
    student_id?: string;
    division_id?: string;
    date?: string;
    status?: string;
    late_at?: unknown;
    reason?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const studentId = body.student_id?.trim();
  const divisionId = body.division_id?.trim();
  const date = body.date?.trim();
  const status = body.status?.trim() as AttendanceMarkStatus;
  const late = lateSchema.safeParse(body.late_at);
  if (!studentId || !divisionId || !date || !status || !MARK_STATUSES.has(status) || !late.success) {
    return c.json(err('VALIDATION_ERROR', 'student_id, division_id, date, status required'), 400);
  }

  const result = await adminOverrideAttendance(c.env.KV, c.get('userId'), {
    student_id: studentId,
    division_id: divisionId,
    date,
    status,
    late_at: late.data,
    reason: body.reason,
  });
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      logAttendanceFailure(c, 'admin_override', result.code, { student_id: studentId, date });
      return c.json(err('NOT_FOUND', 'Student not found'), 404);
    }
    if (result.code === 'LATE_FUTURE') {
      logAttendanceFailure(c, 'admin_override', result.code, { student_id: studentId, date });
      return c.json(LATE_FUTURE, 422);
    }
    if (result.code === 'INVALID_STATUS') {
      logAttendanceFailure(c, 'admin_override', result.code, { student_id: studentId, date });
      return c.json(err('VALIDATION_ERROR', 'Invalid status for date'), 422);
    }
    logAttendanceFailure(c, 'admin_override', 'OVERRIDE_FAILED', { student_id: studentId, date });
    return c.json(err('VALIDATION_ERROR', 'Override failed'), 422);
  }
  await afterResponse(c, notifyAttendance(c.env, date, [
    { student_id: result.result.student_id, status, late_at: result.result.late_at },
  ]));
  logFeatureSuccess(c, FEATURE, 'admin_override', {
    student_id: result.result.student_id,
    date: result.result.date,
    audit_id: result.result.audit_id,
  });
  return c.json(result.result);
}

// --- Low attendance (F36) ---

export async function getAdminLowAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json(await schoolLowAttendance(c.env.KV));
}

const limitBody = z.object({ limit: z.number().int().min(1).max(100).nullable() });

export async function putAdminLowAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const body = limitBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json(err('VALIDATION_ERROR', 'limit must be 1 to 100, or null'), 422);
  await setLowLimit(c.env.KV, body.data.limit);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'attendance.low_limit',
    meta: { limit: String(body.data.limit ?? 'off') },
  });
  logFeatureSuccess(c, FEATURE, 'low_limit');
  return c.json(await schoolLowAttendance(c.env.KV));
}

export async function getTeacherLowAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const result = await classLowAttendance(c.env.KV, c.get('userId'));
  return result ? c.json(result) : c.json(err('FORBIDDEN', 'Not a class teacher'), 403);
}

export async function getLinkedContactLowAttendanceRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return c.json(err('NOT_SET', 'Choose a child first'), 422);
  const view = await linkedContactStudentView(c.env.KV, c.get('userId'), studentId);
  if (!view.ok) {
    logAuthFailure(c, view.code, 'attendance low');
    return c.json(err('FORBIDDEN', 'No access to this student'), 403);
  }
  return c.json(await childLowAttendance(c.env.KV, studentId));
}
