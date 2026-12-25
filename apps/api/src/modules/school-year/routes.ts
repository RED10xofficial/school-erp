import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { continueMove, leavingLooseEnds, previewMove, saveChoices, schoolYearView, startMove, startUndo } from './move-store';

const FEATURE = 'school_year';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const id = z.string().min(1).max(100);
const choicesBody = z.object({
  to_year: z.string().regex(/^\d{4}-\d{2}$/),
  classes: z.record(id, id),
  students: z.record(id, id),
  class_teachers: z.record(id, id.nullable()),
  subject_teachers: z.record(id, id.nullable()),
});
const count = z.number().int().min(0);
const startBody = z.object({ moving: count, leaving: count, staying: count });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  CLOSED: [409, 'This is not possible now'],
  PROBLEMS: [409, 'Some choices are still missing'],
  CHANGED: [409, 'Something changed since you looked; check it again'],
  ATTENDANCE_TAKEN: [409, 'Attendance was already taken in the new classes'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

async function audit(c: Ctx, action: string, meta: Record<string, string> = {}) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `${FEATURE}.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}

const readBody = (c: Ctx) => c.req.json().catch(() => null);

async function saveRoute(c: Ctx) {
  const parsed = choicesBody.safeParse(await readBody(c));
  if (!parsed.success) return fail(c, 'save', 'VALIDATION_ERROR');
  const { to_year, ...choices } = parsed.data;
  const result = await saveChoices(c.env.KV, to_year, choices);
  if (!result.ok) return fail(c, 'save', result.code);
  logFeatureSuccess(c, FEATURE, 'save');
  return c.json({ ok: true });
}

async function previewRoute(c: Ctx) {
  const result = await previewMove(c.env.KV);
  return result.ok ? c.json(result.preview) : fail(c, 'preview', result.code);
}

async function leavingRoute(c: Ctx) {
  const from = z.coerce.number().int().min(0).safeParse(c.req.query('from') ?? '0');
  if (!from.success) return fail(c, 'leaving', 'VALIDATION_ERROR');
  const result = await leavingLooseEnds(c.env.KV, from.data);
  return result.ok ? c.json({ data: result.data, next: result.next }) : fail(c, 'leaving', result.code);
}

async function startRoute(c: Ctx) {
  const parsed = startBody.safeParse(await readBody(c));
  if (!parsed.success) return fail(c, 'start', 'VALIDATION_ERROR');
  const result = await startMove(c.env.KV, parsed.data);
  if (!result.ok) return fail(c, 'start', result.code);
  await audit(c, 'move_started', Object.fromEntries(Object.entries(result.counts).map(([k, n]) => [k, String(n)])));
  return c.json({ ok: true });
}

async function continueRoute(c: Ctx) {
  const result = await continueMove(c.env.KV);
  if (!result.ok) return fail(c, 'continue', result.code);
  const { status, done, total } = result;
  if (status === 'done') await audit(c, 'move_finished', { children: String(total) });
  if (status === 'draft') await audit(c, 'move_undone', { children: String(total) });
  return c.json({ status, done, total });
}

async function undoRoute(c: Ctx) {
  const result = await startUndo(c.env.KV);
  if (!result.ok) return fail(c, 'undo', result.code);
  await audit(c, 'undo_started');
  return c.json({ ok: true });
}

export function registerSchoolYearRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const base = '/v1/admin/school-year';
  app.get(base, ...admin, async (c) => c.json(await schoolYearView(c.env.KV)));
  app.put(`${base}/plan`, ...admin, saveRoute);
  app.get(`${base}/preview`, ...admin, previewRoute);
  app.get(`${base}/leaving`, ...admin, leavingRoute);
  app.post(`${base}/start`, ...admin, startRoute);
  app.post(`${base}/continue`, ...admin, continueRoute);
  app.post(`${base}/undo`, ...admin, undoRoute);
}
