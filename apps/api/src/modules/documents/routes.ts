/** F57 — documents for each child, and the school handbook. */
import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { activeChildOf } from '../announcements/active-child';
import { appendAuditEvent } from '../auth/audit-store';
import { MAX_FILES } from '../files/file-store';
import { afterResponse, notifyDocument } from '../push/notify';
import {
  acceptDocument,
  askForDocument,
  childDocuments,
  closeRequest,
  deleteDocumentFiles,
  DOCUMENT_TYPES,
  KEEP_MONTHS,
  missingChildren,
  officeChildDocuments,
  officeRequest,
  officeRequests,
  receiveAtOffice,
  returnDocument,
  sendDocument,
  takeBackDocument,
} from './document-store';
import { addToHandbook, listHandbook, removeFromHandbook } from './handbook-store';

const FEATURE = 'documents';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v));
const id = z.string().min(1).max(100);
const fileIds = z.array(id).max(MAX_FILES);

const askBody = z
  .object({
    audience: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('all') }),
      z.object({ kind: z.literal('class'), class_id: id }),
      z.object({ kind: z.literal('division'), division_id: id }),
      z.object({ kind: z.literal('student'), student_id: id }),
    ]),
    type: z.enum(DOCUMENT_TYPES),
    title: z.string().trim().max(80).default(''),
    note: z.string().trim().max(500).default(''),
    due_on: day.nullable().default(null),
    keep_months: z.number().nullable().refine((v) => (KEEP_MONTHS as readonly (number | null)[]).includes(v)),
  })
  .refine((v) => v.type !== 'other' || v.title.length > 0);
const seenBody = z.object({ sent_at: z.string().min(1) });
const returnBody = seenBody.extend({ reason: z.string().trim().min(1).max(300) });
const filesBody = z.object({ files: fileIds });
const handbookBody = z.object({ title: z.string().trim().min(1).max(120), file: id });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  NO_CHILDREN: [422, 'There are no children to ask'],
  NO_AADHAAR: [422, 'Aadhaar documents cannot be collected here'],
  BAD_DATE: [422, 'The last day is in the past'],
  BAD_FILES: [422, 'Add one to five files'],
  TOO_MANY: [409, 'There are too many papers already'],
  CLOSED: [409, 'This cannot be changed any more'],
  CHANGED: [409, 'This has changed in the meantime'],
  NOT_LINKED: [403, 'Not linked to this student'],
  FROZEN: [403, 'Access is paused'],
  NOT_FOUND: [404, 'Not found'],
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

/** Audited without a reason or title: they may say something about the child. */
async function done(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `document.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}

const requestId = (c: Ctx) => c.req.param('id') ?? '';
const childOf = (c: Ctx) => ({ requestId: requestId(c), studentId: c.req.param('studentId') ?? '' });
const metaOf = (child: { requestId: string; studentId: string }) => ({ request_id: child.requestId, student_id: child.studentId });

// --- Parent ---

const activeChild = (c: Ctx) => activeChildOf(c.env.KV, c.get('userId'), c.get('session').activeStudentId);

async function getOwn(c: Ctx) {
  const studentId = await activeChild(c);
  if (!studentId) return fail(c, 'list', 'NOT_FOUND');
  const [documents, handbook] = await Promise.all([
    childDocuments(c.env.KV, c.get('userId'), studentId),
    listHandbook(c.env.KV),
  ]);
  if (!documents.ok) return fail(c, 'list', documents.code);
  return c.json({ data: documents.data, handbook });
}

async function putOwn(c: Ctx) {
  const [studentId, body] = await Promise.all([activeChild(c), parseBody(c, filesBody)]);
  if (!studentId) return fail(c, 'send', 'NOT_FOUND');
  if (!body) return fail(c, 'send', 'VALIDATION_ERROR');
  const result = await sendDocument(c.env.KV, c.get('userId'), studentId, requestId(c), body.files);
  if (!result.ok) return fail(c, 'send', result.code);
  await done(c, 'sent', metaOf({ requestId: requestId(c), studentId }));
  return c.json({ ok: true });
}

async function deleteOwn(c: Ctx) {
  const studentId = await activeChild(c);
  if (!studentId) return fail(c, 'take_back', 'NOT_FOUND');
  const result = await takeBackDocument(c.env.KV, c.get('userId'), studentId, requestId(c));
  if (!result.ok) return fail(c, 'take_back', result.code);
  await done(c, 'taken_back', metaOf({ requestId: requestId(c), studentId }));
  return c.json({ ok: true });
}

// --- Office ---

const getAll = async (c: Ctx) =>
  c.json(await officeRequests(c.env.KV, { open: c.req.query('state') !== 'closed', before: c.req.query('before') }));

async function getOne(c: Ctx) {
  const result = await officeRequest(c.env.KV, requestId(c));
  return result ? c.json(result) : fail(c, 'request', 'NOT_FOUND');
}

async function getChild(c: Ctx) {
  const data = await officeChildDocuments(c.env.KV, c.req.param('studentId') ?? '');
  return data ? c.json({ data }) : fail(c, 'child', 'NOT_FOUND');
}

async function postRequest(c: Ctx) {
  const body = await parseBody(c, askBody);
  if (!body) return fail(c, 'ask', 'VALIDATION_ERROR');
  const result = await askForDocument(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'ask', result.code);
  const { request } = result;
  await done(c, 'asked', { request_id: request.id, type: request.type, children: String(request.student_ids.length) });
  await afterResponse(c, notifyDocument(c.env, 'document_asked', request.student_ids));
  return c.json({ id: request.id, children: request.student_ids.length }, 201);
}

async function postReminder(c: Ctx) {
  const children = await missingChildren(c.env.KV, requestId(c));
  if (!children) return fail(c, 'remind', 'CLOSED');
  await done(c, 'reminded', { request_id: requestId(c), children: String(children.length) });
  await afterResponse(c, notifyDocument(c.env, 'document_asked', children));
  return c.json({ children: children.length });
}

async function postClose(c: Ctx) {
  const result = await closeRequest(c.env.KV, requestId(c));
  if (!result.ok) return fail(c, 'close', result.code);
  await done(c, 'closed', { request_id: requestId(c) });
  return c.json({ ok: true });
}

async function postAccept(c: Ctx) {
  const body = await parseBody(c, seenBody);
  if (!body) return fail(c, 'accept', 'VALIDATION_ERROR');
  const result = await acceptDocument(c.env.KV, childOf(c), body.sent_at);
  if (!result.ok) return fail(c, 'accept', result.code);
  await done(c, 'accepted', metaOf(childOf(c)));
  return c.json({ ok: true });
}

async function postReturn(c: Ctx) {
  const body = await parseBody(c, returnBody);
  if (!body) return fail(c, 'return', 'VALIDATION_ERROR');
  const child = childOf(c);
  const result = await returnDocument(c.env.KV, child, body.sent_at, body.reason);
  if (!result.ok) return fail(c, 'return', result.code);
  await done(c, 'returned', metaOf(child));
  await afterResponse(c, notifyDocument(c.env, 'document_returned', [child.studentId]));
  return c.json({ ok: true });
}

async function postDeleteFiles(c: Ctx) {
  const body = await parseBody(c, seenBody);
  if (!body) return fail(c, 'delete_files', 'VALIDATION_ERROR');
  const result = await deleteDocumentFiles(c.env.KV, childOf(c), body.sent_at);
  if (!result.ok) return fail(c, 'delete_files', result.code);
  await done(c, 'files_deleted', metaOf(childOf(c)));
  return c.json({ ok: true });
}

async function postReceived(c: Ctx) {
  const body = await parseBody(c, filesBody);
  if (!body) return fail(c, 'receive', 'VALIDATION_ERROR');
  const result = await receiveAtOffice(c.env.KV, c.get('userId'), childOf(c), body.files);
  if (!result.ok) return fail(c, 'receive', result.code);
  await done(c, 'received', { ...metaOf(childOf(c)), files: String(body.files.length) });
  return c.json({ ok: true });
}

const getHandbook = async (c: Ctx) => c.json({ data: await listHandbook(c.env.KV) });

async function postHandbook(c: Ctx) {
  const body = await parseBody(c, handbookBody);
  if (!body) return fail(c, 'handbook_add', 'VALIDATION_ERROR');
  const result = await addToHandbook(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'handbook_add', result.code);
  await done(c, 'handbook_added', { item_id: result.item.id });
  return c.json(result.item, 201);
}

async function deleteHandbook(c: Ctx) {
  if (!(await removeFromHandbook(c.env.KV, requestId(c)))) return fail(c, 'handbook_remove', 'NOT_FOUND');
  await done(c, 'handbook_removed', { item_id: requestId(c) });
  return c.json({ ok: true });
}

export function registerDocumentRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  const limit = rateLimit({ windowSecs: 60, maxRequests: 20, keyPrefix: 'rl:documents' });

  app.get('/v1/linked-contact/documents', ...parent, getOwn);
  app.put('/v1/linked-contact/documents/:id', ...parent, limit, putOwn);
  app.delete('/v1/linked-contact/documents/:id', ...parent, limit, deleteOwn);

  const requests = '/v1/admin/document-requests';
  app.get(requests, ...admin, getAll);
  app.post(requests, ...admin, postRequest);
  app.get(`${requests}/:id`, ...admin, getOne);
  app.post(`${requests}/:id/remind`, ...admin, limit, postReminder);
  app.post(`${requests}/:id/close`, ...admin, postClose);
  app.post(`${requests}/:id/children/:studentId/accept`, ...admin, postAccept);
  app.post(`${requests}/:id/children/:studentId/return`, ...admin, postReturn);
  app.post(`${requests}/:id/children/:studentId/delete-files`, ...admin, postDeleteFiles);
  app.post(`${requests}/:id/children/:studentId/received`, ...admin, postReceived);
  app.get('/v1/admin/students/:studentId/documents', ...admin, getChild);

  app.get('/v1/admin/handbook', ...admin, getHandbook);
  app.post('/v1/admin/handbook', ...admin, postHandbook);
  app.delete('/v1/admin/handbook/:id', ...admin, deleteHandbook);
}
