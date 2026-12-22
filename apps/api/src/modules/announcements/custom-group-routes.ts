import type { Context, Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  createCustomGroup,
  deleteCustomGroup,
  GROUP_MEMBERS_MAX,
  GROUP_NAME_MAX,
  listCustomGroups,
  previewCustomGroup,
  updateCustomGroup,
  type CustomGroupRecord,
} from './custom-group-store';

const FEATURE = 'announcement_groups';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

function fail(c: Ctx, action: string, code: 'INVALID_JSON' | 'NOT_FOUND' | 'NAME_TAKEN' | 'UNPROCESSABLE') {
  logFeatureError(c, FEATURE, action, code);
  switch (code) {
    case 'INVALID_JSON':
      return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } }, 400);
    case 'NOT_FOUND':
      return c.json({ error: { code, message: 'Group not found' } }, 404);
    case 'NAME_TAKEN':
      return c.json({ error: { code, message: 'A group with this name already exists' } }, 409);
    default:
      return c.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: `A group needs a name (up to ${GROUP_NAME_MAX} characters) and 1 to ${GROUP_MEMBERS_MAX} students`,
          },
        },
        422,
      );
  }
}

async function readBody(c: Ctx): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await c.req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Group names can be sensitive (e.g. remedial lists), so logs and audit carry the id and size only. */
async function recordChange(c: Ctx, action: string, id: string, group?: CustomGroupRecord) {
  const meta = { group_id: id, ...(group ? { student_count: String(group.student_ids.length) } : {}) };
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `announcement_group.${action}`,
    meta,
  });
  logFeatureSuccess(c, FEATURE, action, meta);
}

async function getGroups(c: Ctx) {
  const items = await listCustomGroups(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'list', { count: items.length });
  return c.json({ items });
}

async function postGroup(c: Ctx) {
  const body = await readBody(c);
  if (!body) return fail(c, 'create', 'INVALID_JSON');
  const result = await createCustomGroup(c.env.KV, body);
  if (!result.ok) return fail(c, 'create', result.code);
  await recordChange(c, 'create', result.group.id, result.group);
  return c.json(result.group, 201);
}

async function patchGroup(c: Ctx) {
  const body = await readBody(c);
  if (!body) return fail(c, 'update', 'INVALID_JSON');
  const result = await updateCustomGroup(c.env.KV, c.req.param('groupId') ?? '', body);
  if (!result.ok) return fail(c, 'update', result.code);
  await recordChange(c, 'update', result.group.id, result.group);
  return c.json(result.group);
}

async function deleteGroup(c: Ctx) {
  const id = c.req.param('groupId') ?? '';
  if (!(await deleteCustomGroup(c.env.KV, id))) return fail(c, 'delete', 'NOT_FOUND');
  await recordChange(c, 'delete', id);
  return c.body(null, 204);
}

async function getGroupPreview(c: Ctx) {
  const preview = await previewCustomGroup(c.env.KV, c.req.param('groupId') ?? '');
  if (!preview) return fail(c, 'preview', 'NOT_FOUND');
  logFeatureSuccess(c, FEATURE, 'preview', { student_count: preview.student_count });
  return c.json(preview);
}

export function registerCustomGroupRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/announcement-groups', ...admin, getGroups);
  app.post('/v1/admin/announcement-groups', ...admin, postGroup);
  app.patch('/v1/admin/announcement-groups/:groupId', ...admin, patchGroup);
  app.delete('/v1/admin/announcement-groups/:groupId', ...admin, deleteGroup);
  app.get('/v1/admin/announcement-groups/:groupId/preview', ...admin, getGroupPreview);
}
