import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { addDays } from '../../lib/dated-keys';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { getTodayStatusForStudent } from '../attendance/attendance-store';
import { appendAuditEvent } from '../auth/audit-store';
import { todayIst } from '../fees/fees-store';
import { findTeacherByUserId, listStudentsInDivision, listTeachers } from '../roster/roster-store';
import { adminPlan, coverAccess, pickSubstitute, teacherCovers } from './cover-store';
import {
  addLeave,
  balances,
  decideLeave,
  endLeave,
  getAllowances,
  LEAVE_TYPES,
  leaveBetween,
  MAX_DAYS,
  pendingLeave,
  saveAllowances,
  schoolDayCounter,
  teacherLeave,
  withdrawLeave,
  type StaffLeave,
} from './leave-store';

const FEATURE = 'staff_leave';
/** Answered leave the office sees: ended up to this many days ago. */
const RECENT_DAYS = 60;

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

/** A real calendar day: 2026-02-30 is refused. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });
const limit = z.number().int().min(0).max(366).nullable();

const leaveBody = z.object({
  type: z.enum(LEAVE_TYPES),
  start: day,
  end: day,
  reason: z.string().trim().max(300).default(''),
});
const officeLeaveBody = leaveBody.extend({ teacher_id: z.string().min(1) });
const settingsBody = z.object({ casual: limit, sick: limit, other: limit });
const decisionBody = z.object({ approve: z.boolean(), note: z.string().trim().max(300).default('') });
const pickBody = z.object({ date: day, key: z.string().min(1).max(200), teacher_id: z.string().min(1).nullable() });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DATE: [422, 'Check the days'],
  NO_SCHOOL_DAY: [422, 'The school is closed on all these days'],
  OVERLAP: [409, 'There is already leave on these days'],
  CLOSED: [409, 'This can no longer be changed'],
  NOT_FREE: [409, 'This teacher is not free at that time'],
  NOT_FOUND: [404, 'Not found'],
  NOT_TEACHER: [403, 'Not a teacher'],
  NOT_COVERING: [403, 'No lesson to cover in this class today'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';
const readBody = (c: Ctx) => c.req.json().catch(() => null);

/** Never with the kind of leave or the reason: they are nobody's business in the activity log. */
async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `${FEATURE}.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}

const leaveMeta = (l: StaffLeave) => ({ teacher_id: l.teacher_id, start: l.start, end: l.end });

// --- Office ---

async function listAdmin(c: Ctx) {
  const kv = c.env.KV;
  const today = todayIst();
  const [allowances, counter, teachers, pending, around] = await Promise.all([
    getAllowances(kv),
    schoolDayCounter(kv),
    listTeachers(kv),
    pendingLeave(kv),
    leaveBetween(kv, addDays(today, -RECENT_DAYS), addDays(today, 365)),
  ]);
  const wanted = [...pending, ...around.filter((l) => l.status !== 'pending')];
  const own = new Map(
    await Promise.all(
      [...new Set(pending.map((l) => l.teacher_id))].map(
        async (id) => [id, balances(await teacherLeave(kv, id), allowances, counter)] as const,
      ),
    ),
  );
  return c.json({
    today,
    max_days: MAX_DAYS,
    allowances,
    teachers: teachers.filter((t) => t.status === 'active').map((t) => ({ id: t.id, name: t.display_name })),
    data: wanted
      .sort((a, b) => b.start.localeCompare(a.start))
      .map((l) => ({
        ...l,
        teacher_name: teachers.find((t) => t.id === l.teacher_id)?.display_name ?? '',
        days: counter.count(l.start, l.end),
        /** Only while the office has to answer. */
        balance: l.status === 'pending' ? (own.get(l.teacher_id)?.find((b) => b.type === l.type) ?? null) : null,
      })),
  });
}

async function putSettings(c: Ctx) {
  const body = settingsBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'settings', 'VALIDATION_ERROR');
  await saveAllowances(c.env.KV, body.data);
  await audit(c, 'settings', {});
  return c.json(body.data);
}

async function postOfficeLeave(c: Ctx) {
  const body = officeLeaveBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'record', 'VALIDATION_ERROR');
  const { teacher_id, ...input } = body.data;
  const result = await addLeave(c.env.KV, teacher_id, input, true);
  if (!result.ok) return fail(c, 'record', result.code);
  await audit(c, 'record', leaveMeta(result.leave));
  return c.json({ id: result.leave.id }, 201);
}

async function postDecision(c: Ctx) {
  const body = decisionBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'decide', 'VALIDATION_ERROR');
  const { approve, note } = body.data;
  const result = await decideLeave(c.env.KV, param(c, 'id'), approve, note);
  if (!result.ok) return fail(c, 'decide', result.code);
  await audit(c, approve ? 'approve' : 'reject', leaveMeta(result.leave));
  return c.json({ ok: true });
}

async function postEnd(c: Ctx) {
  const result = await endLeave(c.env.KV, param(c, 'id'));
  if (!result.ok) return fail(c, 'end', result.code);
  await audit(c, 'end', leaveMeta(result.leave));
  return c.json({ ok: true });
}

async function getPlan(c: Ctx) {
  const date = day.safeParse(c.req.query('date') ?? todayIst());
  if (!date.success) return fail(c, 'plan', 'VALIDATION_ERROR');
  return c.json(await adminPlan(c.env.KV, date.data));
}

async function putPick(c: Ctx) {
  const body = pickBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'substitute', 'VALIDATION_ERROR');
  const { date, key, teacher_id } = body.data;
  const result = await pickSubstitute(c.env.KV, date, key, teacher_id);
  if (!result.ok) return fail(c, 'substitute', result.code);
  await audit(c, 'substitute', { date, item: key, teacher_id: teacher_id ?? '' });
  return c.json(await adminPlan(c.env.KV, date));
}

// --- Teacher ---

const forTeacher = (action: string, run: (c: Ctx, teacherId: string) => Promise<Response>) => async (c: Ctx) => {
  const teacher = await findTeacherByUserId(c.env.KV, c.get('userId'));
  return teacher ? run(c, teacher.id) : fail(c, action, 'NOT_TEACHER');
};

const getOwnLeave = forTeacher('own', async (c, teacherId) => {
  const kv = c.env.KV;
  const [rows, allowances, counter] = await Promise.all([
    teacherLeave(kv, teacherId),
    getAllowances(kv),
    schoolDayCounter(kv),
  ]);
  const today = todayIst();
  return c.json({
    today,
    max_days: MAX_DAYS,
    balances: balances(rows, allowances, counter),
    data: rows.map((l) => ({
      id: l.id,
      type: l.type,
      start: l.start,
      end: l.end,
      reason: l.reason,
      status: l.status,
      note: l.note,
      days: counter.count(l.start, l.end),
      can_withdraw: l.status === 'pending' || (l.status === 'approved' && l.start > today),
    })),
  });
});

const postOwnLeave = forTeacher('apply', async (c, teacherId) => {
  const body = leaveBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'apply', 'VALIDATION_ERROR');
  const result = await addLeave(c.env.KV, teacherId, body.data, false);
  if (!result.ok) return fail(c, 'apply', result.code);
  await audit(c, 'apply', leaveMeta(result.leave));
  return c.json({ id: result.leave.id }, 201);
});

const postWithdraw = forTeacher('withdraw', async (c, teacherId) => {
  const result = await withdrawLeave(c.env.KV, param(c, 'id'), teacherId);
  if (!result.ok) return fail(c, 'withdraw', result.code);
  await audit(c, 'withdraw', leaveMeta(result.leave));
  return c.json({ ok: true });
});

const getCovers = forTeacher('covers', async (c, teacherId) =>
  c.json({ today: todayIst(), data: await teacherCovers(c.env.KV, teacherId) }),
);

/** The children of a class the teacher covers today. No health details, contacts or chats. */
const getCoverClass = forTeacher('cover_class', async (c, teacherId) => {
  const divisionId = param(c, 'divisionId');
  const access = await coverAccess(c.env.KV, teacherId, divisionId);
  if (!access) return fail(c, 'cover_class', 'NOT_COVERING');
  const students = await listStudentsInDivision(c.env.KV, divisionId);
  const today = todayIst();
  const data = await Promise.all(
    students.map(async (s) => ({
      student_id: s.id,
      name: s.name,
      ...(await getTodayStatusForStudent(c.env.KV, s, today)),
    })),
  );
  return c.json({
    today,
    ...access,
    students: data
      .map(({ student_id, name, status, late_at, half_leave }) => ({ student_id, name, status, late_at, half_leave }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
});

export function registerStaffLeaveRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/staff-leave', ...admin, listAdmin);
  app.post('/v1/admin/staff-leave', ...admin, postOfficeLeave);
  app.put('/v1/admin/staff-leave/settings', ...admin, putSettings);
  app.post('/v1/admin/staff-leave/:id/decide', ...admin, postDecision);
  app.post('/v1/admin/staff-leave/:id/end', ...admin, postEnd);
  app.get('/v1/admin/substitutes', ...admin, getPlan);
  app.put('/v1/admin/substitutes', ...admin, putPick);

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/staff-leave', ...teacher, getOwnLeave);
  app.post('/v1/teacher/staff-leave', ...teacher, postOwnLeave);
  app.post('/v1/teacher/staff-leave/:id/withdraw', ...teacher, postWithdraw);
  app.get('/v1/teacher/covers', ...teacher, getCovers);
  app.get('/v1/teacher/covers/:divisionId', ...teacher, getCoverClass);
}
