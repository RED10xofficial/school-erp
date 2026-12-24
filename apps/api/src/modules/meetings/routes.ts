import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  adminMeeting,
  adminMeetings,
  bookSlot,
  cancelMeeting,
  childMeetings,
  recordOutcome,
  saveMeeting,
  teacherMeeting,
  teacherMeetings,
} from './meetings-store';

const FEATURE = 'meetings';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** A real calendar day: 2026-02-30 is refused. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });

const meetingBody = z.object({
  title: z.string().trim().min(1).max(120),
  date: day,
  start: time,
  end: time,
  slot_minutes: z.number().int().min(5).max(60),
  division_ids: z
    .array(z.string())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length),
});

const bookingBody = z.object({ time });

const text = z.string().trim().max(1000).default('');
const outcomeBody = z
  .object({ student_id: z.string(), attended: z.boolean(), note: text, actions: text })
  // There is nothing to note about a meeting that did not happen.
  .refine((v) => v.attended || (!v.note && !v.actions));

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_CLASS: [422, 'A chosen class no longer exists'],
  BAD_DATE: [422, 'Choose a time from now on, within six months'],
  BAD_TIMES: [422, 'There is no room for a meeting between these times'],
  OVERLAP: [409, 'Another meeting is set at this time'],
  HAS_BOOKINGS: [409, 'Families have booked already'],
  CLOSED: [409, 'This meeting is over or cancelled'],
  TOO_EARLY: [409, 'This meeting has not started'],
  TOO_LATE: [409, 'This time has passed'],
  SLOT_TAKEN: [409, 'This time was just taken'],
  CLASH: [409, 'You have another booking at this time'],
  NOT_FOUND: [404, 'Not found'],
  NOT_SET: [422, 'Choose a child first'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';

async function parseBody<T>(c: Ctx, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `${FEATURE}.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}

async function getMeeting(c: Ctx) {
  const meeting = await adminMeeting(c.env.KV, param(c, 'meetingId'));
  return meeting ? c.json(meeting) : fail(c, 'view', 'NOT_FOUND');
}

/** POST creates; PUT with a meeting id changes. */
async function writeMeeting(c: Ctx) {
  const id = c.req.param('meetingId');
  const action = id ? 'update' : 'create';
  const body = await parseBody(c, meetingBody);
  if (!body) return fail(c, action, 'VALIDATION_ERROR');
  const result = await saveMeeting(c.env.KV, body, id);
  if (!result.ok) return fail(c, action, result.code);
  await audit(c, action, { meeting_id: result.id, date: body.date, classes: String(body.division_ids.length) });
  return c.json({ id: result.id }, id ? 200 : 201);
}

async function deleteMeeting(c: Ctx) {
  const id = param(c, 'meetingId');
  const result = await cancelMeeting(c.env.KV, id);
  if (!result.ok) return fail(c, 'cancel', result.code);
  await audit(c, 'cancel', { meeting_id: id, removed: String(result.removed) });
  return c.json({ removed: result.removed });
}

async function getTeacherMeeting(c: Ctx) {
  const meeting = await teacherMeeting(c.env.KV, c.get('userId'), param(c, 'meetingId'));
  return meeting ? c.json(meeting) : fail(c, 'teacher_view', 'NOT_FOUND');
}

async function putOutcome(c: Ctx) {
  const body = await parseBody(c, outcomeBody);
  if (!body) return fail(c, 'outcome', 'VALIDATION_ERROR');
  const { student_id, ...outcome } = body;
  const id = param(c, 'meetingId');
  const result = await recordOutcome(c.env.KV, c.get('userId'), id, param(c, 'time'), student_id, outcome);
  if (!result.ok) return fail(c, 'outcome', result.code);
  await audit(c, 'outcome', { meeting_id: id, student_id, attended: String(outcome.attended) });
  return c.json({ ok: true });
}

async function getChildMeetings(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_list', 'NOT_SET');
  const result = await childMeetings(c.env.KV, c.get('userId'), studentId);
  return result.ok ? c.json({ data: result.data }) : fail(c, 'child_list', result.code);
}

async function changeBooking(c: Ctx, action: 'book' | 'unbook', at: string | null) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, action, 'NOT_SET');
  const result = await bookSlot(
    c.env.KV,
    c.get('userId'),
    studentId,
    param(c, 'meetingId'),
    param(c, 'teacherId'),
    at,
  );
  if (!result.ok) return fail(c, action, result.code);
  logFeatureSuccess(c, FEATURE, action);
  return c.json({ ok: true });
}

async function putBooking(c: Ctx) {
  const body = await parseBody(c, bookingBody);
  return body ? changeBooking(c, 'book', body.time) : fail(c, 'book', 'VALIDATION_ERROR');
}

export function registerMeetingRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/meetings', ...admin, async (c) => c.json({ data: await adminMeetings(c.env.KV) }));
  app.post('/v1/admin/meetings', ...admin, writeMeeting);
  app.get('/v1/admin/meetings/:meetingId', ...admin, getMeeting);
  app.put('/v1/admin/meetings/:meetingId', ...admin, writeMeeting);
  app.delete('/v1/admin/meetings/:meetingId', ...admin, deleteMeeting);

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/meetings', ...teacher, async (c) =>
    c.json({ data: await teacherMeetings(c.env.KV, c.get('userId')) }),
  );
  app.get('/v1/teacher/meetings/:meetingId', ...teacher, getTeacherMeeting);
  app.put('/v1/teacher/meetings/:meetingId/slots/:time', ...teacher, putOutcome);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/meetings', ...parent, getChildMeetings);
  app.put('/v1/linked-contact/meetings/:meetingId/teachers/:teacherId', ...parent, putBooking);
  app.delete('/v1/linked-contact/meetings/:meetingId/teachers/:teacherId', ...parent, (c) =>
    changeBooking(c, 'unbook', null),
  );
}
