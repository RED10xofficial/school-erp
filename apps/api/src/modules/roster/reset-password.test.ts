import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';

/** Admin sets a new password for a locked-out parent or teacher. */

function createMemoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list() {
      return { keys: [], list_complete: true, cursor: '' };
    },
  };
}

function createEnv() {
  return {
    ENVIRONMENT: 'dev',
    DB: {} as D1Database,
    KV: createMemoryKv() as unknown as KVNamespace,
    R2: {} as R2Bucket,
  } satisfies Env;
}

const ADMIN = { identifier: 'admin@classsync.school', password: 'CorrectHorseBattery1!' };
const OLD = 'OldPassword1!';
const NEW = 'NewPassword2!';

const KINDS = [
  { path: 'teachers', action: 'roster.teacher_password_reset' },
  { path: 'linked-contacts', action: 'roster.linked_contact_password_reset' },
];

describe.each(KINDS)('admin password reset: $path', ({ path, action }) => {
  let env: ReturnType<typeof createEnv>;
  let admin: Record<string, string>;
  let account: { id: string };
  const identifier = 'locked.out@school.test';

  function post(url: string, body: unknown, auth: Record<string, string> = {}) {
    return app.request(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile', ...auth },
        body: JSON.stringify(body),
      },
      env,
    );
  }
  const login = (password: string) => post('/v1/auth/login', { identifier, password });
  const reset = (id: string, body: unknown, auth = admin) =>
    post(`/v1/admin/roster/${path}/${id}/reset-password`, body, auth);
  const me = (auth: Record<string, string>) => app.request('/v1/me', { headers: auth }, env);

  async function signIn(creds: { identifier: string; password: string }) {
    const res = await post('/v1/auth/login', creds);
    expect(res.status).toBe(200);
    const { access_token } = (await res.json()) as { access_token: string };
    return { Authorization: `Bearer ${access_token}` };
  }

  beforeEach(async () => {
    env = createEnv();
    // Admin accounts may only sign in from the web client.
    const signedIn = await post('/v1/auth/login', ADMIN, { 'X-Client': 'web' });
    expect(signedIn.status).toBe(200);
    admin = { Cookie: signedIn.headers.get('Set-Cookie')!.split(';')[0]! };
    const res = await post(
      `/v1/admin/roster/${path}`,
      { email: identifier, display_name: 'Locked Out', password: OLD },
      admin,
    );
    expect(res.status).toBe(201);
    account = (await res.json()) as { id: string };
  });

  it('replaces the password, ends every session and audits without the password', async () => {
    const sessions = [
      await signIn({ identifier, password: OLD }),
      await signIn({ identifier, password: OLD }),
    ];
    for (const s of sessions) expect((await me(s)).status).toBe(200);

    const res = await reset(account.id, { password: NEW });
    expect(res.status).toBe(204);

    for (const s of sessions) expect((await me(s)).status).toBe(401);
    expect((await me(admin)).status).toBe(200);
    expect((await login(OLD)).status).toBe(401);
    expect((await login(NEW)).status).toBe(200);

    const event = (await listAuditEvents(env.KV)).find((e) => e.action === action);
    expect(event).toMatchObject({
      actorUserId: 'usr_seed_admin',
      meta: { target_id: account.id, sessions_revoked: '2' },
    });
    expect(JSON.stringify(event)).not.toContain(NEW);
  });

  it('refuses callers who are not admins', async () => {
    const self = await signIn({ identifier, password: OLD });
    expect((await reset(account.id, { password: NEW }, self)).status).toBe(403);
    expect((await reset(account.id, { password: NEW }, {})).status).toBe(401);
    expect((await login(OLD)).status).toBe(200);
  });

  it('returns 404 for an unknown account', async () => {
    expect((await reset('missing', { password: NEW })).status).toBe(404);
  });

  it('refuses an inactive account', async () => {
    expect((await post(`/v1/admin/roster/${path}/${account.id}/deactivate`, {}, admin)).status).toBe(200);
    const key = `user:${identifier}`;
    const before = await env.KV.get(key);

    const res = await reset(account.id, { password: NEW });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: { code: 'ACCOUNT_INACTIVE' } });
    expect(await env.KV.get(key)).toBe(before);
  });

  it('rejects short, missing or non-string passwords', async () => {
    for (const body of [{ password: 'seven77' }, {}, { password: 12345678 }, null]) {
      expect((await reset(account.id, body)).status).toBe(400);
    }
    expect((await login(OLD)).status).toBe(200);
  });
});
