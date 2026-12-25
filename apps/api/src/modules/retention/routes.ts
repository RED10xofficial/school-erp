import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { RETENTION_OPTIONS, retentionView, updateRetention, type RetentionType } from './retention-store';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const period = (type: RetentionType) =>
  z
    .number()
    .nullable()
    .refine((months) => RETENTION_OPTIONS[type].includes(months))
    .optional();

const body = z
  .object({
    chat: period('chat'),
    announcements: period('announcements'),
    leave: period('leave'),
    homework: period('homework'),
    meetings: period('meetings'),
    cases: period('cases'),
    audit: period('audit'),
  })
  .strict();

async function getRetention(c: Ctx) {
  return c.json(await retentionView(c.env.KV));
}

async function putRetention(c: Ctx) {
  const parsed = body.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    logFeatureError(c, 'retention', 'update', 'VALIDATION_ERROR');
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } }, 422);
  }
  const changes = await updateRetention(c.env.KV, parsed.data);
  if (Object.keys(changes).length > 0) {
    await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: 'retention.update', meta: changes });
  }
  logFeatureSuccess(c, 'retention', 'update', changes);
  return c.json(await retentionView(c.env.KV));
}

export function registerRetentionRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/privacy/retention', ...admin, getRetention);
  app.put('/v1/admin/privacy/retention', ...admin, putRetention);
}
