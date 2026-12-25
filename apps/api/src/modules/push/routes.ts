import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { appendAuditEvent } from '../auth/audit-store';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { getPushUser, registerDevice, saveOfficeHours, savePreferences } from './device-store';
import { getQuietHours, saveQuietHours } from './quiet-hours';
import { pushSender } from './sender';

const FEATURE = 'push';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

/** `StandInToken` is what a development build sends when it has no Expo project. */
const deviceBody = z.object({
  token: z.string().max(200).regex(/^(ExponentPushToken|StandInToken)\[[\w-]+\]$/),
  language: z.enum(['en', 'ml']),
});

const preferencesBody = z
  .object({
    attendance: z.boolean(),
    bus: z.boolean(),
    requests: z.boolean(),
    health: z.boolean(),
    events: z.boolean(),
    chat: z.boolean(),
    homework: z.boolean(),
  })
  .partial()
  .strict();

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const quietBody = z
  .object({ enabled: z.boolean(), from: time, to: time, rest_days: z.boolean() })
  .strict()
  // From an evening to the next morning.
  .refine((q) => q.from >= '12:00' && q.to < '12:00');

const officeBody = z
  .object({ office_hours: z.object({ from: time, to: time }).strict().refine((h) => h.from < h.to).nullable() })
  .strict();

function invalid(c: Ctx, action: string) {
  logFeatureError(c, FEATURE, action, 'VALIDATION_ERROR');
  return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } }, 422);
}

async function getSettings(c: Ctx) {
  const [{ preferences, office_hours }, quiet_hours] = await Promise.all([
    getPushUser(c.env.KV, c.get('userId')),
    getQuietHours(c.env.KV),
  ]);
  return c.json({
    available: pushSender(c.env) != null,
    preferences,
    quiet_hours,
    ...(c.get('activeMode') === 'Teacher' ? { office_hours } : {}),
  });
}

async function putDevice(c: Ctx) {
  const body = deviceBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return invalid(c, 'register');
  if (!pushSender(c.env)) {
    return c.json({ error: { code: 'UNAVAILABLE', message: 'Phone notifications are not available' } }, 409);
  }
  await registerDevice(c.env.KV, c.get('userId'), { ...body.data, session_id: c.get('session').id });
  logFeatureSuccess(c, FEATURE, 'register');
  return c.json({ ok: true });
}

async function putPreferences(c: Ctx) {
  const body = preferencesBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return invalid(c, 'preferences');
  const preferences = await savePreferences(c.env.KV, c.get('userId'), body.data);
  logFeatureSuccess(c, FEATURE, 'preferences');
  return c.json({ preferences });
}

async function putOfficeHours(c: Ctx) {
  const body = officeBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return invalid(c, 'office_hours');
  await saveOfficeHours(c.env.KV, c.get('userId'), body.data.office_hours);
  logFeatureSuccess(c, FEATURE, 'office_hours');
  return c.json(body.data);
}

async function putQuietHours(c: Ctx) {
  const body = quietBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return invalid(c, 'quiet_hours');
  await saveQuietHours(c.env.KV, body.data);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'push.quiet_hours',
    meta: { hours: body.data.enabled ? `${body.data.from}-${body.data.to}` : 'off', rest_days: String(body.data.rest_days) },
  });
  logFeatureSuccess(c, FEATURE, 'quiet_hours');
  return c.json(body.data);
}

export function registerPushRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/notifications', ...parent, getSettings);
  app.put('/v1/linked-contact/notifications/device', ...parent, putDevice);
  app.put('/v1/linked-contact/notifications/preferences', ...parent, putPreferences);

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/notifications', ...teacher, getSettings);
  app.put('/v1/teacher/notifications/device', ...teacher, putDevice);
  app.put('/v1/teacher/notifications/preferences', ...teacher, putPreferences);
  app.put('/v1/teacher/notifications/office-hours', ...teacher, putOfficeHours);

  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/quiet-hours', ...admin, async (c) => c.json(await getQuietHours(c.env.KV)));
  app.put('/v1/admin/quiet-hours', ...admin, putQuietHours);
}
