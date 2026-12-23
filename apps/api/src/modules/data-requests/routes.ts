import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyDataRequest } from '../push/notify';
import { erasurePreview, scheduleErasure, stopErasure } from './erasure';
import {
  adminRequestsView,
  answerDataRequest,
  cancelDataRequest,
  createDataRequest,
  myDataView,
  parentRequestsView,
  REQUEST_TYPES,
} from './data-request-store';

const FEATURE = 'data_request';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const TEXT_MAX = 1000;

const createBody = z
  .object({
    student_id: z.string().min(1),
    type: z.enum(REQUEST_TYPES),
    details: z.string().trim().max(TEXT_MAX),
  })
  // An erasure request is clear by itself; the others need to say what is wrong.
  .refine((v) => v.type === 'erasure' || v.details !== '');

const answerBody = z.object({
  outcome: z.enum(['done', 'refused']),
  reply: z.string().trim().min(1).max(TEXT_MAX),
});

const erasureBody = z.object({ reply: z.string().trim().min(1).max(TEXT_MAX) });

const FAILURES = {
  NOT_SET: [422, 'Choose a child first'],
  NOT_FOUND: [404, 'Not found'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
  NOT_PRIMARY_GUARDIAN: [403, 'Only the primary guardian can ask for this'],
  VALIDATION_ERROR: [422, 'Invalid request'],
  ALREADY_OPEN: [409, 'This request is already open'],
  TOO_MANY_OPEN: [409, 'Too many open requests'],
  NOT_OPEN: [409, 'This request is already closed'],
  NOT_ERASURE: [422, 'This is not an erasure request'],
  NOT_SCHEDULED: [409, 'No erasure is planned, or it has already started'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

async function parseBody<T>(c: Ctx, schema: z.ZodType<T>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/** Audited without the text: what a parent wrote may be sensitive. */
async function audit(c: Ctx, action: string, request: { id: string; type: string; student_id: string; status: string }) {
  const { id, type, student_id, status } = request;
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `${FEATURE}.${action}`,
    meta: { request_id: id, type, student_id, status },
  });
  logFeatureSuccess(c, FEATURE, action, { type, status });
}

async function getMyData(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'my_data', 'NOT_SET');
  const view = await myDataView(c.env.KV, c.get('userId'), studentId);
  return view.ok ? c.json(view.data) : fail(c, 'my_data', view.code);
}

async function getOwnRequests(c: Ctx) {
  return c.json(await parentRequestsView(c.env.KV, c.get('userId')));
}

async function postRequest(c: Ctx) {
  const body = await parseBody(c, createBody);
  if (!body) return fail(c, 'create', 'VALIDATION_ERROR');
  const result = await createDataRequest(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'create', result.code);
  await audit(c, 'create', result.request);
  return c.json({ id: result.request.id, due_at: result.request.due_at }, 201);
}

async function cancelRequest(c: Ctx) {
  const result = await cancelDataRequest(c.env.KV, c.get('userId'), c.req.param('requestId') ?? '');
  if (!result.ok) return fail(c, 'cancel', result.code);
  await audit(c, 'cancel', result.request);
  return c.json({ status: result.request.status });
}

async function getAdminRequests(c: Ctx) {
  const data = await adminRequestsView(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_list');
  return c.json({ data });
}

async function answerRequest(c: Ctx) {
  const body = await parseBody(c, answerBody);
  if (!body) return fail(c, 'answer', 'VALIDATION_ERROR');
  const id = c.req.param('requestId') ?? '';
  const result = await answerDataRequest(c.env.KV, c.get('userId'), id, body.outcome, body.reply);
  if (!result.ok) return fail(c, 'answer', result.code);
  await audit(c, 'answer', result.request);
  await afterResponse(c, notifyDataRequest(c.env, result.request));
  const { status, reply, closed_at } = result.request;
  return c.json({ status, reply, closed_at });
}

// --- F31 erasure ---

async function getErasurePreview(c: Ctx) {
  const result = await erasurePreview(c.env.KV, c.req.param('requestId') ?? '');
  return result.ok ? c.json(result.preview) : fail(c, 'erasure_preview', result.code);
}

async function postErasure(c: Ctx) {
  const body = await parseBody(c, erasureBody);
  if (!body) return fail(c, 'schedule_erasure', 'VALIDATION_ERROR');
  const result = await scheduleErasure(c.env.KV, c.get('userId'), c.req.param('requestId') ?? '', body.reply);
  if (!result.ok) return fail(c, 'schedule_erasure', result.code);
  await audit(c, 'schedule_erasure', result.request);
  await afterResponse(c, notifyDataRequest(c.env, result.request));
  return c.json({ erase_on: result.request.erasure!.erase_on }, 201);
}

async function deleteErasure(c: Ctx) {
  const result = await stopErasure(c.env.KV, c.req.param('requestId') ?? '');
  if (!result.ok) return fail(c, 'stop_erasure', result.code);
  await audit(c, 'stop_erasure', result.request);
  await afterResponse(c, notifyDataRequest(c.env, result.request));
  return c.json({ status: result.request.status });
}

export function registerDataRequestRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  const limit = rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:data_request' });

  app.get('/v1/linked-contact/my-data', ...parent, getMyData);
  app.get('/v1/linked-contact/data-requests', ...parent, getOwnRequests);
  app.post('/v1/linked-contact/data-requests', ...parent, limit, postRequest);
  app.post('/v1/linked-contact/data-requests/:requestId/cancel', ...parent, limit, cancelRequest);

  app.get('/v1/admin/privacy/requests', ...admin, getAdminRequests);
  app.post('/v1/admin/privacy/requests/:requestId/answer', ...admin, answerRequest);
  app.get('/v1/admin/privacy/requests/:requestId/erasure', ...admin, getErasurePreview);
  app.post('/v1/admin/privacy/requests/:requestId/erasure', ...admin, postErasure);
  app.delete('/v1/admin/privacy/requests/:requestId/erasure', ...admin, deleteErasure);
}
