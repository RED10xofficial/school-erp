import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { acceptAiConsent, endAiConsent, getAiFlag, isPrimaryGuardian } from '../ai/consent-store';
import { currentAi } from '../ai/routes';
import { appendAuditEvent } from '../auth/audit-store';
import { getStudent, linkedContactStudentView, revokePrimaryGuardian } from '../roster/roster-store';
import {
  adminConsentsView,
  CONSENT_PURPOSES,
  consentLog,
  consentsFor,
  endAllConsents,
  getPrivacyContact,
  NOTICE_LANGUAGES,
  noticeVersion,
  recordConsent,
  setPrivacyContact,
} from './consent-store';

const FEATURE = 'consent';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const decisionBody = z.object({
  student_id: z.string(),
  purpose: z.enum(CONSENT_PURPOSES),
  granted: z.boolean(),
  notice_version: z.string(),
  language: z.enum(NOTICE_LANGUAGES),
});

const contactBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    email: z.union([z.literal(''), z.string().trim().email().max(120)]),
    phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[\d\s-]{6,20}$/)]),
  })
  .refine((v) => v.email !== '' || v.phone !== '');

const FAILURES = {
  NOT_SET: [422, 'Choose a child first'],
  NOT_FOUND: [404, 'Not found'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
  VALIDATION_ERROR: [422, 'Invalid request'],
  NOT_PRIMARY_GUARDIAN: [403, 'Only the primary guardian can decide this'],
  NOTICE_OUTDATED: [409, 'Reload to read the latest notice'],
  CHILD_CHANGED: [409, 'The selected child has changed'],
  AI_DISABLED: [403, 'The school has not turned on the AI helper'],
} as const;
type Failure = keyof typeof FAILURES;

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
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `consent.${action}`, meta });
}

// --- Parent (LinkedContact) ---

async function activeChild(c: Ctx): Promise<{ ok: true; studentId: string } | { ok: false; code: Failure }> {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(c.env.KV, c.get('userId'), studentId);
  return view.ok ? { ok: true, studentId } : { ok: false, code: view.code };
}

async function aiState(c: Ctx) {
  const [flag, { provider, recipient }] = await Promise.all([getAiFlag(c.env.KV), currentAi(c.env)]);
  return { available: flag.enabled && provider != null, recipient };
}

async function parentView(c: Ctx, studentId: string) {
  const [{ states }, isPrimary, contact, ai] = await Promise.all([
    consentsFor(c.env.KV, studentId),
    isPrimaryGuardian(c.env.KV, c.get('userId'), studentId),
    getPrivacyContact(c.env.KV),
    aiState(c),
  ]);
  const aiVersion = await noticeVersion(c.env.KV, 'ai');
  const privacyVersion = await noticeVersion(c.env.KV, 'core');
  return c.json({
    student_id: studentId,
    is_primary_guardian: isPrimary,
    contact,
    purposes: CONSENT_PURPOSES.map((purpose) => ({
      purpose,
      ...states[purpose],
      notice_version: purpose === 'ai' ? aiVersion : privacyVersion,
      available: purpose !== 'ai' || ai.available,
      ...(purpose === 'ai' ? { recipient: ai.recipient } : {}),
    })),
  });
}

async function getParentPrivacy(c: Ctx) {
  const child = await activeChild(c);
  if (!child.ok) return fail(c, 'parent_view', child.code);
  return parentView(c, child.studentId);
}

async function putConsent(c: Ctx) {
  const child = await activeChild(c);
  if (!child.ok) return fail(c, 'decide', child.code);
  const body = await parseBody(c, decisionBody);
  if (!body) return fail(c, 'decide', 'VALIDATION_ERROR');
  const { purpose, granted } = body;
  const kv = c.env.KV;
  // The decision must be for the child the guardian was looking at.
  if (body.student_id !== child.studentId) return fail(c, 'decide', 'CHILD_CHANGED');
  const [{ primary }, isPrimary] = await Promise.all([
    consentsFor(kv, child.studentId),
    isPrimaryGuardian(kv, c.get('userId'), child.studentId),
  ]);
  if (!primary || !isPrimary) return fail(c, 'decide', 'NOT_PRIMARY_GUARDIAN');
  // Agreeing needs the current notice and an open feature; withdrawing must always be possible.
  if (granted && body.notice_version !== (await noticeVersion(kv, purpose))) return fail(c, 'decide', 'NOTICE_OUTDATED');
  if (granted && purpose === 'ai' && !(await aiState(c)).available) return fail(c, 'decide', 'AI_DISABLED');

  const freezes = purpose === 'core' && !granted;
  // Freeze first: if a later step fails, access is already closed.
  if (freezes) await revokePrimaryGuardian(kv, primary.id);
  if (purpose !== 'ai') await recordConsent(kv, primary, purpose, granted, body.language);
  else if (granted) await acceptAiConsent(kv, child.studentId);
  else await endAiConsent(kv, child.studentId);
  if (freezes) await endAllConsents(kv, child.studentId, 'guardian');

  await audit(c, granted ? 'accept' : 'withdraw', {
    student_id: child.studentId,
    purpose,
    notice_version: await noticeVersion(kv, purpose),
  });
  logFeatureSuccess(c, FEATURE, granted ? 'accept' : 'withdraw', { purpose });
  // The app reloads after a decision; a frozen child then shows as frozen everywhere.
  return c.json({ purpose, granted, frozen: freezes });
}

// --- Admin (read-only for consents: the office cannot agree for a parent) ---

async function getAdminConsents(c: Ctx) {
  const data = await adminConsentsView(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_list');
  return c.json({ data });
}

async function getAdminConsentLog(c: Ctx) {
  const studentId = c.req.param('studentId') ?? '';
  if (!(await getStudent(c.env.KV, studentId))) return fail(c, 'admin_log', 'NOT_FOUND');
  const data = await consentLog(c.env.KV, studentId);
  logFeatureSuccess(c, FEATURE, 'admin_log');
  return c.json({ data });
}

async function getContact(c: Ctx) {
  return c.json({ contact: await getPrivacyContact(c.env.KV) });
}

async function putContact(c: Ctx) {
  const body = await parseBody(c, contactBody);
  if (!body) return fail(c, 'contact', 'VALIDATION_ERROR');
  await setPrivacyContact(c.env.KV, body);
  await audit(c, 'contact_update', {});
  logFeatureSuccess(c, FEATURE, 'contact');
  return c.json({ contact: body });
}

export function registerConsentRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;

  app.get('/v1/admin/privacy/consents', ...admin, getAdminConsents);
  app.get('/v1/admin/privacy/consents/:studentId/log', ...admin, getAdminConsentLog);
  app.get('/v1/admin/privacy/contact', ...admin, getContact);
  app.put('/v1/admin/privacy/contact', ...admin, putContact);

  app.get('/v1/linked-contact/privacy', ...parent, getParentPrivacy);
  app.put(
    '/v1/linked-contact/privacy/consents',
    ...parent,
    rateLimit({ windowSecs: 60, maxRequests: 30, keyPrefix: 'rl:consent' }),
    putConsent,
  );
}
