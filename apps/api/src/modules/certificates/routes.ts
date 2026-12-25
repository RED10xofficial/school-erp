import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import type { PrintLanguage } from '../exams/report-card-html';
import { afterResponse, notifyCertificate } from '../push/notify';
import { certificateHtml } from './certificate-html';
import {
  adminCertificates,
  adminPrintable,
  askCertificate,
  cancelRequest,
  CERTIFICATE_TYPES,
  DATE_FIELDS,
  draftCertificate,
  FIELD_NAMES,
  issueCertificate,
  parentCertificates,
  parentPrintable,
  refuseRequest,
  withdrawCertificate,
  type Certificate,
  type Fields,
  type PrintableCertificate,
} from './certificate-store';

const FEATURE = 'certificates';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const type = z.enum(CERTIFICATE_TYPES);
const feeYear = z.string().regex(/^\d{4}-\d{2}$/);
const text = z.string().trim().max(200);
/** A real calendar day, or nothing. */
const day = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/)
  .refine((v) => {
    if (!v) return true;
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });

const askBody = z.object({
  student_id: z.string().min(1),
  type,
  purpose: text,
  fee_year: feeYear.nullable().default(null),
});
const issueBody = z.object({
  request_id: z.string().min(1).nullable(),
  student_id: z.string().min(1),
  type,
  fields: z.object(
    Object.fromEntries(FIELD_NAMES.map((name) => [name, (DATE_FIELDS.includes(name) ? day : text).optional()])),
  ),
  fee_year: feeYear.nullable().default(null),
  due_ids: z.array(z.string()).max(200).default([]),
  note: text.default(''),
});
const reasonBody = z.object({ reason: text.min(1) });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  MISSING_FIELDS: [422, 'Some details are missing'],
  BAD_DATES: [422, 'The dates do not fit together'],
  BAD_YEAR: [422, 'Choose this or the last financial year'],
  NO_PAYMENTS: [422, 'No payments in this financial year are chosen'],
  NOT_LINKED: [403, 'Not linked to this student'],
  NOT_ALLOWED: [403, 'This certificate cannot be asked for'],
  NOT_FOUND: [404, 'Not found'],
  HAS_LEFT: [409, 'The child has left the school'],
  ALREADY_OPEN: [409, 'This was already asked for'],
  TOO_MANY_OPEN: [409, 'Too many open requests'],
  ALREADY_ISSUED: [409, 'This child already has a transfer certificate'],
  NOT_OPEN: [409, 'This request is already closed'],
  NOT_ISSUED: [409, 'This certificate is not valid any more'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

async function parseBody<S extends z.ZodTypeAny>(c: Ctx, schema: S): Promise<z.infer<S> | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/** Audited without what was written: a reason may be private. */
async function audit(c: Ctx, action: string, row: Certificate) {
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `${FEATURE}.${action}`,
    meta: { certificate_id: row.id, type: row.type, student_id: row.student_id, number: row.issued?.number ?? '' },
  });
  logFeatureSuccess(c, FEATURE, action, { type: row.type });
}

const idOf = (c: Ctx) => c.req.param('id') ?? '';
const language = (c: Ctx): PrintLanguage => (c.req.query('lang') === 'ml' ? 'ml' : 'en');

function page(c: Ctx, cert: PrintableCertificate | null) {
  if (!cert) return fail(c, 'print', 'NOT_FOUND');
  logFeatureSuccess(c, FEATURE, 'print', { type: cert.type });
  return c.json({ html: certificateHtml(cert, language(c)) });
}

// --- Parent ---

const getOwn = async (c: Ctx) => c.json(await parentCertificates(c.env.KV, c.get('userId')));

async function postRequest(c: Ctx) {
  const body = await parseBody(c, askBody);
  if (!body) return fail(c, 'ask', 'VALIDATION_ERROR');
  const result = await askCertificate(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'ask', result.code);
  await audit(c, 'asked', result.row);
  return c.json({ id: result.row.id }, 201);
}

async function postCancel(c: Ctx) {
  const result = await cancelRequest(c.env.KV, c.get('userId'), idOf(c));
  if (!result.ok) return fail(c, 'cancel', result.code);
  await audit(c, 'cancelled', result.row);
  return c.json({ ok: true });
}

const getOwnPage = async (c: Ctx) => page(c, await parentPrintable(c.env.KV, c.get('userId'), idOf(c)));

// --- Office ---

async function getAll(c: Ctx) {
  const filter = { before: c.req.query('before'), studentId: c.req.query('student_id') };
  return c.json(await adminCertificates(c.env.KV, filter));
}

async function getDraft(c: Ctx) {
  const query = z
    .object({ student_id: z.string().min(1), type, fee_year: feeYear.optional() })
    .safeParse(c.req.query());
  if (!query.success) return fail(c, 'draft', 'VALIDATION_ERROR');
  const { student_id, type: wanted, fee_year } = query.data;
  const result = await draftCertificate(c.env.KV, student_id, wanted, { fee_year });
  return result.ok ? c.json(result.draft) : fail(c, 'draft', result.code);
}

async function postIssue(c: Ctx) {
  const body = await parseBody(c, issueBody);
  if (!body) return fail(c, 'issue', 'VALIDATION_ERROR');
  const result = await issueCertificate(c.env.KV, c.get('userId'), { ...body, fields: body.fields as Fields });
  if (!result.ok) return fail(c, 'issue', result.code);
  await audit(c, 'issued', result.row);
  await afterResponse(c, notifyCertificate(c.env, result.row));
  return c.json({ id: result.row.id, number: result.row.issued!.number }, 201);
}

async function postRefuse(c: Ctx) {
  const body = await parseBody(c, reasonBody);
  if (!body) return fail(c, 'refuse', 'VALIDATION_ERROR');
  const result = await refuseRequest(c.env.KV, c.get('userId'), idOf(c), body.reason);
  if (!result.ok) return fail(c, 'refuse', result.code);
  await audit(c, 'refused', result.row);
  await afterResponse(c, notifyCertificate(c.env, result.row));
  return c.json({ ok: true });
}

async function postWithdraw(c: Ctx) {
  const body = await parseBody(c, reasonBody);
  if (!body) return fail(c, 'withdraw', 'VALIDATION_ERROR');
  const result = await withdrawCertificate(c.env.KV, c.get('userId'), idOf(c), body.reason);
  if (!result.ok) return fail(c, 'withdraw', result.code);
  await audit(c, 'withdrawn', result.row);
  await afterResponse(c, notifyCertificate(c.env, result.row));
  return c.json({ ok: true });
}

const getPage = async (c: Ctx) => page(c, await adminPrintable(c.env.KV, idOf(c)));

export function registerCertificateRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  const limit = rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:certificates' });

  app.get('/v1/linked-contact/certificates', ...parent, getOwn);
  app.post('/v1/linked-contact/certificates', ...parent, limit, postRequest);
  app.post('/v1/linked-contact/certificates/:id/cancel', ...parent, limit, postCancel);
  app.get('/v1/linked-contact/certificates/:id/print', ...parent, getOwnPage);

  app.get('/v1/admin/certificates', ...admin, getAll);
  app.get('/v1/admin/certificates/draft', ...admin, getDraft);
  app.post('/v1/admin/certificates', ...admin, postIssue);
  app.post('/v1/admin/certificates/:id/refuse', ...admin, postRefuse);
  app.post('/v1/admin/certificates/:id/withdraw', ...admin, postWithdraw);
  app.get('/v1/admin/certificates/:id/print', ...admin, getPage);
}
