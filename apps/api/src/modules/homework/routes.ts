import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { MAX_FILES } from '../files/file-store';
import {
  childHomework,
  markHomework,
  removeHomework,
  saveHomework,
  teacherClasses,
  teacherHomework,
} from './homework-store';

const FEATURE = 'homework';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

/** A real calendar day: 2026-02-30 is refused. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });

const homeworkBody = z.object({
  title: z.string().trim().min(1).max(120),
  details: z.string().trim().max(2000).default(''),
  due_on: day,
  /** F47 — every file it should have from now on. */
  file_ids: z.array(z.string()).max(MAX_FILES).optional(),
});

const markBody = z.object({ status: z.enum(['seen', 'done']) });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DUE_DATE: [422, 'Choose a due date from today, within six months'],
  BAD_FILES: [422, 'A file is missing or was already used'],
  NOT_ASSIGNED: [403, 'You do not teach this class and subject'],
  NOT_FOUND: [404, 'Not found'],
  NOT_SET: [422, 'Choose a child first'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';

async function parseBody<T>(c: Ctx, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

async function audit(c: Ctx, action: string, homeworkId: string) {
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `${FEATURE}.${action}`,
    meta: { homework_id: homeworkId, assignment_id: param(c, 'assignmentId') },
  });
  logFeatureSuccess(c, FEATURE, action);
}

async function getClasses(c: Ctx) {
  return c.json({ data: await teacherClasses(c.env.KV, c.get('userId')) });
}

async function getClassHomework(c: Ctx) {
  const result = await teacherHomework(c.env.KV, c.get('userId'), param(c, 'assignmentId'));
  if (!result.ok) return fail(c, 'list', result.code);
  return c.json({ students: result.students, data: result.data });
}

async function postHomework(c: Ctx) {
  const body = await parseBody(c, homeworkBody);
  if (!body) return fail(c, 'create', 'VALIDATION_ERROR');
  const result = await saveHomework(c.env.KV, c.get('userId'), param(c, 'assignmentId'), body);
  if (!result.ok) return fail(c, 'create', result.code);
  await audit(c, 'create', result.id);
  return c.json({ id: result.id }, 201);
}

async function putHomework(c: Ctx) {
  const body = await parseBody(c, homeworkBody);
  if (!body) return fail(c, 'update', 'VALIDATION_ERROR');
  const id = param(c, 'homeworkId');
  const result = await saveHomework(c.env.KV, c.get('userId'), param(c, 'assignmentId'), body, id);
  if (!result.ok) return fail(c, 'update', result.code);
  await audit(c, 'update', id);
  return c.json({ id });
}

async function deleteHomework(c: Ctx) {
  const id = param(c, 'homeworkId');
  const result = await removeHomework(c.env.KV, c.get('userId'), param(c, 'assignmentId'), id);
  if (!result.ok) return fail(c, 'delete', result.code);
  await audit(c, 'delete', id);
  return c.json({ ok: true });
}

async function getChildHomework(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_list', 'NOT_SET');
  const result = await childHomework(c.env.KV, c.get('userId'), studentId);
  return result.ok ? c.json({ data: result.data }) : fail(c, 'child_list', result.code);
}

async function putMark(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'mark', 'NOT_SET');
  const body = await parseBody(c, markBody);
  if (!body) return fail(c, 'mark', 'VALIDATION_ERROR');
  const result = await markHomework(c.env.KV, c.get('userId'), studentId, param(c, 'homeworkId'), body.status);
  if (!result.ok) return fail(c, 'mark', result.code);
  logFeatureSuccess(c, FEATURE, 'mark', { status: body.status });
  return c.json(body);
}

export function registerHomeworkRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/homework', ...teacher, getClasses);
  app.get('/v1/teacher/homework/:assignmentId', ...teacher, getClassHomework);
  app.post('/v1/teacher/homework/:assignmentId', ...teacher, postHomework);
  app.put('/v1/teacher/homework/:assignmentId/:homeworkId', ...teacher, putHomework);
  app.delete('/v1/teacher/homework/:assignmentId/:homeworkId', ...teacher, deleteHomework);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/homework', ...parent, getChildHomework);
  app.put('/v1/linked-contact/homework/:homeworkId', ...parent, putMark);
}
