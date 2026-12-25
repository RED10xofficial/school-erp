import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  createDefinedExam,
  deleteDefinedExam,
  isExamClosed,
  listDefinedExams,
  updateDefinedExam,
} from './defined-exam-store';
import { getLinkedContactMarksExams } from './linked-contact-marks-exams';
import {
  findLinkedContactByUserId,
  hasLinkedStudentsForContact,
  selectableStudentIdsForContact,
} from '../roster/roster-store';

const FEATURE = 'marks';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function examIdParam(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  return c.req.param('examId') ?? '';
}

async function resolveActiveStudentId(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  let activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get('userId'));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 1) activeStudentId = selectable[0]!;
      else if (selectable.length === 0 && (await hasLinkedStudentsForContact(c.env.KV, lc.id))) {
        return { error: c.json(err('FORBIDDEN', 'Student access is frozen'), 403) };
      }
    }
  }
  if (!activeStudentId) {
    return { error: c.json(err('NOT_FOUND', 'Active child not set'), 404) };
  }
  return { activeStudentId };
}

export async function getAdminDefinedExamsRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const data = await listDefinedExams(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'defined_exam_list', { count: data.length });
  return c.json({ data });
}

export async function postAdminDefinedExamRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  let body: { name?: string; sort_order?: number };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'defined_exam_create', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  const result = await createDefinedExam(c.env.KV, {
    name: body.name ?? '',
    sort_order: body.sort_order,
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'defined_exam_create', result.code);
    if (result.code === 'DUPLICATE') {
      return c.json(err('DUPLICATE_NAME', 'An exam with this name already exists'), 409);
    }
    return c.json(err('VALIDATION_ERROR', 'Invalid exam name or order'), 422);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'defined_exam.create',
    meta: { exam_id: result.exam.id },
  });
  logFeatureSuccess(c, FEATURE, 'defined_exam_create', { exam_id: result.exam.id });
  return c.json(result.exam, 201);
}

export async function patchAdminDefinedExamRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  let body: { name?: string; sort_order?: number };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'defined_exam_update', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  const result = await updateDefinedExam(c.env.KV, examIdParam(c), body);
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'defined_exam_update', result.code);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Exam not found'), 404);
    if (result.code === 'DUPLICATE') {
      return c.json(err('DUPLICATE_NAME', 'An exam with this name already exists'), 409);
    }
    return c.json(err('VALIDATION_ERROR', 'Invalid fields'), 422);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'defined_exam.update',
    meta: { exam_id: result.exam.id },
  });
  logFeatureSuccess(c, FEATURE, 'defined_exam_update', { exam_id: result.exam.id });
  return c.json(result.exam);
}

export async function deleteAdminDefinedExamRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const examId = examIdParam(c);
  const result = await deleteDefinedExam(c.env.KV, examId);
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'defined_exam_delete', result.code);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Exam not found'), 404);
    return c.json(err('EXAM_IN_USE', 'Marks are already published for this exam'), 409);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'defined_exam.delete',
    meta: { exam_id: examId },
  });
  logFeatureSuccess(c, FEATURE, 'defined_exam_delete', { exam_id: examId });
  return c.body(null, 204);
}

export async function getLinkedContactMarksExamsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const start = Date.now();
  const resolved = await resolveActiveStudentId(c);
  if ('error' in resolved) return resolved.error;

  const detailExamId = c.req.query('detail_exam_id') ?? undefined;
  const rawIds = c.req.query('exam_ids') ?? '';
  const compareExamIds = rawIds
    ? rawIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const result = await getLinkedContactMarksExams(c.env.KV, c.get('userId'), resolved.activeStudentId, {
    detailExamId,
    compareExamIds,
  });
  if (!result.ok) {
    if (result.code === 'FROZEN') {
      logFeatureError(c, FEATURE, 'exams_parent', 'FROZEN');
      return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    }
    if (result.code === 'VALIDATION') {
      logFeatureError(c, FEATURE, 'exams_parent', 'VALIDATION');
      return c.json(err('VALIDATION_ERROR', 'Too many exam_ids'), 400);
    }
    if (result.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, 'exams_parent', 'NOT_FOUND');
      return c.json(err('NOT_FOUND', 'Not found'), 404);
    }
    logFeatureError(c, FEATURE, 'exams_parent', result.code);
    return c.json(err('FORBIDDEN', 'Not linked'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'exams_parent', { duration_ms: Date.now() - start });
  return c.json(result);
}

export async function getTeacherDefinedExamsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const exams = await listDefinedExams(c.env.KV);
  const closed = await Promise.all(exams.map((exam) => isExamClosed(c.env.KV, exam)));
  const data = exams.filter((_, i) => !closed[i]);
  logFeatureSuccess(c, FEATURE, 'defined_exam_list_teacher', { count: data.length });
  return c.json({ data });
}

export function registerDefinedExamRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/defined-exams', ...admin, getAdminDefinedExamsRoute);
  app.post('/v1/admin/defined-exams', ...admin, postAdminDefinedExamRoute);
  app.patch('/v1/admin/defined-exams/:examId', ...admin, patchAdminDefinedExamRoute);
  app.delete('/v1/admin/defined-exams/:examId', ...admin, deleteAdminDefinedExamRoute);
}
