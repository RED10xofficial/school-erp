import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { getPushUser, registerDevice, savePreferences } from './device-store';
import { pushSender } from './sender';

const FEATURE = 'push';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

/** `StandInToken` is what a development build sends when it has no Expo project. */
const deviceBody = z.object({
  token: z.string().max(200).regex(/^(ExponentPushToken|StandInToken)\[[\w-]+\]$/),
  language: z.enum(['en', 'ml']),
});

const preferencesBody = z
  .object({ attendance: z.boolean(), bus: z.boolean(), requests: z.boolean(), health: z.boolean(), events: z.boolean() })
  .partial()
  .strict();

function invalid(c: Ctx, action: string) {
  logFeatureError(c, FEATURE, action, 'VALIDATION_ERROR');
  return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } }, 422);
}

async function getSettings(c: Ctx) {
  const { preferences } = await getPushUser(c.env.KV, c.get('userId'));
  return c.json({ available: pushSender(c.env) != null, preferences });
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

export function registerPushRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/notifications', ...parent, getSettings);
  app.put('/v1/linked-contact/notifications/device', ...parent, putDevice);
  app.put('/v1/linked-contact/notifications/preferences', ...parent, putPreferences);
}
