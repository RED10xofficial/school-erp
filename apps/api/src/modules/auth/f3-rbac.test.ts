import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from './audit-store';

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

const PASSWORD = 'CorrectHorseBattery1!';
const COOKIE_HEADER = 'Set-Cookie';

const USERS = {
  admin: { identifier: 'admin@classsync.school', password: PASSWORD },
  teacher: { identifier: 'teacher@classsync.school', password: PASSWORD },
  parent: { identifier: 'parent@classsync.school', password: PASSWORD },
  dual: { identifier: 'dual@classsync.school', password: PASSWORD },
};

async function login(
  env: ReturnType<typeof createEnv>,
  creds: { identifier: string; password: string },
  client?: 'web' | 'mobile',
) {
  const channel =
    client ?? (creds.identifier === USERS.admin.identifier ? 'web' : 'mobile');
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client': channel,
      },
      body: JSON.stringify(creds),
    },
    env,
  );
  expect(res.status).toBe(200);
  if (channel === 'mobile') {
    const body = (await res.json()) as { access_token?: string };
    expect(body.access_token).toBeTruthy();
    return body.access_token!;
  }
  const cookie = res.headers.get(COOKIE_HEADER) ?? '';
  const match = cookie.match(/classsync_session=([^;]+)/);
  expect(match).toBeTruthy();
  return match![1];
}

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

describe('F3 RBAC & dual-role mode', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F3-AC1: authenticated user has at least one capability in GET /v1/me', async () => {
    const token = await login(env, USERS.teacher);
    const me = await app.request('/v1/me', { headers: authHeaders(token) }, env);
    expect(me.status).toBe(200);
    const body = (await me.json()) as {
      user: { roles: string[] };
      available_modes: string[];
    };
    expect(body.user.roles.length).toBeGreaterThan(0);
    expect(body.available_modes.length).toBeGreaterThan(0);
  });

  it('F3-AC2: admin-only route returns 403 for Teacher token', async () => {
    const token = await login(env, USERS.teacher);
    const res = await app.request('/v1/rbac/admin-only', { headers: authHeaders(token) }, env);
    expect(res.status).toBe(403);
  });

  it('F3-AC3: teacher-only route returns 403 for LinkedContact-only user', async () => {
    const token = await login(env, USERS.parent);
    const res = await app.request(
      '/v1/rbac/teacher-only',
      { method: 'POST', headers: authHeaders(token) },
      env,
    );
    expect(res.status).toBe(403);
  });

  it('F3-AC4: dual-role user must select mode before role-scoped access', async () => {
    const token = await login(env, USERS.dual);
    const me = await app.request('/v1/me', { headers: authHeaders(token) }, env);
    expect(me.status).toBe(200);
    const meBody = (await me.json()) as {
      requires_mode_selection: boolean;
      user: { active_mode: string | null };
    };
    expect(meBody.requires_mode_selection).toBe(true);
    expect(meBody.user.active_mode).toBeNull();

    const blocked = await app.request(
      '/v1/rbac/teacher-only',
      { method: 'POST', headers: authHeaders(token) },
      env,
    );
    expect(blocked.status).toBe(403);
    const err = (await blocked.json()) as { error: { code: string } };
    expect(err.error.code).toBe('MODE_REQUIRED');
  });

  it('F3-AC5: cross-mode API access returns 403', async () => {
    const token = await login(env, USERS.dual);
    const mode = await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'Teacher' }),
      },
      env,
    );
    expect(mode.status).toBe(200);

    const wrong = await app.request(
      '/v1/rbac/linked-contact-only',
      { headers: authHeaders(token) },
      env,
    );
    expect(wrong.status).toBe(403);
    const err = (await wrong.json()) as { error: { code: string } };
    expect(err.error.code).toBe('WRONG_MODE');
  });

  it('F3-AC6: mode switch requires explicit POST and is audit-logged', async () => {
    const token = await login(env, USERS.dual);
    const switchRes = await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'LinkedContact' }),
      },
      env,
    );
    expect(switchRes.status).toBe(200);
    const body = (await switchRes.json()) as { active_mode: string };
    expect(body.active_mode).toBe('LinkedContact');

    const events = await listAuditEvents(env.KV);
    expect(events.some((e) => e.action === 'mode_switch')).toBe(true);
  });

  it('F3-AC7: linked-contact resource blocked in Teacher mode (IDOR guard)', async () => {
    const token = await login(env, USERS.dual);
    await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'Teacher' }),
      },
      env,
    );

    const res = await app.request(
      '/v1/rbac/linked-contact-only',
      { headers: authHeaders(token) },
      env,
    );
    expect(res.status).toBe(403);
    const err = (await res.json()) as { error: { code: string; message: string } };
    expect(err.error.code).toBe('WRONG_MODE');
    expect(err.error.message).toBeTruthy();
  });

  it('F3-AC8: admin route accessible for Admin; dual-role can switch to parent mode', async () => {
    const adminToken = await login(env, USERS.admin);
    const adminRes = await app.request(
      '/v1/rbac/admin-only',
      { headers: authHeaders(adminToken) },
      env,
    );
    expect(adminRes.status).toBe(200);

    const dualToken = await login(env, USERS.dual);
    await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: { ...authHeaders(dualToken), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'LinkedContact' }),
      },
      env,
    );
    const parentRes = await app.request(
      '/v1/rbac/linked-contact-only',
      { headers: authHeaders(dualToken) },
      env,
    );
    expect(parentRes.status).toBe(200);
  });
});
