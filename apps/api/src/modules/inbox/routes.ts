import type { Context, Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import {
  decodeInboxCursor,
  INBOX_PAGE_DEFAULT,
  INBOX_PAGE_MAX,
  INBOX_QUERY_MAX,
  pageInbox,
} from '../announcements/announce-store';
import { linkedContactStudentView } from '../roster/roster-store';
import { saveSeen } from './alert-log';
import { addReceipts, childInbox, filterItems, INBOX_KINDS } from './inbox-store';
import { childToday } from './today-store';

const FEATURE = 'inbox';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const query = z.object({
  kind: z.enum(['all', ...INBOX_KINDS]).default('all'),
  q: z.string().trim().max(INBOX_QUERY_MAX).default(''),
  limit: z.coerce.number().int().min(1).max(INBOX_PAGE_MAX).default(INBOX_PAGE_DEFAULT),
  cursor: z.string().optional(),
});
const seenBody = z.object({ until: z.string().datetime() }).strict();

const FAILURES = {
  NOT_SET: [404, 'NOT_FOUND', 'Active child not set'],
  NOT_FOUND: [404, 'NOT_FOUND', 'Student not found'],
  FROZEN: [403, 'FORBIDDEN', 'Student access is frozen'],
  NOT_LINKED: [403, 'FORBIDDEN', 'Not linked to this student'],
  VALIDATION_ERROR: [422, 'VALIDATION_ERROR', 'Invalid request'],
} as const;

function fail(c: Ctx, action: string, reason: keyof typeof FAILURES) {
  const [status, code, message] = FAILURES[reason];
  logFeatureError(c, FEATURE, action, reason);
  return c.json({ error: { code, message } }, status);
}

async function getInbox(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'list', 'NOT_SET');
  const input = query.safeParse(c.req.query());
  const offset = input.success ? decodeInboxCursor(input.data.cursor) : null;
  if (!input.success || offset === null) return fail(c, 'list', 'VALIDATION_ERROR');
  const { kind, q, limit } = input.data;

  const inbox = await childInbox(c.env.KV, c.get('userId'), studentId);
  if (!inbox.ok) return fail(c, 'list', inbox.code);
  const found = filterItems(inbox.items, kind, q);
  const page = pageInbox(found, offset, limit);
  // No search text in logs: it can hold a child's or family's details.
  logFeatureSuccess(c, FEATURE, 'list', { count: page.data.length, total: found.length, kind, searched: q.length > 0 });
  return c.json({
    as_of: inbox.as_of,
    data: await addReceipts(c.env.KV, c.get('userId'), page.data),
    total: found.length,
    next_cursor: page.next_cursor,
  });
}

/** `until` is the time of the list on the screen: what came after it stays new. */
async function putSeen(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'seen', 'NOT_SET');
  const body = seenBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return fail(c, 'seen', 'VALIDATION_ERROR');
  const access = await linkedContactStudentView(c.env.KV, c.get('userId'), studentId);
  if (!access.ok) return fail(c, 'seen', access.code);
  await saveSeen(c.env.KV, studentId, c.get('userId'), new Date(body.data.until).toISOString());
  logFeatureSuccess(c, FEATURE, 'seen');
  return c.json({ ok: true });
}

async function getToday(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'today', 'NOT_SET');
  const result = await childToday(c.env.KV, c.get('userId'), studentId);
  if (!result.ok) return fail(c, 'today', result.code);
  logFeatureSuccess(c, FEATURE, 'today');
  return c.json(result.data);
}

export function registerInboxRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/today', ...parent, getToday);
  app.get('/v1/linked-contact/inbox', ...parent, getInbox);
  app.put('/v1/linked-contact/inbox/seen', ...parent, putSeen);
}
