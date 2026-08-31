import type { Context } from 'hono';

import type { Env } from '../../env';
import type { AuthVars } from '../../middleware/session-auth';
import { buildTeacherDashboard } from './dashboard-builder';

function err(code: string, message: string) {
  return { error: { code, message } };
}

export async function getTeacherDashboardRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const divisionId = c.req.query('division_id')?.trim() || null;
  const result = await buildTeacherDashboard(c.env.KV, c.get('userId'), divisionId);

  if (!result.ok) {
    if (result.code === 'NOT_TEACHER') {
      return c.json(err('FORBIDDEN', 'Teacher access required'), 403);
    }
    if (result.code === 'NO_CLASS') {
      return c.json(err('NOT_FOUND', 'No class assigned'), 404);
    }
    return c.json(err('FORBIDDEN', 'Not assigned to this class'), 403);
  }

  return c.json(result.dashboard);
}
