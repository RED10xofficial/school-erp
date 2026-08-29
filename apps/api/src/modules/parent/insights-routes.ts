import type { Context } from 'hono';

import type { Env } from '../../env';
import type { AuthVars } from '../../middleware/session-auth';
import { getStudent } from '../roster/roster-store';
import { upsertStudentInsights, type StudentActivityRecord } from './student-insights-store';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function param(c: Context, name: string) {
  return c.req.param(name);
}

export async function putAdminStudentInsightsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const studentId = param(c, 'studentId');
  if (!studentId) return c.json(err('VALIDATION_ERROR', 'studentId is required'), 400);
  const student = await getStudent(c.env.KV, studentId);
  if (!student) return c.json(err('NOT_FOUND', 'Student not found'), 404);

  let body: {
    study_hours_today?: number;
    activities?: StudentActivityRecord[];
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  if (
    body.study_hours_today != null &&
    (typeof body.study_hours_today !== 'number' || body.study_hours_today < 0 || body.study_hours_today > 24)
  ) {
    return c.json(err('VALIDATION_ERROR', 'study_hours_today must be 0–24'), 400);
  }

  if (body.activities != null && !Array.isArray(body.activities)) {
    return c.json(err('VALIDATION_ERROR', 'activities must be an array'), 400);
  }

  const row = await upsertStudentInsights(c.env.KV, studentId, {
    study_hours_today: body.study_hours_today,
    activities: body.activities,
  });
  return c.json(row);
}
