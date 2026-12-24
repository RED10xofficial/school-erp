import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { activeChildOf } from '../announcements/active-child';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifySickRoom } from '../push/notify';
import { addMedicine, recordDose, removeDose, stopMedicine } from './medicine-store';
import { saveProfile } from './profile-store';
import {
  adminAlerts,
  adminChildHealth,
  adminMedicinesToday,
  adminVisits,
  classHealth,
  parentAccess,
  parentHealth,
} from './views';
import { addVisit, changeVisit, deleteVisit, OUTCOMES } from './visit-store';

const FEATURE = 'child_health';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

/** A real calendar day: 2026-02-30 is refused. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).default('');

const profileBody = z.object({
  contacts: z
    .array(
      z.object({
        name: text(80),
        relation: text(40),
        phone: z
          .string()
          .trim()
          .regex(/^\+?[\d ()-]{7,20}$/)
          .refine((v) => (v.match(/\d/g) ?? []).length >= 7),
      }),
    )
    .max(5),
  allergies: optional(500),
  conditions: optional(500),
  instructions: optional(500),
  /** `updated_at` of the version that was on screen. */
  base: z.string().nullable(),
});
const medicineBody = z.object({
  name: text(100),
  dose: text(100),
  when: text(100),
  note: optional(300),
  start: day,
  end: day,
});
const doseBody = z.object({ time, note: optional(300), seen: z.number().int().min(0) });
const visitBody = z.object({ time, problem: text(300), action: text(500), outcome: z.enum(OUTCOMES) });
const newVisitBody = visitBody.extend({ student_id: z.string().min(1), date: day });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DATE: [422, 'Choose days from today on, for at most 90 days'],
  BAD_TIME: [422, 'This time has not come yet, or is too long ago'],
  TOO_MANY: [409, 'There are too many medicines at the same time'],
  STALE: [409, 'Another guardian changed this meanwhile'],
  CHANGED: [409, 'Another dose was recorded meanwhile'],
  CLOSED: [409, 'This can no longer be changed'],
  NOT_ALLOWED: [409, 'The guardian who gave this permission no longer has access'],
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

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';
const readBody = (c: Ctx) => c.req.json().catch(() => null);

/** Never with health details: the activity log is kept apart from them. */
async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `${FEATURE}.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}

// --- Guardian ---

type Child = { studentId: string; contactId: string };

const forChild = (action: string, run: (c: Ctx, child: Child) => Promise<Response>) => async (c: Ctx) => {
  const studentId = await activeChildOf(c.env.KV, c.get('userId'), c.get('session').activeStudentId);
  if (!studentId) return fail(c, action, 'NOT_SET');
  const access = await parentAccess(c.env.KV, c.get('userId'), studentId);
  return access.ok ? run(c, { studentId, contactId: access.contactId }) : fail(c, action, access.code);
};

const getChild = forChild('child_view', async (c, { studentId, contactId }) =>
  c.json(await parentHealth(c.env.KV, studentId, contactId)),
);

const putProfile = forChild('profile', async (c, { studentId }) => {
  const body = profileBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'profile', 'VALIDATION_ERROR');
  const { base, ...input } = body.data;
  if (!(await saveProfile(c.env.KV, studentId, input, base))) return fail(c, 'profile', 'STALE');
  await audit(c, 'profile', { student_id: studentId });
  return c.json({ ok: true });
});

const postMedicine = forChild('medicine_add', async (c, { studentId, contactId }) => {
  const body = medicineBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'medicine_add', 'VALIDATION_ERROR');
  const result = await addMedicine(c.env.KV, studentId, contactId, body.data);
  if (!result.ok) return fail(c, 'medicine_add', result.code);
  await audit(c, 'medicine_add', { medicine_id: result.id, student_id: studentId });
  return c.json({ id: result.id }, 201);
});

const postStop = forChild('medicine_stop', async (c, { studentId, contactId }) => {
  const id = param(c, 'medicineId');
  const result = await stopMedicine(c.env.KV, studentId, contactId, id);
  if (!result.ok) return fail(c, 'medicine_stop', result.code);
  await audit(c, 'medicine_stop', { medicine_id: id, student_id: studentId });
  return c.json({ ok: true });
});

// --- Office ---

async function getStudentHealth(c: Ctx) {
  const view = await adminChildHealth(c.env.KV, param(c, 'studentId'));
  return view ? c.json(view) : fail(c, 'student_view', 'NOT_FOUND');
}

async function postDose(c: Ctx) {
  const body = doseBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'dose_add', 'VALIDATION_ERROR');
  const id = param(c, 'medicineId');
  const result = await recordDose(c.env.KV, c.get('userId'), id, body.data);
  if (!result.ok) return fail(c, 'dose_add', result.code);
  await audit(c, 'dose_add', { medicine_id: id, student_id: result.student_id });
  return c.json({ ok: true }, 201);
}

async function deleteDose(c: Ctx) {
  const id = param(c, 'medicineId');
  const result = await removeDose(c.env.KV, id, param(c, 'doseId'));
  if (!result.ok) return fail(c, 'dose_remove', result.code);
  await audit(c, 'dose_remove', { medicine_id: id, student_id: result.student_id });
  return c.json({ ok: true });
}

async function postVisit(c: Ctx) {
  const body = newVisitBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'visit_add', 'VALIDATION_ERROR');
  const { student_id, date, ...input } = body.data;
  const result = await addVisit(c.env.KV, c.get('userId'), student_id, date, input);
  if (!result.ok) return fail(c, 'visit_add', result.code);
  await audit(c, 'visit_add', { visit_id: result.id, student_id });
  await afterResponse(c, notifySickRoom(c.env, student_id, date));
  return c.json({ id: result.id }, 201);
}

async function putVisit(c: Ctx) {
  const body = visitBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'visit_change', 'VALIDATION_ERROR');
  const id = param(c, 'visitId');
  const result = await changeVisit(c.env.KV, id, body.data);
  if (!result.ok) return fail(c, 'visit_change', result.code);
  await audit(c, 'visit_change', { visit_id: id, student_id: result.student_id });
  return c.json({ ok: true });
}

async function removeVisit(c: Ctx) {
  const id = param(c, 'visitId');
  const result = await deleteVisit(c.env.KV, id);
  if (!result.ok) return fail(c, 'visit_delete', result.code);
  await audit(c, 'visit_delete', { visit_id: id, student_id: result.student_id });
  return c.json({ ok: true });
}

async function getClassHealth(c: Ctx) {
  const data = await classHealth(c.env.KV, c.get('userId'));
  return data ? c.json({ data }) : fail(c, 'class_view', 'NO_CLASS_TEACHER');
}

export function registerChildHealthRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const ADMIN = '/v1/admin/child-health';
  app.get(`${ADMIN}/medicines`, ...admin, async (c) => c.json({ data: await adminMedicinesToday(c.env.KV) }));
  app.post(`${ADMIN}/medicines/:medicineId/doses`, ...admin, postDose);
  app.delete(`${ADMIN}/medicines/:medicineId/doses/:doseId`, ...admin, deleteDose);
  app.get(`${ADMIN}/visits`, ...admin, async (c) => c.json({ data: await adminVisits(c.env.KV) }));
  app.post(`${ADMIN}/visits`, ...admin, postVisit);
  app.put(`${ADMIN}/visits/:visitId`, ...admin, putVisit);
  app.delete(`${ADMIN}/visits/:visitId`, ...admin, removeVisit);
  app.get(`${ADMIN}/alerts`, ...admin, async (c) => c.json({ data: await adminAlerts(c.env.KV) }));
  app.get(`${ADMIN}/students/:studentId`, ...admin, getStudentHealth);

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/child-health', ...teacher, getClassHealth);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  const PARENT = '/v1/linked-contact/child-health';
  app.get(PARENT, ...parent, getChild);
  app.put(`${PARENT}/profile`, ...parent, putProfile);
  app.post(`${PARENT}/medicines`, ...parent, postMedicine);
  app.post(`${PARENT}/medicines/:medicineId/stop`, ...parent, postStop);
}
