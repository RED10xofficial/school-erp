import type { Context, Next } from 'hono';

import type { Env } from '../env';
import type { AuthUser, ActiveMode, Role } from '../modules/auth/user-store';
import { logAuthFailure } from './logger';

export type AuthVars = {
  session: import('../modules/auth/session-store').SessionRecord;
  userId: string;
  user: AuthUser;
  activeMode: ActiveMode | null;
};

export function requireCapability(...allowed: Role[]) {
  return async (c: Context<{ Bindings: Env; Variables: AuthVars }>, next: Next) => {
    const user = c.get('user');
    const route = `${c.req.method} ${c.req.path}`;
    const has = allowed.some((role) => user.roles.includes(role));
    if (!has) {
      logAuthFailure(c, 'missing_capability', route);
      return c.json(
        { error: { code: 'FORBIDDEN', message: 'Insufficient capability for this resource' } },
        403,
      );
    }
    await next();
  };
}

export function requireMode(...allowed: ActiveMode[]) {
  return async (c: Context<{ Bindings: Env; Variables: AuthVars }>, next: Next) => {
    const route = `${c.req.method} ${c.req.path}`;
    const activeMode = c.get('activeMode');
    if (activeMode == null) {
      logAuthFailure(c, 'mode_required', route);
      return c.json(
        { error: { code: 'MODE_REQUIRED', message: 'Select Teacher or Parent mode first' } },
        403,
      );
    }
    if (!allowed.includes(activeMode)) {
      logAuthFailure(c, 'wrong_mode', route);
      return c.json(
        { error: { code: 'WRONG_MODE', message: 'Active mode cannot access this resource' } },
        403,
      );
    }
    await next();
  };
}
