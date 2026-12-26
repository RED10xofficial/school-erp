import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';

/** In-memory KV stub for session / reset-token store during auth AC tests. */
function createMemoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number }) {
      void opts;
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function createEnv(kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv> } {
  return {
    ENVIRONMENT: 'dev',
    DB: {
      prepare: () => ({
        first: async () => ({ ok: 1 }),
        bind: () => ({
          first: async () => null,
          run: async () => ({ success: true }),
          all: async () => ({ results: [] }),
        }),
        run: async () => ({ success: true }),
        all: async () => ({ results: [] }),
      }),
    } as unknown as D1Database,
    KV: kv as unknown as KVNamespace,
    R2: {} as R2Bucket,
  };
}

const SET_COOKIE_HEADER = 'Set-Cookie';
const RESET_TEST_KEY = 'reset:test';

const PROVISIONED = {
  identifier: 'admin@classsync.school',
  password: 'CorrectHorseBattery1!',
};

const MOBILE_PROVISIONED = {
  identifier: 'teacher@classsync.school',
  password: 'CorrectHorseBattery1!',
};

describe('F2 auth & sessions', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F2-AC1: valid credentials receive a session and can call GET /v1/me', async () => {
    const login = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(PROVISIONED),
      },
      env,
    );
    expect(login.status).toBe(200);
    const loginBody = (await login.json()) as {
      user: { id: string; roles: string[] };
      access_token?: string;
    };
    expect(loginBody.user.id).toBeTruthy();
    expect(loginBody.user.roles.length).toBeGreaterThan(0);

    const setCookie = login.headers.get(SET_COOKIE_HEADER) ?? '';
    const bearer = loginBody.access_token;
    expect(setCookie.includes('HttpOnly') || Boolean(bearer)).toBe(true);

    const meHeaders: Record<string, string> = {};
    if (bearer) meHeaders.Authorization = `Bearer ${bearer}`;
    if (setCookie) meHeaders.Cookie = setCookie.split(';')[0] ?? setCookie;

    const me = await app.request('/v1/me', { headers: meHeaders }, env);
    expect(me.status).toBe(200);
    const meBody = (await me.json()) as { user: { id: string } };
    expect(meBody.user.id).toBe(loginBody.user.id);
  });

  it('F2-AC2: invalid credentials return 401 and do not create a session', async () => {
    const login = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: PROVISIONED.identifier,
          password: 'wrong-password',
        }),
      },
      env,
    );
    expect(login.status).toBe(401);
    expect(login.headers.get(SET_COOKIE_HEADER)).toBeNull();
    const body = (await login.json()) as { error: { code: string } };
    expect(body.error.code).toBeTruthy();

    const me = await app.request('/v1/me', {}, env);
    expect(me.status).toBe(401);
  });

  it('F2-AC3: logout invalidates the current session; subsequent protected calls return 401', async () => {
    const login = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(PROVISIONED),
      },
      env,
    );
    expect(login.status).toBe(200);
    const loginBody = (await login.json()) as { access_token?: string };
    const setCookie = login.headers.get(SET_COOKIE_HEADER) ?? '';
    const authHeaders: Record<string, string> = {};
    if (loginBody.access_token) {
      authHeaders.Authorization = `Bearer ${loginBody.access_token}`;
    }
    if (setCookie) authHeaders.Cookie = setCookie.split(';')[0] ?? setCookie;

    const logout = await app.request(
      '/v1/auth/logout',
      { method: 'POST', headers: authHeaders },
      env,
    );
    expect(logout.status).toBe(204);

    const me = await app.request('/v1/me', { headers: authHeaders }, env);
    expect(me.status).toBe(401);
  });

  it('F2-AC4: password reset issues a time-limited token and allows setting a new password once', async () => {
    const forgot = await app.request(
      '/v1/auth/forgot-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: PROVISIONED.identifier }),
      },
      env,
    );
    expect(forgot.status).toBe(202);

    // Test seam: reset token is placed in KV under reset:test (impl must write for test env)
    const token = await env.KV.get(RESET_TEST_KEY);
    expect(token).toBeTruthy();

    const reset = await app.request(
      '/v1/auth/reset-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: 'NewSecurePass2!' }),
      },
      env,
    );
    expect(reset.status).toBe(204);

    const loginOld = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(PROVISIONED),
      },
      env,
    );
    expect(loginOld.status).toBe(401);

    const loginNew = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: PROVISIONED.identifier,
          password: 'NewSecurePass2!',
        }),
      },
      env,
    );
    expect(loginNew.status).toBe(200);
  });

  it('F2-AC5: unauthenticated access to protected API routes returns 401', async () => {
    const me = await app.request('/v1/me', {}, env);
    expect(me.status).toBe(401);
    const body = (await me.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBeTruthy();
    expect(body.error.message).toBeTruthy();
  });

  it('F2-AC6: web session uses HttpOnly Secure SameSite cookie; mobile receives bearer token', async () => {
    const webLogin = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client': 'web',
        },
        body: JSON.stringify(PROVISIONED),
      },
      env,
    );
    expect(webLogin.status).toBe(200);
    const cookie = webLogin.headers.get(SET_COOKIE_HEADER) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite/i);
    if (String(env.ENVIRONMENT ?? 'dev') !== 'dev') {
      expect(cookie).toMatch(/Secure/i);
    }

    const mobileLogin = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client': 'mobile',
        },
        body: JSON.stringify(MOBILE_PROVISIONED),
      },
      env,
    );
    expect(mobileLogin.status).toBe(200);
    const mobileBody = (await mobileLogin.json()) as { access_token?: string };
    expect(mobileBody.access_token).toBeTruthy();
  });

  it('F2-AC7: multi-device — logout on one session does not invalidate the other', async () => {
    const deviceA = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client': 'mobile',
        },
        body: JSON.stringify(MOBILE_PROVISIONED),
      },
      env,
    );
    expect(deviceA.status).toBe(200);
    const tokenA = ((await deviceA.json()) as { access_token: string }).access_token;

    const deviceB = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client': 'mobile',
        },
        body: JSON.stringify(MOBILE_PROVISIONED),
      },
      env,
    );
    expect(deviceB.status).toBe(200);
    const tokenB = ((await deviceB.json()) as { access_token: string }).access_token;
    expect(tokenA).not.toBe(tokenB);

    const logoutB = await app.request(
      '/v1/auth/logout',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenB}` },
      },
      env,
    );
    expect(logoutB.status).toBe(204);

    const meA = await app.request(
      '/v1/me',
      { headers: { Authorization: `Bearer ${tokenA}` } },
      env,
    );
    expect(meA.status).toBe(200);

    const meB = await app.request(
      '/v1/me',
      { headers: { Authorization: `Bearer ${tokenB}` } },
      env,
    );
    expect(meB.status).toBe(401);
  });


  it('F2-channel: web login rejects Teacher and LinkedContact accounts', async () => {
    for (const identifier of ['teacher@classsync.school', 'parent@classsync.school']) {
      const res = await app.request(
        '/v1/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
          body: JSON.stringify({ identifier, password: 'CorrectHorseBattery1!' }),
        },
        env,
      );
      expect(res.status).toBe(403);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe('WRONG_CLIENT');
    }
  });

  it('F2-channel: mobile login rejects Admin-only account', async () => {
    const res = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
        body: JSON.stringify(PROVISIONED),
      },
      env,
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('WRONG_CLIENT');
  });

  it('F2-AC8: expired or reused reset token returns clear error and does not change password', async () => {
    const forgot = await app.request(
      '/v1/auth/forgot-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: PROVISIONED.identifier }),
      },
      env,
    );
    expect(forgot.status).toBe(202);
    const token = await env.KV.get(RESET_TEST_KEY);
    expect(token).toBeTruthy();

    const first = await app.request(
      '/v1/auth/reset-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: 'FirstResetPass3!' }),
      },
      env,
    );
    expect(first.status).toBe(204);

    const reuse = await app.request(
      '/v1/auth/reset-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: 'SecondResetPass4!' }),
      },
      env,
    );
    expect(reuse.status).toBe(422);
    const err = (await reuse.json()) as { error: { code: string; message: string } };
    expect(err.error.code).toBeTruthy();
    expect(err.error.message).toBeTruthy();

    const loginFirst = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: PROVISIONED.identifier,
          password: 'FirstResetPass3!',
        }),
      },
      env,
    );
    expect(loginFirst.status).toBe(200);

    const loginSecond = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: PROVISIONED.identifier,
          password: 'SecondResetPass4!',
        }),
      },
      env,
    );
    expect(loginSecond.status).toBe(401);
  });
});
