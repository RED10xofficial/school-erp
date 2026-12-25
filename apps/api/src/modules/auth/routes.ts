import type { Context } from 'hono';

import { deleteCookie, setCookie } from 'hono/cookie';

import type { Env } from '../../env';
import type { AuthVars } from '../../middleware/session-auth';
import { logAuthFailure, logFeatureSuccess } from '../../middleware/logger';
import { appendAuditEvent } from './audit-store';
import { clientChannelFromHeader, canLoginOnChannel } from './client-channel';
import { consumeResetToken, issueResetToken } from './reset-store';
import {
  createSession,
  deleteSession,
  revokeAllSessionsForUser,
  updateSessionMode,
} from './session-store';
import {
  burnPasswordCheck,
  findUserById,
  findUserByIdentifier,
  isSeedUserId,
  markJoined,
  requiresModeSelection,
  resolveInitialMode,
  toMeUser,
  updateUserPassword,
  verifyPassword,
  type ActiveMode,
  type Role,
} from './user-store';

const COOKIE = 'classsync_session';

function sessionCookieOpts(env: Env) {
  const dev = isDev(env);
  return {
    httpOnly: true,
    secure: !dev,
    // Admin web is same-origin; Strict stops the cookie riding on any cross-site request (CSRF).
    sameSite: 'Strict' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  };
}

const FEATURE = 'auth';

function isMobileClient(c: Context): boolean {
  return clientChannelFromHeader(c.req.header('X-Client')) === 'mobile';
}

function isDev(env: Env): boolean {
  return String(env.ENVIRONMENT ?? 'dev') === 'dev';
}

function availableModes(roles: Role[]): ActiveMode[] {
  return [...roles];
}

export async function postLogin(c: Context<{ Bindings: Env }>) {
  const start = Date.now();
  let body: { identifier?: string; password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } }, 400);
  }

  const identifier = body.identifier?.trim();
  const password = body.password;
  if (!identifier || !password) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'identifier and password required' } },
      400,
    );
  }

  if (identifier.length > 254 || password.length > 1024) {
    return c.json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } }, 401);
  }

  const user = await findUserByIdentifier(c.env.KV, identifier);
  const passwordOk = user
    ? await verifyPassword(password, user.password_hash)
    : await burnPasswordCheck(password);
  const disabled =
    user != null &&
    (user.roles.length === 0 || (isSeedUserId(user.id) && !isDev(c.env)));
  if (!user || !passwordOk || disabled) {
    logAuthFailure(c, 'invalid_credentials', 'POST /v1/auth/login');
    return c.json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } }, 401);
  }

  const channel = clientChannelFromHeader(c.req.header('X-Client'));
  if (!canLoginOnChannel(user.roles, channel)) {
    logAuthFailure(c, 'wrong_client', 'POST /v1/auth/login');
    return c.json(
      {
        error: {
          code: 'WRONG_CLIENT',
          message:
            channel === 'web'
              ? 'Use the ClassSync mobile app to sign in with this account.'
              : 'Use the ClassSync admin web portal to sign in with this account.',
        },
      },
      403,
    );
  }

  const initialMode = resolveInitialMode(user.roles);
  const session = await createSession(c.env.KV, user.id, initialMode);
  const me = toMeUser(user, initialMode);
  if (user.roles.includes('LinkedContact')) await markJoined(c.env.KV, user.id);

  logFeatureSuccess(c, FEATURE, 'login', {
    user_id: user.id,
    duration_ms: Date.now() - start,
    client: isMobileClient(c) ? 'mobile' : 'web',
  });

  if (isMobileClient(c)) {
    return c.json({ user: me, access_token: session.id });
  }

  setCookie(c, COOKIE, session.id, sessionCookieOpts(c.env));
  return c.json({ user: me });
}

export async function postLogout(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const session = c.get('session');
  await deleteSession(c.env.KV, session.id);
  deleteCookie(c, COOKIE, { path: '/' });
  logFeatureSuccess(c, FEATURE, 'logout', {
    user_id: session.userId,
    duration_ms: Date.now() - start,
  });
  return c.body(null, 204);
}

export async function getMe(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const user = c.get('user');
  const activeMode = c.get('activeMode');

  logFeatureSuccess(c, FEATURE, 'me', {
    user_id: user.id,
    duration_ms: Date.now() - start,
  });

  return c.json({
    user: toMeUser(user, activeMode, c.get('session').activeStudentId ?? null),
    requires_mode_selection: requiresModeSelection(user.roles) && activeMode == null,
    available_modes: availableModes(user.roles),
  });
}

export async function postMode(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { mode?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } }, 400);
  }

  const mode = body.mode as ActiveMode | undefined;
  if (mode !== 'Teacher' && mode !== 'LinkedContact') {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'mode must be Teacher or LinkedContact' } },
      400,
    );
  }

  const user = c.get('user');
  if (!user.roles.includes(mode)) {
    logAuthFailure(c, 'mode_not_allowed', 'POST /v1/mode');
    return c.json({ error: { code: 'FORBIDDEN', message: 'Mode not allowed for this user' } }, 403);
  }

  const session = c.get('session');
  const updated = await updateSessionMode(c.env.KV, session.id, mode);
  if (!updated) {
    return c.json({ error: { code: 'UNAUTHENTICATED', message: 'Invalid session' } }, 401);
  }

  await appendAuditEvent(c.env.KV, {
    actorUserId: user.id,
    action: 'mode_switch',
    meta: { mode, session_id: session.id },
  });

  logFeatureSuccess(c, 'rbac', 'mode_switch', {
    user_id: user.id,
    duration_ms: Date.now() - start,
    mode,
  });

  return c.json({ active_mode: mode });
}

export async function postForgotPassword(c: Context<{ Bindings: Env }>) {
  const start = Date.now();
  let body: { identifier?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } }, 400);
  }

  const identifier = body.identifier?.trim();
  if (!identifier) {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'identifier required' } }, 400);
  }

  const user = await findUserByIdentifier(c.env.KV, identifier);
  if (user) {
    await issueResetToken(c.env.KV, user.id, { exposeTestKey: isDev(c.env) });
    logFeatureSuccess(c, FEATURE, 'forgot_password', {
      user_id: user.id,
      duration_ms: Date.now() - start,
    });
  }

  return c.json({ accepted: true }, 202);
}

export async function postResetPassword(c: Context<{ Bindings: Env }>) {
  const start = Date.now();
  let body: { token?: string; password?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON body' } }, 400);
  }

  const token = body.token?.trim();
  const password = body.password;
  if (!token || !password || password.length < 8) {
    return c.json(
      { error: { code: 'VALIDATION_ERROR', message: 'token and password (min 8) required' } },
      400,
    );
  }

  const result = await consumeResetToken(c.env.KV, token);
  if (!result.ok) {
    logAuthFailure(c, `reset_token_${result.reason}`, 'POST /v1/auth/reset-password');
    return c.json(
      {
        error: {
          code: 'RESET_TOKEN_INVALID',
          message:
            result.reason === 'used'
              ? 'Reset token already used'
              : result.reason === 'expired'
                ? 'Reset token expired'
                : 'Reset token invalid',
        },
      },
      422,
    );
  }

  const user = await findUserById(c.env.KV, result.userId);
  if (!user) {
    logAuthFailure(c, 'reset_token_invalid', 'POST /v1/auth/reset-password');
    return c.json({ error: { code: 'RESET_TOKEN_INVALID', message: 'Reset token invalid' } }, 422);
  }

  await updateUserPassword(c.env.KV, user, password);
  // A reset usually means the old password leaked: sign the account out everywhere.
  const revoked = await revokeAllSessionsForUser(c.env.KV, user.id);
  await appendAuditEvent(c.env.KV, {
    actorUserId: user.id,
    action: 'auth.password_reset',
    meta: { sessions_revoked: String(revoked) },
  });
  logFeatureSuccess(c, FEATURE, 'reset_password', {
    user_id: user.id,
    duration_ms: Date.now() - start,
  });
  return c.body(null, 204);
}

export async function getRbacAdminOnly(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ ok: true as const });
}

export async function postRbacTeacherOnly(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ ok: true as const });
}

export async function getRbacLinkedContactOnly(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  return c.json({ ok: true as const });
}
