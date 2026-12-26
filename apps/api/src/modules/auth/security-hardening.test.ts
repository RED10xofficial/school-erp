import { describe, it, expect } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { createAuthUser, hashPassword } from './user-store';

/** Regression tests for the account-security and DPDP hardening pass. */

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

function createEnv(environment: 'dev' | 'staging' = 'dev') {
  return {
    ENVIRONMENT: environment,
    DB: {} as D1Database,
    KV: createMemoryKv() as unknown as KVNamespace,
    R2: {} as R2Bucket,
  } satisfies Env;
}

const SEED_PASSWORD = 'CorrectHorseBattery1!';
const ADMIN = { identifier: 'admin@classsync.school', password: SEED_PASSWORD };

async function login(env: Env, creds: { identifier: string; password: string }, client: 'web' | 'mobile') {
  return app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': client },
      body: JSON.stringify(creds),
    },
    env,
  );
}

async function adminCookie(env: Env, creds = ADMIN) {
  const res = await login(env, creds, 'web');
  expect(res.status).toBe(200);
  const match = (res.headers.get('Set-Cookie') ?? '').match(/classsync_session=([^;]+)/);
  return { Cookie: `classsync_session=${match![1]}` };
}

async function mobileToken(env: Env, creds: { identifier: string; password: string }) {
  const res = await login(env, creds, 'mobile');
  expect(res.status).toBe(200);
  const body = (await res.json()) as { access_token: string };
  return { Authorization: `Bearer ${body.access_token}` };
}

function json(method: string, body: unknown, headers: Record<string, string>) {
  return { method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) };
}

describe('Security hardening', () => {
  it('demo accounts with the published password do not exist outside dev', async () => {
    const env = createEnv('staging');
    const res = await login(env, ADMIN, 'web');
    expect(res.status).toBe(401);
  });

  it('a demo account already present in a non-dev KV cannot sign in', async () => {
    const env = createEnv('staging');
    const user = {
      id: 'usr_seed_admin',
      email: 'admin@classsync.school',
      phone: null,
      display_name: 'Admin',
      roles: ['Admin'],
      password_hash: await hashPassword(SEED_PASSWORD),
    };
    await env.KV.put('user:admin@classsync.school', JSON.stringify(user));
    await env.KV.put('user_id:usr_seed_admin', JSON.stringify(user));
    const res = await login(env, ADMIN, 'web');
    expect(res.status).toBe(401);
  });

  it('session cookie is SameSite=Strict and responses carry security headers', async () => {
    const env = createEnv();
    const res = await login(env, ADMIN, 'web');
    expect(res.headers.get('Set-Cookie')).toMatch(/SameSite=Strict/i);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('deactivating a teacher ends their session and blocks sign-in', async () => {
    const env = createEnv();
    const admin = await adminCookie(env);
    const created = await app.request(
      '/v1/admin/roster/teachers',
      json('POST', { email: 'leaver@school.test', display_name: 'Leaver', password: 'Password123!' }, admin),
      env,
    );
    expect(created.status).toBe(201);
    const teacher = (await created.json()) as { id: string };

    const creds = { identifier: 'leaver@school.test', password: 'Password123!' };
    const token = await mobileToken(env, creds);
    expect((await app.request('/v1/me', { headers: token }, env)).status).toBe(200);

    const off = await app.request(`/v1/admin/roster/teachers/${teacher.id}/deactivate`, { method: 'POST', headers: admin }, env);
    expect(off.status).toBe(200);

    expect((await app.request('/v1/me', { headers: token }, env)).status).toBe(401);
    expect((await login(env, creds, 'mobile')).status).toBe(401);
  });

  it('an admin cannot deactivate their own account', async () => {
    const env = createEnv();
    const admin = await adminCookie(env);
    await app.request('/v1/admin/roster/admins', { headers: admin }, env);
    const res = await app.request('/v1/admin/roster/admins/adm_seed_admin/deactivate', { method: 'POST', headers: admin }, env);
    expect(res.status).toBe(422);
  });

  it('account creation rejects short passwords', async () => {
    const env = createEnv();
    const admin = await adminCookie(env);
    const res = await app.request(
      '/v1/admin/roster/teachers',
      json('POST', { email: 'weak@school.test', display_name: 'Weak', password: 'abc' }, admin),
      env,
    );
    expect(res.status).toBe(400);
  });

  it('password reset signs the user out of every existing session', async () => {
    const env = createEnv();
    const parent = { identifier: 'parent@classsync.school', password: SEED_PASSWORD };
    const token = await mobileToken(env, parent);

    await app.request('/v1/auth/forgot-password', json('POST', { identifier: parent.identifier }, {}), env);
    const resetToken = await env.KV.get('reset:test');
    const reset = await app.request(
      '/v1/auth/reset-password',
      json('POST', { token: resetToken, password: 'BrandNewPass1!' }, {}),
      env,
    );
    expect(reset.status).toBe(204);
    expect((await app.request('/v1/me', { headers: token }, env)).status).toBe(401);
  });

  it('after an email change the old email can no longer sign in', async () => {
    const env = createEnv();
    const admin = await adminCookie(env);
    const created = await app.request(
      '/v1/admin/roster/linked-contacts',
      json('POST', { email: 'old@family.test', display_name: 'Guardian', password: 'Password123!' }, admin),
      env,
    );
    const lc = (await created.json()) as { id: string };
    const patched = await app.request(
      `/v1/admin/roster/linked-contacts/${lc.id}`,
      json('PATCH', { email: 'new@family.test' }, admin),
      env,
    );
    expect(patched.status).toBe(200);
    expect((await login(env, { identifier: 'old@family.test', password: 'Password123!' }, 'mobile')).status).toBe(401);
    expect((await login(env, { identifier: 'new@family.test', password: 'Password123!' }, 'mobile')).status).toBe(200);
  });

  it('outside dev, a new student is linked only to the guardians the school named', async () => {
    const env = createEnv('staging');
    await createAuthUser(env.KV, {
      email: 'office@school.test',
      display_name: 'Office',
      password: 'OfficePass123!',
      roles: ['Admin'],
    });
    // The demo parent account exists, as it might in a KV first used for dev.
    const demo = {
      id: 'usr_seed_parent',
      email: 'parent@classsync.school',
      phone: null,
      display_name: 'Parent',
      roles: ['LinkedContact'],
      password_hash: await hashPassword(SEED_PASSWORD),
    };
    await env.KV.put('user_id:usr_seed_parent', JSON.stringify(demo));

    const admin = await adminCookie(env, { identifier: 'office@school.test', password: 'OfficePass123!' });
    const klass = (await (
      await app.request('/v1/admin/roster/classes', json('POST', { name: 'Class 5', grade: '5' }, admin), env)
    ).json()) as { id: string };
    const division = (await (
      await app.request(`/v1/admin/roster/classes/${klass.id}/divisions`, json('POST', { name: 'A' }, admin), env)
    ).json()) as { id: string };

    const res = await app.request(
      '/v1/admin/roster/students',
      json(
        'POST',
        {
          name: 'Real Child',
          admission_no: 'ADM-1',
          class_id: klass.id,
          division_id: division.id,
          primary_guardian: {
            create_linked_contact: { email: 'mum@family.test', display_name: 'Mum', password: 'Password123!' },
          },
        },
        admin,
      ),
      env,
    );
    expect(res.status).toBe(201);
    const student = (await res.json()) as { id: string };
    const linkIds = JSON.parse((await env.KV.get(`roster:student_links:${student.id}`)) ?? '[]') as string[];
    expect(linkIds).toHaveLength(1);
  });
});
