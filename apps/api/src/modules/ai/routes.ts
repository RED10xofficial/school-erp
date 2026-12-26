import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { linkedContactStudentView } from '../roster/roster-store';
import {
  acceptAiConsent,
  adminAiConsentsView,
  aiNoticeVersion,
  aiConsentFor,
  endAiConsent,
  getAiFlag,
  isPrimaryGuardian,
  setAiFlag,
} from './consent-store';
import {
  AI_CONNECTION_KINDS,
  connectionHost,
  getConnection,
  publicConnection,
  removeConnection,
  saveConnection,
} from './connection';
import { AI_LANGUAGES, AI_TOPICS, aiProvider } from './provider';
import { buildPayload } from './signals';
import { childMaterials } from '../homework/material-store';

const FEATURE = 'ai';
const REPLY_MAX = 4000;
const PRACTICE_MAX = 5;

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const flagBody = z.object({ enabled: z.boolean() });
const consentBody = z.object({ student_id: z.string(), accepted: z.literal(true), notice_version: z.string() });
const connectionBody = z.object({
  kind: z.enum(AI_CONNECTION_KINDS),
  base_url: z.string().trim().max(200),
  model: z.string().trim().min(1).max(100),
  data_location: z.string().trim().min(2).max(100),
  api_key: z.string().trim().min(1).max(500).optional(),
  // DPDP: the school confirms this itself; there is no saving without it.
  dpa_confirmed: z.literal(true),
});
const askBody = z.object({ topic: z.enum(AI_TOPICS), language: z.enum(AI_LANGUAGES) });

const FAILURES = {
  NOT_SET: [422, 'Choose a child first'],
  NOT_FOUND: [404, 'Not found'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
  VALIDATION_ERROR: [422, 'Invalid request'],
  AI_DISABLED: [403, 'The school has not turned on the AI helper'],
  AI_CONSENT_REQUIRED: [403, 'The primary guardian has not agreed to AI use'],
  NOT_PRIMARY_GUARDIAN: [403, 'Only the primary guardian can decide this'],
  NOTICE_OUTDATED: [409, 'Reload to read the latest notice'],
  CHILD_CHANGED: [409, 'The selected child has changed'],
  AI_NO_DATA: [422, 'There is nothing published to summarise yet'],
  AI_SCRUB_FAILED: [422, 'Personal details could not be removed, so nothing was sent'],
  AI_UNAVAILABLE: [503, 'The AI helper is not available right now'],
  AI_URL_NOT_ALLOWED: [422, 'Use an https address of a public service'],
  AI_KEY_REQUIRED: [422, 'Enter the API key'],
  AI_KEY_SECRET_MISSING: [503, 'The server has no secret set for storing the key'],
  AI_NOT_CONNECTED: [409, 'No AI service is connected'],
  AI_PROVIDER_ERROR: [502, 'The AI helper could not answer. Try again later'],
} as const;
type Failure = keyof typeof FAILURES;

/** Codes only: provider errors and payloads are never logged (AC 9). */
function fail(c: Ctx, action: string, code: Failure) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

async function parseBody<T>(c: Ctx, schema: z.ZodType<T>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `ai.${action}`, meta });
}

/** The provider now in use, and who it sends to (null for the demo). */
export async function currentAi(env: Env) {
  const connection = await getConnection(env.KV);
  return {
    provider: aiProvider(env, connection),
    recipient: connection ? { host: connectionHost(connection), data_location: connection.data_location } : null,
  };
}

// --- Admin ---

async function getSettings(c: Ctx) {
  const flag = await getAiFlag(c.env.KV);
  return c.json({ ...flag, provider: (await currentAi(c.env)).provider?.name ?? null });
}

async function putSettings(c: Ctx) {
  const body = await parseBody(c, flagBody);
  if (!body) return fail(c, 'settings', 'VALIDATION_ERROR');
  await setAiFlag(c.env.KV, body.enabled);
  await audit(c, 'settings', { enabled: String(body.enabled) });
  logFeatureSuccess(c, FEATURE, 'settings', { enabled: body.enabled });
  return getSettings(c);
}

async function getConsents(c: Ctx) {
  const data = await adminAiConsentsView(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_consents');
  return c.json({ data });
}

async function getAiConnection(c: Ctx) {
  const connection = await getConnection(c.env.KV);
  return c.json({ connection: connection ? publicConnection(connection) : null });
}

async function putAiConnection(c: Ctx) {
  const body = await parseBody(c, connectionBody);
  if (!body) return fail(c, 'connect', 'VALIDATION_ERROR');
  const saved = await saveConnection(c.env, body);
  if (!saved.ok) return fail(c, 'connect', saved.code);
  const { connection } = saved;
  await audit(c, 'connect', {
    host: connectionHost(connection),
    model: connection.model,
    data_location: connection.data_location,
  });
  logFeatureSuccess(c, FEATURE, 'connect', { kind: connection.kind });
  return c.json({ connection: publicConnection(connection) });
}

async function deleteAiConnection(c: Ctx) {
  const connection = await getConnection(c.env.KV);
  if (connection) {
    await removeConnection(c.env.KV);
    await audit(c, 'disconnect', { host: connectionHost(connection) });
  }
  logFeatureSuccess(c, FEATURE, 'disconnect');
  return c.json({ connection: null });
}

/** A fixed sentence goes to the service; nothing about the school or a child. */
async function testAiConnection(c: Ctx) {
  const { provider } = await currentAi(c.env);
  if (!provider?.write) return fail(c, 'test', 'AI_NOT_CONNECTED');
  try {
    await provider.write('This is a connection test.', 'Reply with the single word OK.');
  } catch {
    return fail(c, 'test', 'AI_PROVIDER_ERROR');
  }
  logFeatureSuccess(c, FEATURE, 'test');
  return c.json({ ok: true });
}

// --- Parent (LinkedContact) ---

async function activeChild(c: Ctx): Promise<{ ok: true; studentId: string } | { ok: false; code: Failure }> {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(c.env.KV, c.get('userId'), studentId);
  return view.ok ? { ok: true, studentId } : { ok: false, code: view.code };
}

async function parentView(c: Ctx, studentId: string) {
  const [flag, consent, isPrimary] = await Promise.all([
    getAiFlag(c.env.KV),
    aiConsentFor(c.env.KV, studentId),
    isPrimaryGuardian(c.env.KV, c.get('userId'), studentId),
  ]);
  const { provider, recipient } = await currentAi(c.env);
  return c.json({
    student_id: studentId,
    available: flag.enabled && provider != null,
    provider: provider?.name ?? null,
    is_primary_guardian: isPrimary,
    consent: { status: consent.status, accepted_at: consent.accepted_at },
    notice_version: await aiNoticeVersion(c.env.KV),
    recipient,
  });
}

async function getParentAi(c: Ctx) {
  const child = await activeChild(c);
  if (!child.ok) return fail(c, 'parent_view', child.code);
  return parentView(c, child.studentId);
}

async function postConsent(c: Ctx) {
  const child = await activeChild(c);
  if (!child.ok) return fail(c, 'consent_accept', child.code);
  const body = await parseBody(c, consentBody);
  if (!body) return fail(c, 'consent_accept', 'VALIDATION_ERROR');
  // Consent must be for the child the guardian was looking at, on the notice they read.
  if (body.student_id !== child.studentId) return fail(c, 'consent_accept', 'CHILD_CHANGED');
  const version = await aiNoticeVersion(c.env.KV);
  if (body.notice_version !== version) return fail(c, 'consent_accept', 'NOTICE_OUTDATED');
  if (!(await getAiFlag(c.env.KV)).enabled) return fail(c, 'consent_accept', 'AI_DISABLED');
  if (!(await isPrimaryGuardian(c.env.KV, c.get('userId'), child.studentId))) {
    return fail(c, 'consent_accept', 'NOT_PRIMARY_GUARDIAN');
  }
  await acceptAiConsent(c.env.KV, child.studentId);
  await audit(c, 'consent_accept', { student_id: child.studentId, notice_version: version });
  logFeatureSuccess(c, FEATURE, 'consent_accept');
  return parentView(c, child.studentId);
}

/** Works even while the school's switch is off: withdrawing must always be possible. */
async function deleteConsent(c: Ctx) {
  const child = await activeChild(c);
  if (!child.ok) return fail(c, 'consent_withdraw', child.code);
  if (!(await isPrimaryGuardian(c.env.KV, c.get('userId'), child.studentId))) {
    return fail(c, 'consent_withdraw', 'NOT_PRIMARY_GUARDIAN');
  }
  if (await endAiConsent(c.env.KV, child.studentId)) {
    await audit(c, 'consent_withdraw', { student_id: child.studentId });
  }
  logFeatureSuccess(c, FEATURE, 'consent_withdraw');
  return parentView(c, child.studentId);
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function postAsk(c: Ctx) {
  const child = await activeChild(c);
  if (!child.ok) return fail(c, 'ask', child.code);
  if (!(await getAiFlag(c.env.KV)).enabled) return fail(c, 'ask', 'AI_DISABLED');
  if ((await aiConsentFor(c.env.KV, child.studentId)).status !== 'accepted') {
    return fail(c, 'ask', 'AI_CONSENT_REQUIRED');
  }
  const body = await parseBody(c, askBody);
  if (!body) return fail(c, 'ask', 'VALIDATION_ERROR');
  const { provider } = await currentAi(c.env);
  if (!provider) return fail(c, 'ask', 'AI_UNAVAILABLE');

  const signals = await buildPayload(c.env.KV, c.get('userId'), child.studentId, body.topic, body.language);
  if (!signals.ok) return fail(c, 'ask', signals.code);

  // Metadata only, kept 90 days by the audit log: neither the prompt nor the reply is stored.
  const meta = {
    student_id: child.studentId,
    topic: body.topic,
    provider: provider.name,
    prompt_hash: await sha256(JSON.stringify(signals.payload)),
  };
  let reply = '';
  try {
    reply = (await provider.complete(signals.payload)).trim().slice(0, REPLY_MAX);
  } catch {
    // Handled below with an empty reply; the error itself may echo the payload.
  }
  await audit(c, 'ask', { ...meta, outcome: reply ? 'ok' : 'provider_error' });
  if (!reply) return fail(c, 'ask', 'AI_PROVIDER_ERROR');
  logFeatureSuccess(c, FEATURE, 'ask', { topic: body.topic, prompt_hash: meta.prompt_hash });
  // F61: added by the school system, not the AI step: whom to talk to and what to practise.
  const concerns = body.topic === 'attendance' ? [] : signals.concerns;
  let practice: Array<{ subject_name: string; title: string }> = [];
  if (concerns.length > 0) {
    const materials = await childMaterials(c.env.KV, c.get('userId'), child.studentId);
    const wanted = new Set(concerns.map((s) => s.subject_id));
    practice = (materials.ok ? materials.data : [])
      .filter((s) => wanted.has(s.subject_id))
      .flatMap((s) => s.items.slice(0, 2).map((item) => ({ subject_name: s.subject_name, title: item.title })))
      .slice(0, PRACTICE_MAX);
  }
  return c.json({ topic: body.topic, reply, provider: provider.name, concerns, practice, notes: signals.notes });
}

export function registerAiRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;

  app.get('/v1/admin/ai/settings', ...admin, getSettings);
  app.put('/v1/admin/ai/settings', ...admin, putSettings);
  app.get('/v1/admin/ai/consents', ...admin, getConsents);
  app.get('/v1/admin/ai/connection', ...admin, getAiConnection);
  app.put('/v1/admin/ai/connection', ...admin, putAiConnection);
  app.delete('/v1/admin/ai/connection', ...admin, deleteAiConnection);
  app.post(
    '/v1/admin/ai/connection/test',
    ...admin,
    rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:ai_test' }),
    testAiConnection,
  );

  app.get('/v1/linked-contact/ai', ...parent, getParentAi);
  app.post('/v1/linked-contact/ai/consent', ...parent, postConsent);
  app.delete('/v1/linked-contact/ai/consent', ...parent, deleteConsent);
  app.post(
    '/v1/linked-contact/ai/ask',
    ...parent,
    rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:ai_ask' }),
    postAsk,
  );
}
