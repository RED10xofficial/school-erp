import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';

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
    async list({ prefix }: { prefix: string }) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

function createEnv(kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv> } {
  return {
    ENVIRONMENT: 'dev',
    SEED_DEV_ROSTER: 'true',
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

async function loginMobile(env: ReturnType<typeof createEnv>) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
      body: JSON.stringify({ identifier: 'teacher@classsync.school', password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as { access_token?: string };
  expect(body.access_token).toBeTruthy();
  return body.access_token!;
}

describe('teacher dashboard', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('[AC 10] returns dashboard payload for seeded teacher', async () => {
    const token = await loginMobile(env);

    const modeRes = await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Client': 'mobile',
        },
        body: JSON.stringify({ mode: 'Teacher' }),
      },
      env,
    );
    expect(modeRes.status).toBe(200);

    const dashRes = await app.request(
      '/v1/teacher/dashboard',
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, 'X-Client': 'mobile' },
      },
      env,
    );
    expect(dashRes.status).toBe(200);

    const dash = (await dashRes.json()) as {
      teacher: { display_name: string };
      classes: Array<{ division_id: string }>;
      overview: Array<{ id: string; value: number }>;
    };
    expect(dash.teacher.display_name).toBeTruthy();
    expect(dash.classes.length).toBeGreaterThan(0);
    expect(dash.overview.find((s) => s.id === 'students')?.value).toBeGreaterThan(0);
  });

  it('returns 401 without auth', async () => {
    const res = await app.request('/v1/teacher/dashboard', { method: 'GET' }, env);
    expect(res.status).toBe(401);
  });
});
