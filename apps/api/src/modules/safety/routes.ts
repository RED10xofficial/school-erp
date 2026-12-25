import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyCase } from '../push/notify';
import {
  actOnCase,
  cancelCase,
  CONCERN_TOPICS,
  escalateCase,
  keepReportedFiles,
  officeCase,
  officeCases,
  ownCases,
  REPORT_TOPICS,
  reportMessage,
  sendConcern,
  type SchoolCase,
} from './case-store';
import { accessList, chatsOfStudent, openChat, readOpenedChat, tellFamily, type ChatAccess } from './chat-access-store';

const FEATURE = 'safety';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const TEXT_MAX = 1000;
const text = z.string().trim().min(1).max(TEXT_MAX);

const reportBody = z.object({ reason: z.enum(REPORT_TOPICS), note: z.string().trim().max(TEXT_MAX) });
const concernBody = z.object({
  student_id: z.string().min(1),
  topic: z.enum(CONCERN_TOPICS),
  details: text,
  serious: z.boolean(),
});
const actionBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('handle') }),
  z.object({ action: z.literal('to_principal') }),
  z.object({ action: z.literal('answer'), reply: text }),
]);
const openBody = z.object({
  thread_id: z.string().min(1),
  /** Long enough to say something: the family reads it. */
  reason: z.string().trim().min(10).max(500),
  hidden: z.boolean(),
});

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  NOT_FOUND: [404, 'Not found'],
  FORBIDDEN: [403, 'Not allowed for this chat'],
  NOT_LINKED: [403, 'Not linked to this student'],
  OWN_MESSAGE: [422, 'You cannot report your own message'],
  ALREADY_REPORTED: [409, 'You have already reported this message'],
  TOO_MANY_OPEN: [409, 'Too many open cases'],
  NOT_OPEN: [409, 'This case can no longer be changed'],
  NOT_ESCALATABLE: [409, 'This case cannot be passed to the principal'],
  NO_PRINCIPAL: [409, 'Choose a principal first'],
  NOT_PRINCIPAL: [403, 'Only the principal can do this'],
  ENDED: [410, 'The hour for reading this chat is over'],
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

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';

/** Never the text or the reason: both may be sensitive. */
async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `${FEATURE}.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action);
}
const auditCase = (c: Ctx, action: string, row: Pick<SchoolCase, 'id' | 'kind' | 'status'>) =>
  audit(c, action, { case_id: row.id, kind: row.kind, status: row.status });
const auditAccess = (c: Ctx, action: string, row: ChatAccess) =>
  audit(c, action, { access_id: row.id, thread_id: row.thread_id });

// --- App ---

async function postReport(c: Ctx) {
  const body = await parseBody(c, reportBody);
  if (!body) return fail(c, 'report', 'VALIDATION_ERROR');
  const result = await reportMessage(
    c.env.KV,
    { userId: c.get('userId'), activeMode: c.get('activeMode') },
    { ...body, thread_id: param(c, 'threadId'), message_id: param(c, 'messageId') },
  );
  if (!result.ok) return fail(c, 'report', result.code);
  await keepReportedFiles(c.env, result.row);
  await auditCase(c, 'report', result.row);
  return c.json({ id: result.row.id, due_at: result.row.due_at }, 201);
}

async function postConcern(c: Ctx) {
  const body = await parseBody(c, concernBody);
  if (!body) return fail(c, 'concern', 'VALIDATION_ERROR');
  const result = await sendConcern(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'concern', result.code);
  await auditCase(c, 'concern', result.row);
  return c.json({ id: result.row.id, due_at: result.row.due_at }, 201);
}

async function getOwnCases(c: Ctx) {
  const mode = c.get('activeMode') === 'Teacher' ? 'Teacher' : 'LinkedContact';
  return c.json(await ownCases(c.env.KV, c.get('userId'), mode));
}

async function postCancel(c: Ctx) {
  const result = await cancelCase(c.env.KV, c.get('userId'), param(c, 'caseId'));
  if (!result.ok) return fail(c, 'cancel', result.code);
  await auditCase(c, 'cancel', result.row);
  return c.json({ status: result.row.status });
}

async function postEscalate(c: Ctx) {
  const result = await escalateCase(c.env.KV, c.get('userId'), param(c, 'caseId'));
  if (!result.ok) return fail(c, 'escalate', result.code);
  await auditCase(c, 'escalate', result.row);
  return c.json({ status: result.row.status, due_at: result.row.due_at });
}

// --- Office ---

async function getCases(c: Ctx) {
  return c.json(await officeCases(c.env.KV, c.get('userId')));
}

/** Reading what a family wrote is recorded, like a change. */
async function getOneCase(c: Ctx) {
  const view = await officeCase(c.env.KV, c.get('userId'), param(c, 'caseId'));
  if (!view) return fail(c, 'view_case', 'NOT_FOUND');
  await auditCase(c, 'view_case', view);
  return c.json(view);
}

async function postAction(c: Ctx) {
  const body = await parseBody(c, actionBody);
  if (!body) return fail(c, 'act', 'VALIDATION_ERROR');
  const result = await actOnCase(c.env.KV, c.get('userId'), param(c, 'caseId'), body);
  if (!result.ok) return fail(c, body.action, result.code);
  await auditCase(c, body.action, result.row);
  if (body.action === 'answer') await afterResponse(c, notifyCase(c.env, result.row));
  return c.json({ status: result.row.status, principal_only: result.row.principal_only });
}

async function getAccessList(c: Ctx) {
  return c.json(await accessList(c.env.KV, c.get('userId')));
}

async function getStudentChats(c: Ctx) {
  const result = await chatsOfStudent(c.env.KV, c.get('userId'), param(c, 'studentId'));
  return result.ok ? c.json({ data: result.data }) : fail(c, 'student_chats', result.code);
}

async function postAccess(c: Ctx) {
  const body = await parseBody(c, openBody);
  if (!body) return fail(c, 'open_chat', 'VALIDATION_ERROR');
  const result = await openChat(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'open_chat', result.code);
  await auditAccess(c, 'open_chat', result.row);
  return c.json({ id: result.row.id, ends_at: result.row.ends_at }, 201);
}

async function getAccessMessages(c: Ctx) {
  const result = await readOpenedChat(c.env.KV, c.get('userId'), param(c, 'accessId'));
  if (!result.ok) return fail(c, 'read_chat', result.code);
  const { ends_at, more, data } = result;
  return c.json({ ends_at, more, data });
}

async function postTell(c: Ctx) {
  const result = await tellFamily(c.env.KV, c.get('userId'), param(c, 'accessId'));
  if (!result.ok) return fail(c, 'tell_family', result.code);
  await auditAccess(c, 'tell_family', result.row);
  return c.json({ hidden: result.row.hidden });
}

export function registerSafetyRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  const both = [
    sessionAuth,
    requireCapability('Teacher', 'LinkedContact'),
    requireMode('Teacher', 'LinkedContact'),
  ] as const;
  const limit = rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:safety' });

  app.post('/v1/chat/threads/:threadId/messages/:messageId/report', ...both, limit, postReport);
  app.get('/v1/my-cases', ...both, getOwnCases);
  app.post('/v1/my-cases/:caseId/cancel', ...both, limit, postCancel);
  app.post('/v1/linked-contact/concerns', ...parent, limit, postConcern);
  app.post('/v1/linked-contact/concerns/:caseId/escalate', ...parent, limit, postEscalate);

  app.get('/v1/admin/cases', ...admin, getCases);
  app.get('/v1/admin/cases/:caseId', ...admin, getOneCase);
  app.post('/v1/admin/cases/:caseId/action', ...admin, postAction);

  app.get('/v1/admin/chat-access', ...admin, getAccessList);
  app.post('/v1/admin/chat-access', ...admin, postAccess);
  app.get('/v1/admin/chat-access/students/:studentId', ...admin, getStudentChats);
  app.get('/v1/admin/chat-access/:accessId/messages', ...admin, getAccessMessages);
  app.post('/v1/admin/chat-access/:accessId/tell-family', ...admin, postTell);
}
