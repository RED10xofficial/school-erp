import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyPickup } from '../push/notify';
import {
  adminPickups,
  cancelPickup,
  childPickups,
  classPickupsToday,
  decidePickup,
  requestPickup,
  type PickupAction,
} from './pickup-store';

const FEATURE = 'pickup';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const requestBody = z.object({
  /** A real calendar day: 2026-02-30 is refused. */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((v) => {
      const ms = Date.parse(v);
      return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
    }),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  reason: z.string().trim().min(1).max(300),
});
const noteBody = z.object({ note: z.string().trim().max(300).default('') });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DATE: [422, 'Choose a time from now on, within 30 days'],
  EXISTS: [409, 'There is already a request for this day'],
  CLOSED: [409, 'This request can no longer be changed'],
  NOT_TODAY: [409, 'This request is for another day'],
  NOT_ALLOWED: [409, 'This guardian is not allowed to collect the child'],
  NOT_FOUND: [404, 'Not found'],
  NOT_SET: [422, 'Choose a child first'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
  NO_CLASS_TEACHER: [403, 'Not a class teacher'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

const pickupId = (c: Ctx) => c.req.param('pickupId') ?? '';

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `${FEATURE}.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}

async function getAdminPickups(c: Ctx) {
  const view = c.req.query('view') === 'past' ? 'past' : 'upcoming';
  return c.json({ data: await adminPickups(c.env.KV, view) });
}

const decide = (action: PickupAction) => async (c: Ctx) => {
  const body = noteBody.safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) return fail(c, action, 'VALIDATION_ERROR');
  const id = pickupId(c);
  const result = await decidePickup(c.env.KV, c.get('userId'), id, action, body.data.note);
  if (!result.ok) return fail(c, action, result.code);
  await audit(c, action, { pickup_id: id, student_id: result.student_id });
  if (action !== 'collected') await afterResponse(c, notifyPickup(c.env, result));
  return c.json({ ok: true });
};

async function getChildPickups(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_list', 'NOT_SET');
  const result = await childPickups(c.env.KV, c.get('userId'), studentId);
  if (!result.ok) return fail(c, 'child_list', result.code);
  const { allowed, today, last_date, data } = result;
  return c.json({ allowed, today, last_date, data });
}

async function postPickup(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'request', 'NOT_SET');
  const body = requestBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return fail(c, 'request', 'VALIDATION_ERROR');
  const result = await requestPickup(c.env.KV, c.get('userId'), studentId, body.data);
  if (!result.ok) return fail(c, 'request', result.code);
  await audit(c, 'request', { pickup_id: result.id, student_id: studentId });
  return c.json({ id: result.id }, 201);
}

async function deletePickup(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'cancel', 'NOT_SET');
  const id = pickupId(c);
  const result = await cancelPickup(c.env.KV, c.get('userId'), studentId, id);
  if (!result.ok) return fail(c, 'cancel', result.code);
  await audit(c, 'cancel', { pickup_id: id, student_id: studentId });
  return c.json({ ok: true });
}

async function getClassPickups(c: Ctx) {
  const data = await classPickupsToday(c.env.KV, c.get('userId'));
  return data ? c.json({ data }) : fail(c, 'class_list', 'NO_CLASS_TEACHER');
}

export function registerPickupRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/pickups', ...admin, getAdminPickups);
  app.post('/v1/admin/pickups/:pickupId/approve', ...admin, decide('approve'));
  app.post('/v1/admin/pickups/:pickupId/decline', ...admin, decide('decline'));
  app.post('/v1/admin/pickups/:pickupId/collected', ...admin, decide('collected'));

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/pickups', ...teacher, getClassPickups);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/pickups', ...parent, getChildPickups);
  app.post('/v1/linked-contact/pickups', ...parent, postPickup);
  app.delete('/v1/linked-contact/pickups/:pickupId', ...parent, deletePickup);
}
