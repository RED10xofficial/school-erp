import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { getRoute } from '../bus/bus-store';
import { createCalendarEvent, parseIsoDate } from '../calendar/calendar-store';
import { todayIst } from '../fees/fees-store';
import { getClass, listAllStudents, listTeachers } from '../roster/roster-store';
import { emergencyReport } from './emergency-report';
import { candidateIds, isMeant, sendNext, sendProgress, startSending } from './emergency-send';
import {
  confirmSeen,
  createEmergency,
  emergenciesFor,
  EMERGENCY_KINDS,
  getEmergency,
  isShown,
  latest,
  listEmergencies,
  MAX_UPDATES,
  updateEmergency,
  versionOf,
  type EmergencyAudience,
  type EmergencyMessage,
} from './emergency-store';

const FEATURE = 'emergency';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const id = z.string().min(1).max(100);
const audienceBody = z.discriminatedUnion('type', [
  z.object({ type: z.literal('school') }).strict(),
  z.object({ type: z.literal('classes'), class_ids: z.array(id).min(1).max(100) }).strict(),
  z.object({ type: z.literal('bus_route'), route_id: id }).strict(),
]);
const line = z.string().trim().max(600);
const text = z
  .object({ en: line, ml: line })
  .strict()
  .refine((t) => t.en || t.ml);
const date = z.string().refine((d) => parseIsoDate(d) !== null);

const createBody = z
  .object({
    request_id: z.string().uuid(),
    kind: z.enum(EMERGENCY_KINDS),
    audience: audienceBody,
    text,
    /** Also put the days in the school calendar. */
    holiday: z
      .object({ title: z.string().trim().min(1).max(200), start_date: date, end_date: date })
      .strict()
      .optional(),
  })
  .strict()
  .refine((b) => !b.holiday || (b.audience.type === 'school' && b.holiday.start_date <= b.holiday.end_date));

const updateBody = z
  .object({ version: z.number().int().positive(), state: z.enum(['active', 'clear']), text })
  .strict();

function fail(c: Ctx, action: string, status: 404 | 409 | 422, code: string, message: string) {
  logFeatureError(c, FEATURE, action, code);
  return c.json({ error: { code, message } }, status);
}

const json = async (c: Ctx) => c.req.json().catch(() => null) as Promise<unknown>;

async function audienceExists(kv: KVNamespace, audience: EmergencyAudience): Promise<boolean> {
  if (audience.type === 'classes') {
    return (await Promise.all(audience.class_ids.map((c) => getClass(kv, c)))).every((c) => c !== null);
  }
  return audience.type === 'school' || (await getRoute(kv, audience.route_id)) !== null;
}

async function adminView(kv: KVNamespace, message: EmergencyMessage) {
  const progress = await sendProgress(kv, message.id);
  return {
    id: message.id,
    kind: message.kind,
    audience: message.audience,
    version: versionOf(message),
    state: latest(message).state,
    /** No longer in the app, so it cannot be updated. */
    ended: !isShown(message) || versionOf(message) >= MAX_UPDATES,
    updates: message.updates.map(({ state, text: words, at }) => ({ state, text: words, at })),
    sending: progress && {
      done: progress.done,
      checked: progress.checked,
      total: progress.total,
      phones: progress.phones,
    },
  };
}

async function getList(c: Ctx) {
  const list = (await listEmergencies(c.env.KV)).slice(0, 20);
  return c.json({ today: todayIst(), data: await Promise.all(list.map((m) => adminView(c.env.KV, m))) });
}

/** How many it reaches, asked before it is sent. */
async function postPreview(c: Ctx) {
  const body = audienceBody.safeParse(await json(c));
  if (!body.success) return fail(c, 'preview', 422, 'VALIDATION_ERROR', 'Invalid request');
  const kv = c.env.KV;
  const teachers = (await listTeachers(kv)).filter((t) => t.status === 'active').length;
  const ids = new Set(await candidateIds(kv, body.data));
  const children = (await listAllStudents(kv)).filter((s) => ids.has(s.id) && isMeant(body.data, s)).length;
  return c.json({ children, teachers });
}

async function postCreate(c: Ctx) {
  const body = createBody.safeParse(await json(c));
  if (!body.success) return fail(c, 'send', 422, 'VALIDATION_ERROR', 'Invalid request');
  const { holiday, ...input } = body.data;
  const kv = c.env.KV;
  const by = c.get('userId');
  if (!(await audienceExists(kv, input.audience))) return fail(c, 'send', 404, 'NOT_FOUND', 'Class or bus route not found');

  const { message, created } = await createEmergency(kv, { ...input, by });
  // Also for a repeated request whose first try stopped half way.
  if (created || !(await sendProgress(kv, message.id))) await startSending(kv, message);
  let holidayAdded = false;
  if (created) {
    await appendAuditEvent(kv, {
      actorUserId: by,
      action: 'emergency.send',
      meta: { emergency_id: message.id, kind: message.kind, audience: message.audience.type },
    });
    if (holiday) {
      const event = await createCalendarEvent(kv, {
        author_user_id: by,
        ...holiday,
        body: '',
        scope: 'school',
        publish: true,
        kind: 'holiday',
        holiday_type: 'special',
      });
      holidayAdded = event.ok;
    }
  }
  logFeatureSuccess(c, FEATURE, 'send', { emergency_id: message.id });
  return c.json({ ...(await adminView(kv, message)), holiday_added: holidayAdded }, created ? 201 : 200);
}

async function postUpdate(c: Ctx) {
  const body = updateBody.safeParse(await json(c));
  if (!body.success) return fail(c, 'update', 422, 'VALIDATION_ERROR', 'Invalid request');
  const kv = c.env.KV;
  const messageId = c.req.param('id')!;
  if (!(await getEmergency(kv, messageId))) return fail(c, 'update', 404, 'NOT_FOUND', 'Message not found');
  const message = await updateEmergency(kv, messageId, { ...body.data, by: c.get('userId') });
  if (!message) return fail(c, 'update', 409, 'CHANGED', 'The message was updated or has ended');
  await startSending(kv, message);
  await appendAuditEvent(kv, {
    actorUserId: c.get('userId'),
    action: 'emergency.update',
    meta: { emergency_id: message.id, state: body.data.state },
  });
  logFeatureSuccess(c, FEATURE, 'update', { emergency_id: message.id });
  return c.json(await adminView(kv, message));
}

async function postSendNext(c: Ctx) {
  const message = await getEmergency(c.env.KV, c.req.param('id')!);
  const progress = message && isShown(message) ? await sendNext(c.env, message) : null;
  if (!progress) return fail(c, 'send_next', 409, 'CHANGED', 'The message was updated or has ended');
  return c.json(progress);
}

async function getReport(c: Ctx) {
  const message = await getEmergency(c.env.KV, c.req.param('id')!);
  const offset = Number(c.req.query('offset') ?? 0);
  if (!message || !Number.isInteger(offset) || offset < 0) return fail(c, 'report', 404, 'NOT_FOUND', 'Message not found');
  return c.json(await emergencyReport(c.env.KV, message, offset));
}

const mine = (c: Ctx) => emergenciesFor(c.env.KV, c.get('userId'), c.get('activeMode') === 'LinkedContact');

async function postSeen(c: Ctx) {
  const body = z.object({ version: z.number().int().positive() }).strict().safeParse(await json(c));
  if (!body.success) return fail(c, 'seen', 422, 'VALIDATION_ERROR', 'Invalid request');
  const message = (await mine(c)).find((m) => m.id === c.req.param('id'));
  if (!message) return fail(c, 'seen', 404, 'NOT_FOUND', 'Message not found');
  // Confirming the text before the last update does not count for the new one.
  if (message.version !== body.data.version) return fail(c, 'seen', 409, 'CHANGED', 'The message was updated');
  await confirmSeen(c.env.KV, message.id, message.version, c.get('userId'));
  return c.json({ ok: true });
}

export function registerEmergencyRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const limit = rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:emergency' });
  app.get('/v1/admin/emergencies', ...admin, getList);
  app.post('/v1/admin/emergencies/preview', ...admin, postPreview);
  app.post('/v1/admin/emergencies', ...admin, limit, postCreate);
  app.post('/v1/admin/emergencies/:id/update', ...admin, limit, postUpdate);
  app.post('/v1/admin/emergencies/:id/send-next', ...admin, postSendNext);
  app.get('/v1/admin/emergencies/:id/report', ...admin, getReport);

  const reader = [sessionAuth, requireCapability('LinkedContact', 'Teacher')] as const;
  app.get('/v1/emergencies', ...reader, async (c) => c.json({ data: await mine(c) }));
  app.post('/v1/emergencies/:id/seen', ...reader, postSeen);
}
