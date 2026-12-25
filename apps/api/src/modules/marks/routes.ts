import type { Context } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { readLimited } from '../../lib/read-limited';
import { logAuthFailure, logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import type { AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  findLinkedContactByUserId,
  hasLinkedStudentsForContact,
  selectableStudentIdsForContact,
} from '../roster/roster-store';
import { markDefinedExamPublished } from './defined-exam-store';
import { checkMarksSheet, marksSheet, MAX_SHEET_BYTES, MAX_SHEET_ROWS } from './marks-sheet';
import {
  getLinkedContactMarkDetail,
  getTeacherMarksClassOverview,
  listLinkedContactMarks,
  listTeacherMarksAssignments,
  listTeacherMarksEntries,
  publishMarksAssignment,
  saveMarksEntries,
  upsertMarksEntry,
  type MarksScope,
} from './marks-store';

const FEATURE = 'marks';

function err(code: string, message: string) {
  return { error: { code, message } };
}

async function resolveActiveStudentId(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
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

export async function getTeacherMarksAssignmentsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const result = await listTeacherMarksAssignments(c.env.KV, c.get('userId'));
  if (!result.ok) {
    logAuthFailure(c, result.code, 'marks list_assignments');
    return c.json(err('FORBIDDEN', 'Not a teacher'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'list_assignments', {
    count: result.data.length,
    duration_ms: Date.now() - start,
  });
  return c.json({ data: result.data });
}

function param(c: Context<{ Bindings: Env; Variables: AuthVars }>, name: string) {
  return c.req.param(name) ?? '';
}

/** `?defined_exam_id=` takes an exam id, or `adhoc` for marks outside an exam. */
export async function getTeacherMarksEntriesRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const assignmentId = param(c, 'assignmentId');
  const scope = c.req.query('defined_exam_id') || undefined;
  const result = await listTeacherMarksEntries(
    c.env.KV,
    c.get('userId'),
    assignmentId,
    scope === 'adhoc' ? null : scope,
  );
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Not found'), 404);
    logAuthFailure(c, result.code, 'marks list_entries');
    return c.json(err('FORBIDDEN', 'Not assigned to this class'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'list_entries', {
    assignment_id: assignmentId,
    count: result.page.entries.length,
    duration_ms: Date.now() - start,
  });
  return c.json(result.page);
}

export async function getTeacherMarksClassOverviewRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const start = Date.now();
  const result = await getTeacherMarksClassOverview(c.env.KV, c.get('userId'));
  if (!result.ok) {
    logAuthFailure(c, result.code, 'marks class_overview');
    return c.json(err('FORBIDDEN', 'Not a class teacher'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'class_overview', {
    count: result.overview.students.length,
    duration_ms: Date.now() - start,
  });
  return c.json(result.overview);
}

export async function putTeacherMarksEntryRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const assignmentId = param(c, 'assignmentId');
  const studentId = param(c, 'studentId');
  let body: { score?: number | null; feedback?: string | null; defined_exam_id?: string | null };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const definedExamId =
    body.defined_exam_id !== undefined ? body.defined_exam_id : undefined;

  const result = await upsertMarksEntry(c.env.KV, {
    userId: c.get('userId'),
    assignmentId,
    studentId,
    score: body.score ?? null,
    feedback: body.feedback ?? null,
    definedExamId,
  });

  if (!result.ok) {
    if (result.code === 'VALIDATION') return c.json(err('VALIDATION_ERROR', 'Invalid score'), 422);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Not found'), 404);
    logAuthFailure(c, result.code, 'marks upsert');
    return c.json(err('FORBIDDEN', 'Not assigned to this class'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'upsert', {
    assignment_id: assignmentId,
    student_id: studentId,
    duration_ms: Date.now() - start,
  });
  return c.json(result.entry);
}

export async function postPublishMarksAssignmentRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const assignmentId = param(c, 'assignmentId');
  let body: { defined_exam_id?: string | null } = {};
  const raw = await c.req.text();
  if (raw.trim()) {
    try {
      body = JSON.parse(raw) as { defined_exam_id?: string | null };
    } catch {
      logFeatureError(c, FEATURE, 'publish', 'VALIDATION', { assignment_id: assignmentId });
      return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
    }
  }
  const f20Publish = raw.trim().length > 0 && Object.hasOwn(body, 'defined_exam_id');
  const result = await publishMarksAssignment(c.env.KV, c.get('userId'), assignmentId, {
    definedExamId: f20Publish ? (body.defined_exam_id ?? null) : undefined,
    f20Publish,
  });
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Assignment not found'), 404);
    if (result.code === 'CONFLICT') {
      logFeatureError(c, FEATURE, 'publish', result.code, { assignment_id: assignmentId });
      return c.json(err('CONFLICT', 'No drafts to publish'), 409);
    }
    logAuthFailure(c, result.code, 'marks publish');
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'marks.publish_denied',
      meta: { assignment_id: assignmentId, reason: result.code },
    });
    return c.json(err('FORBIDDEN', 'Not assigned'), 403);
  }

  if (typeof result.defined_exam_id === 'string' && result.defined_exam_id) {
    await markDefinedExamPublished(c.env.KV, result.defined_exam_id);
  }

  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'marks.publish',
    meta: {
      assignment_id: assignmentId,
      published_count: String(result.published_count),
    },
  });

  logFeatureSuccess(c, FEATURE, 'publish', {
    published_count: result.published_count,
    notified_count: result.notified_count,
    duration_ms: Date.now() - start,
  });
  return c.json({
    assignment_id: result.assignment_id,
    published_count: result.published_count,
    notified_count: result.notified_count,
    ...(result.defined_exam_id !== undefined ? { defined_exam_id: result.defined_exam_id } : {}),
    ...(result.announce_id !== undefined ? { announce_id: result.announce_id } : {}),
  });
}

// --- Marks by spreadsheet (F54) ---

const SHEET_FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_FILE: [422, 'Only Excel files (.xlsx) can be read'],
  NO_COLUMNS: [422, 'The columns for admission number and marks are missing'],
  EMPTY: [422, 'There are no children in the file'],
  TOO_MANY_ROWS: [422, 'There are too many rows in the file'],
  FILE_TOO_LARGE: [413, 'The file is too large'],
  NOT_IN_CLASS: [409, 'A child is no longer in this class'],
  NOT_FOUND: [404, 'Not found'],
  NOT_TEACHER: [403, 'Not a teacher'],
  NOT_ASSIGNED: [403, 'Not assigned to this class'],
} as const;

type SheetCtx = Context<{ Bindings: Env; Variables: AuthVars }>;

function sheetFail(c: SheetCtx, action: string, code: keyof typeof SHEET_FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = SHEET_FAILURES[code];
  return c.json(err(code, message), status);
}

/** The exam is always named, as for the list: an exam id, or `adhoc`. */
function sheetScope(c: SheetCtx): MarksScope | null {
  const exam = c.req.query('defined_exam_id');
  if (!exam) return null;
  return { userId: c.get('userId'), assignmentId: param(c, 'assignmentId'), definedExamId: exam === 'adhoc' ? null : exam };
}

export async function getMarksSheetRoute(c: SheetCtx) {
  const scope = sheetScope(c);
  if (!scope) return sheetFail(c, 'sheet_get', 'VALIDATION_ERROR');
  const result = await marksSheet(c.env.KV, scope, c.req.query('lang') === 'ml' ? 'ml' : 'en');
  if (!result.ok) return sheetFail(c, 'sheet_get', result.code);
  logFeatureSuccess(c, FEATURE, 'sheet_get', { assignment_id: scope.assignmentId });
  return new Response(result.bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function postMarksSheetCheckRoute(c: SheetCtx) {
  const scope = sheetScope(c);
  if (!scope) return sheetFail(c, 'sheet_check', 'VALIDATION_ERROR');
  const bytes = await readLimited(c.req.raw, MAX_SHEET_BYTES);
  if (!bytes) return sheetFail(c, 'sheet_check', 'FILE_TOO_LARGE');
  const result = await checkMarksSheet(c.env.KV, scope, bytes);
  if (!result.ok) return sheetFail(c, 'sheet_check', result.code);
  logFeatureSuccess(c, FEATURE, 'sheet_check', {
    assignment_id: scope.assignmentId,
    changes: result.check.changes.length,
    problems: result.check.problems.length,
  });
  return c.json(result.check);
}

const sheetRowsBody = z.object({
  rows: z
    .array(
      z.object({
        student_id: z.string(),
        score: z.number().min(0).max(100).nullable(),
        // The check limits new remarks; one typed in the app earlier may be longer.
        feedback: z.string().max(20_000).nullable(),
      }),
    )
    .min(1)
    .max(MAX_SHEET_ROWS)
    .refine((rows) => new Set(rows.map((r) => r.student_id)).size === rows.length),
});

export async function putMarksSheetRoute(c: SheetCtx) {
  const scope = sheetScope(c);
  const body = sheetRowsBody.safeParse(await c.req.json().catch(() => null));
  if (!scope || !body.success) return sheetFail(c, 'sheet_save', 'VALIDATION_ERROR');
  const result = await saveMarksEntries(c.env.KV, scope, body.data.rows);
  if (!result.ok) return sheetFail(c, 'sheet_save', result.code);
  await appendAuditEvent(c.env.KV, {
    actorUserId: scope.userId,
    action: 'marks.sheet',
    meta: { assignment_id: scope.assignmentId, exam_id: scope.definedExamId ?? 'adhoc', saved: String(result.saved) },
  });
  logFeatureSuccess(c, FEATURE, 'sheet_save', { assignment_id: scope.assignmentId, saved: result.saved });
  return c.json({ saved: result.saved });
}

export async function getLinkedContactMarksRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const resolved = await resolveActiveStudentId(c);
  if ('error' in resolved) return resolved.error;

  const result = await listLinkedContactMarks(c.env.KV, c.get('userId'), resolved.activeStudentId);
  if (!result.ok) {
    if (result.code === 'FROZEN') {
      logAuthFailure(c, 'FROZEN', 'marks list_parent');
      return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    }
    logFeatureError(c, FEATURE, 'list_parent', result.code);
    return c.json(err('FORBIDDEN', 'Not linked'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'list_parent', {
    count: result.subjects.length,
    duration_ms: Date.now() - start,
  });
  return c.json({ student: result.student, subjects: result.subjects });
}

export async function getLinkedContactMarkDetailRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const resolved = await resolveActiveStudentId(c);
  if ('error' in resolved) return resolved.error;
  const subjectId = param(c, 'subjectId');

  const result = await getLinkedContactMarkDetail(
    c.env.KV,
    c.get('userId'),
    resolved.activeStudentId,
    subjectId,
  );
  if (!result.ok) {
    if (result.code === 'FROZEN' || result.code === 'FORBIDDEN') {
      logAuthFailure(c, result.code, 'marks detail_parent');
      return c.json(err('FORBIDDEN', 'Marks not available'), 403);
    }
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Not found'), 404);
    logFeatureError(c, FEATURE, 'detail_parent', result.code);
    return c.json(err('NOT_FOUND', 'Not found'), 404);
  }
  logFeatureSuccess(c, FEATURE, 'detail_parent', {
    subject_id: subjectId,
    duration_ms: Date.now() - start,
  });
  return c.json(result.detail);
}
