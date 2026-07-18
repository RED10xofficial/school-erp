import type { Context, Next } from 'hono';
import { getCookie } from 'hono/cookie';

import type { Env } from '../env';
import type { AuthUser, ActiveMode } from '../modules/auth/user-store';
import { findUserById } from '../modules/auth/user-store';
import { getSession, type SessionRecord } from '../modules/auth/session-store';
import { logAuthFailure } from './logger';

export type AuthVars = {
  session: SessionRecord;
  userId: string;
  user: AuthUser;
  activeMode: ActiveMode | null;
};

const COOKIE = 'classsync_session';

export async function sessionAuth(c: Context<{ Bindings: Env; Variables: AuthVars }>, next: Next) {
  const route = `${c.req.method} ${c.req.path}`;
  const bearer = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '')?.trim();
  const cookie = getCookie(c, COOKIE);
  const token = bearer || cookie;

  if (!token) {
    logAuthFailure(c, 'missing_token', route);
    return c.json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }, 401);
  }

  const session = await getSession(c.env.KV, token);
  if (!session) {
    logAuthFailure(c, 'invalid_session', route);
    return c.json({ error: { code: 'UNAUTHENTICATED', message: 'Invalid or expired session' } }, 401);
  }

  const user = await findUserById(c.env.KV, session.userId);
  if (!user) {
    logAuthFailure(c, 'user_not_found', route);
    return c.json({ error: { code: 'UNAUTHENTICATED', message: 'User not found' } }, 401);
  }

  c.set('session', session);
  c.set('userId', session.userId);
  c.set('user', user);
  c.set('activeMode', session.activeMode);
  await next();
}
