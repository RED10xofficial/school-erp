import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { MAX_FILES } from '../files/file-store';
import { afterResponse, notifyHomeworkComment, notifyHomeworkMissed, notifyMaterial } from '../push/notify';
import { commentOnWork, handInHomework, takeBackHomework } from './hand-in';
import {
  childHomework,
  homeworkCheck,
  isClassTeacher,
  markHomework,
  missedOverview,
  noteHomework,
  removeHomework,
  saveCheck,
  saveHomework,
  teacherClasses,
  teacherHomework,
} from './homework-store';
import { addMaterial, childMaterials, removeMaterial, teacherMaterials } from './material-store';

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
  /** F59 */
  hand_in: z.boolean().optional(),
});

const markBody = z.object({ status: z.enum(['seen', 'done']) });

/** F52 */
const checkBody = z.object({ missed: z.array(z.string()).max(200) });
const noteBody = z.object({ text: z.string().trim().max(300) });

/** F59 */
const files = z.array(z.string()).min(1).max(MAX_FILES);
const workBody = z.object({ files });
const commentBody = z.object({ sent_at: z.string().min(1), text: z.string().trim().max(500) });
const materialBody = z.object({
  title: z.string().trim().min(1).max(120),
  note: z.string().trim().max(500).default(''),
  file_ids: files,
});

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DUE_DATE: [422, 'Choose a due date from today, within six months'],
  BAD_FILES: [422, 'A file is missing or was already used'],
  NOT_ASSIGNED: [403, 'You do not teach this class and subject'],
  NOT_DUE: [422, 'This homework is not due yet'],
  BAD_CHILD: [422, 'A child is not in this class'],
  NO_CLASS: [403, 'You are not a class teacher'],
  CLOSED: [409, 'Work can no longer be handed in for this homework'],
  CHANGED: [409, 'The work has changed in the meantime'],
  TOO_MANY: [409, 'There is too much study material already'],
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
  const [data, class_teacher] = await Promise.all([
    teacherClasses(c.env.KV, c.get('userId')),
    isClassTeacher(c.env.KV, c.get('userId')),
  ]);
  return c.json({ data, class_teacher });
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

async function getCheck(c: Ctx) {
  const result = await homeworkCheck(c.env.KV, c.get('userId'), param(c, 'assignmentId'), param(c, 'homeworkId'));
  return result.ok ? c.json(result.data) : fail(c, 'check_read', result.code);
}

async function putCheck(c: Ctx) {
  const body = await parseBody(c, checkBody);
  if (!body) return fail(c, 'check', 'VALIDATION_ERROR');
  const id = param(c, 'homeworkId');
  const result = await saveCheck(c.env.KV, c.get('userId'), param(c, 'assignmentId'), id, body.missed);
  if (!result.ok) return fail(c, 'check', result.code);
  await audit(c, 'check', id);
  await afterResponse(c, notifyHomeworkMissed(c.env, result.told));
  return c.json({ told: result.told.length });
}

async function getOverview(c: Ctx) {
  const result = await missedOverview(c.env.KV, c.get('userId'));
  return result.ok ? c.json(result.data) : fail(c, 'overview', result.code);
}

async function putNote(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'note', 'NOT_SET');
  const body = await parseBody(c, noteBody);
  if (!body) return fail(c, 'note', 'VALIDATION_ERROR');
  const result = await noteHomework(c.env.KV, c.get('userId'), studentId, param(c, 'homeworkId'), body.text);
  if (!result.ok) return fail(c, 'note', result.code);
  logFeatureSuccess(c, FEATURE, 'note');
  return c.json({ note: body.text || null });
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

// --- Handing in, and study material (F59) ---

/** The child's id goes into the log of the school, never what was written. */
async function auditWork(c: Ctx, action: string, homeworkId: string, studentId: string) {
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `${FEATURE}.${action}`,
    meta: { homework_id: homeworkId, student_id: studentId },
  });
  logFeatureSuccess(c, FEATURE, action);
}

async function putWork(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'hand_in', 'NOT_SET');
  const body = await parseBody(c, workBody);
  if (!body) return fail(c, 'hand_in', 'VALIDATION_ERROR');
  const id = param(c, 'homeworkId');
  const result = await handInHomework(c.env.KV, c.get('userId'), studentId, id, body.files);
  if (!result.ok) return fail(c, 'hand_in', result.code);
  await auditWork(c, 'handed_in', id, studentId);
  return c.json({ ok: true });
}

async function deleteOwnWork(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'take_back', 'NOT_SET');
  const id = param(c, 'homeworkId');
  const result = await takeBackHomework(c.env.KV, c.get('userId'), studentId, id);
  if (!result.ok) return fail(c, 'take_back', result.code);
  await auditWork(c, 'taken_back', id, studentId);
  return c.json({ ok: true });
}

async function putComment(c: Ctx) {
  const body = await parseBody(c, commentBody);
  if (!body) return fail(c, 'comment', 'VALIDATION_ERROR');
  const place = { assignmentId: param(c, 'assignmentId'), homeworkId: param(c, 'homeworkId'), studentId: param(c, 'studentId') };
  const result = await commentOnWork(c.env.KV, c.get('userId'), place, body.sent_at, body.text);
  if (!result.ok) return fail(c, 'comment', result.code);
  await auditWork(c, 'comment', place.homeworkId, place.studentId);
  if (result.tell) await afterResponse(c, notifyHomeworkComment(c.env, place.studentId));
  return c.json({ comment: body.text || null });
}

async function getMaterials(c: Ctx) {
  const result = await teacherMaterials(c.env.KV, c.get('userId'), param(c, 'assignmentId'));
  return result.ok ? c.json({ data: result.data }) : fail(c, 'materials', result.code);
}

async function auditMaterial(c: Ctx, action: string, id: string) {
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `${FEATURE}.${action}`,
    meta: { material_id: id, assignment_id: param(c, 'assignmentId') },
  });
  logFeatureSuccess(c, FEATURE, action);
}

async function postMaterial(c: Ctx) {
  const body = await parseBody(c, materialBody);
  if (!body) return fail(c, 'material_add', 'VALIDATION_ERROR');
  const result = await addMaterial(c.env.KV, c.get('userId'), param(c, 'assignmentId'), body);
  if (!result.ok) return fail(c, 'material_add', result.code);
  await auditMaterial(c, 'material_added', result.id);
  await afterResponse(c, notifyMaterial(c.env, result));
  return c.json({ id: result.id }, 201);
}

async function deleteMaterial(c: Ctx) {
  const id = param(c, 'materialId');
  const result = await removeMaterial(c.env.KV, c.get('userId'), param(c, 'assignmentId'), id);
  if (!result.ok) return fail(c, 'material_remove', result.code);
  await auditMaterial(c, 'material_removed', id);
  return c.json({ ok: true });
}

async function getChildMaterials(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_materials', 'NOT_SET');
  const result = await childMaterials(c.env.KV, c.get('userId'), studentId);
  return result.ok ? c.json({ data: result.data }) : fail(c, 'child_materials', result.code);
}

export function registerHomeworkRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/homework', ...teacher, getClasses);
  app.get('/v1/teacher/homework/:assignmentId', ...teacher, getClassHomework);
  app.get('/v1/teacher/homework-overview', ...teacher, getOverview);
  app.get('/v1/teacher/homework/:assignmentId/:homeworkId/check', ...teacher, getCheck);
  app.put('/v1/teacher/homework/:assignmentId/:homeworkId/check', ...teacher, putCheck);
  app.post('/v1/teacher/homework/:assignmentId', ...teacher, postHomework);
  app.put('/v1/teacher/homework/:assignmentId/:homeworkId', ...teacher, putHomework);
  app.delete('/v1/teacher/homework/:assignmentId/:homeworkId', ...teacher, deleteHomework);

  app.put('/v1/teacher/homework/:assignmentId/:homeworkId/children/:studentId/comment', ...teacher, putComment);
  app.get('/v1/teacher/materials/:assignmentId', ...teacher, getMaterials);
  app.post('/v1/teacher/materials/:assignmentId', ...teacher, postMaterial);
  app.delete('/v1/teacher/materials/:assignmentId/:materialId', ...teacher, deleteMaterial);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/homework', ...parent, getChildHomework);
  app.put('/v1/linked-contact/homework/:homeworkId', ...parent, putMark);
  app.put('/v1/linked-contact/homework/:homeworkId/note', ...parent, putNote);
  const limit = rateLimit({ windowSecs: 60, maxRequests: 20, keyPrefix: 'rl:homework-work' });
  app.put('/v1/linked-contact/homework/:homeworkId/work', ...parent, limit, putWork);
  app.delete('/v1/linked-contact/homework/:homeworkId/work', ...parent, limit, deleteOwnWork);
  app.get('/v1/linked-contact/materials', ...parent, getChildMaterials);
}
