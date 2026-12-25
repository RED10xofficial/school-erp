import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyCollected, notifyPickup, notifyPickupPeople } from '../push/notify';
import {
  addBlocked,
  addPickupPerson,
  childPickupPeople,
  collectingGuardians,
  officeCollectors,
  removeBlocked,
  removeOwnPickupPerson,
  removePickupPerson,
} from './collector-store';
import {
  adminPickups,
  cancelPickup,
  childPickups,
  childToday,
  classPickupsToday,
  collectChild,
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
  /** F53 — somebody from the child's list; without it, the guardian comes. */
  person_id: z.string().min(1).max(60).nullable().default(null),
});
const personBody = z.object({
  name: z.string().trim().min(1).max(80),
  relation: z.string().trim().min(1).max(40),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d ()-]{7,20}$/)
    .refine((v) => (v.match(/\d/g) ?? []).length >= 7),
  photo: z.string().min(1).max(60),
});
const blockedBody = z.object({
  name: z.string().trim().min(1).max(80),
  note: z.string().trim().max(300).default(''),
});
const collectorBody = z.object({ kind: z.enum(['guardian', 'person']), id: z.string().min(1).max(60) });
const noteBody = z.object({ note: z.string().trim().max(300).default('') });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DATE: [422, 'Choose a time from now on, within 30 days'],
  EXISTS: [409, 'There is already a request for this day'],
  CLOSED: [409, 'This request can no longer be changed'],
  NOT_ALLOWED: [409, 'This person is not allowed to collect the child'],
  PERSON_GONE: [409, 'This person is no longer on the list'],
  BLOCKED: [409, 'The office has noted that this person must not collect the child'],
  ALREADY: [409, 'The child was already collected today'],
  BAD_PHOTO: [422, 'Add a photo of the person'],
  TOO_MANY: [409, 'The list is full'],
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
  await afterResponse(c, notifyPickup(c.env, result));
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

// --- Who may collect the child (F53) ---

async function getPeople(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'people_list', 'NOT_SET');
  const result = await childPickupPeople(c.env.KV, c.get('userId'), studentId);
  if (!result.ok) return fail(c, 'people_list', result.code);
  const { allowed, max, data } = result;
  return c.json({ allowed, max, data });
}

/** Somebody on the list can take the child away, so the other guardians hear of every change. */
async function tellOthers(c: Ctx, studentId: string, except?: string) {
  const others = (await collectingGuardians(c.env.KV, studentId)).filter((id) => id !== except);
  await afterResponse(c, notifyPickupPeople(c.env, studentId, others));
}

async function postPerson(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'person_add', 'NOT_SET');
  const body = personBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return fail(c, 'person_add', 'VALIDATION_ERROR');
  const result = await addPickupPerson(c.env.KV, c.get('userId'), studentId, body.data);
  if (!result.ok) return fail(c, 'person_add', result.code);
  await audit(c, 'person_add', { person_id: result.id, student_id: studentId });
  await tellOthers(c, studentId, result.contactId);
  return c.json({ id: result.id }, 201);
}

async function deletePerson(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'person_remove', 'NOT_SET');
  const id = c.req.param('personId') ?? '';
  const result = await removeOwnPickupPerson(c.env.KV, c.get('userId'), studentId, id);
  if (!result.ok) return fail(c, 'person_remove', result.code);
  await audit(c, 'person_remove', { person_id: id, student_id: studentId });
  await tellOthers(c, studentId, result.contactId);
  return c.json({ ok: true });
}

const childId = (c: Ctx) => c.req.param('studentId') ?? '';

async function getCollectors(c: Ctx) {
  const view = await officeCollectors(c.env.KV, childId(c));
  return view ? c.json({ ...view, today: await childToday(c.env.KV, childId(c)) }) : fail(c, 'collectors', 'NOT_FOUND');
}

async function postCollected(c: Ctx) {
  const body = collectorBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return fail(c, 'collected', 'VALIDATION_ERROR');
  const student_id = childId(c);
  const result = await collectChild(c.env.KV, c.get('userId'), student_id, body.data);
  if (!result.ok) return fail(c, 'collected', result.code);
  await audit(c, 'collected', { pickup_id: result.id, student_id, [body.data.kind]: body.data.id });
  await afterResponse(c, notifyCollected(c.env, student_id));
  return c.json({ ok: true });
}

async function officeDeletePerson(c: Ctx) {
  const [student_id, person_id] = [childId(c), c.req.param('personId') ?? ''];
  if (!(await removePickupPerson(c.env.KV, student_id, person_id))) return fail(c, 'person_remove', 'NOT_FOUND');
  await audit(c, 'person_remove', { person_id, student_id });
  await tellOthers(c, student_id);
  return c.json({ ok: true });
}

async function postBlocked(c: Ctx) {
  const body = blockedBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return fail(c, 'blocked_add', 'VALIDATION_ERROR');
  const result = await addBlocked(c.env.KV, c.get('userId'), childId(c), body.data);
  if (!result.ok) return fail(c, 'blocked_add', result.code);
  await audit(c, 'blocked_add', { blocked_id: result.id, student_id: childId(c) });
  return c.json({ id: result.id }, 201);
}

async function deleteBlocked(c: Ctx) {
  const blocked_id = c.req.param('blockedId') ?? '';
  if (!(await removeBlocked(c.env.KV, childId(c), blocked_id))) return fail(c, 'blocked_remove', 'NOT_FOUND');
  await audit(c, 'blocked_remove', { blocked_id, student_id: childId(c) });
  return c.json({ ok: true });
}

export function registerPickupRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/pickups', ...admin, getAdminPickups);
  app.post('/v1/admin/pickups/:pickupId/approve', ...admin, decide('approve'));
  app.post('/v1/admin/pickups/:pickupId/decline', ...admin, decide('decline'));
  app.get('/v1/admin/collectors/:studentId', ...admin, getCollectors);
  app.post('/v1/admin/collectors/:studentId/collected', ...admin, postCollected);
  app.delete('/v1/admin/collectors/:studentId/people/:personId', ...admin, officeDeletePerson);
  app.post('/v1/admin/collectors/:studentId/blocked', ...admin, postBlocked);
  app.delete('/v1/admin/collectors/:studentId/blocked/:blockedId', ...admin, deleteBlocked);

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/pickups', ...teacher, getClassPickups);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/pickups', ...parent, getChildPickups);
  app.post('/v1/linked-contact/pickups', ...parent, postPickup);
  app.delete('/v1/linked-contact/pickups/:pickupId', ...parent, deletePickup);
  app.get('/v1/linked-contact/pickup-people', ...parent, getPeople);
  app.post('/v1/linked-contact/pickup-people', ...parent, postPerson);
  app.delete('/v1/linked-contact/pickup-people/:personId', ...parent, deletePerson);
}
