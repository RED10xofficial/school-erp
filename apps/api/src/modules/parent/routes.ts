import type { Context } from 'hono';

import type { Env } from '../../env';
import type { AuthVars } from '../../middleware/session-auth';
import {
  getDashboardShell,
  listLinkedContactChildren,
  setActiveChildForSession,
} from './parent-store';

function err(code: string, message: string) {
  return { error: { code, message } };
}

export async function listLinkedContactChildrenRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const q = c.req.query('q') ?? undefined;
  const cursor = c.req.query('cursor') ?? undefined;
  const limitRaw = c.req.query('limit');
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const page = await listLinkedContactChildren(c.env.KV, c.get('userId'), {
    q,
    cursor,
    limit: Number.isFinite(limit) ? limit : undefined,
  });
  return c.json(page);
}

export async function putActiveChildRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  let body: { student_id?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }
  const studentId = body.student_id?.trim();
  if (!studentId) {
    return c.json(err('VALIDATION_ERROR', 'student_id is required'), 400);
  }

  const result = await setActiveChildForSession(
    c.env.KV,
    c.get('session').id,
    c.get('userId'),
    studentId,
  );
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      return c.json(err('NOT_FOUND', 'Student not found'), 404);
    }
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }
  return c.json({ active_student_id: result.active_student_id, child: result.child });
}

export async function getLinkedContactDashboardRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const activeStudentId = c.get('session').activeStudentId ?? null;
  const result = await getDashboardShell(c.env.KV, c.get('userId'), activeStudentId);
  if (!result.ok) {
    if (result.code === 'NOT_SET') {
      return c.json(err('NOT_FOUND', 'Active child not set'), 404);
    }
    if (result.code === 'NOT_FOUND') {
      return c.json(err('NOT_FOUND', 'Student not found'), 404);
    }
    return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
  }
  return c.json({
    student: result.student,
    greeting_subtext_ml: result.greeting_subtext_ml,
    briefing: result.briefing,
    stats: result.stats,
    subject_performance: result.subject_performance,
    recent_tests: result.recent_tests,
    rank: result.rank,
    activities: result.activities,
    announcements: result.announcements,
  });
}
