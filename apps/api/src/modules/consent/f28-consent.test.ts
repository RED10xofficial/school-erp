import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';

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

function createEnv(environment: Env['ENVIRONMENT'] = 'dev', kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv> } {
  return {
    ENVIRONMENT: environment,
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

type TestEnv = ReturnType<typeof createEnv>;
type Auth = Record<string, string>;

const PASSWORD = 'CorrectHorseBattery1!';

async function login(env: TestEnv, identifier: string, client: 'web' | 'mobile'): Promise<Auth> {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': client },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  if (client === 'web') {
    const match = (res.headers.get('Set-Cookie') ?? '').match(/classsync_session=([^;]+)/);
    return { Cookie: `classsync_session=${match![1]}` };
  }
  const body = (await res.json()) as { access_token: string };
  return { Authorization: `Bearer ${body.access_token}` };
}

function json(auth: Auth) {
  return { ...auth, 'Content-Type': 'application/json' };
}

async function call(env: TestEnv, auth: Auth, method: string, path: string, body?: unknown) {
  const res = await app.request(
    path,
    { method, headers: json(auth), body: body === undefined ? undefined : JSON.stringify(body) },
    env,
  );
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type Fixture = {
  admin: Auth;
  parentA: Auth;
  parentB: Auth;
  studentId: string;
  classId: string;
  divisionId: string;
  contactIds: string[];
  primaryLinkId: string;
};

/** One student with two guardians (A primary, B second), both in parent mode on that child. */
async function seed(env: TestEnv, tag: string, name = 'Anjali Menon'): Promise<Fixture> {
  const admin = await login(env, 'admin@classsync.school', 'web');
  const contacts = [];
  for (const who of ['a', 'b']) {
    const res = await call(env, admin, 'POST', '/v1/admin/roster/linked-contacts', {
      email: `privacy.${who}.${tag}@classsync.school`,
      display_name: `Parent ${who}`,
      password: PASSWORD,
    });
    expect(res.status).toBe(201);
    contacts.push(res.body as { id: string; email: string });
  }
  const klass = (await call(env, admin, 'POST', '/v1/admin/roster/classes', { name: `Class ${tag}`, grade: '4' }))
    .body as { id: string };
  const division = (await call(env, admin, 'POST', `/v1/admin/roster/classes/${klass.id}/divisions`, { name: 'A' }))
    .body as { id: string };
  const student = await call(env, admin, 'POST', '/v1/admin/roster/students', {
    name: name,
    admission_no: tag,
    class_id: klass.id,
    division_id: division.id,
    primary_guardian: { linked_contact_id: contacts[0]!.id },
  });
  expect(student.status).toBe(201);
  const studentId = student.body.id as string;
  const link = await call(env, admin, 'POST', '/v1/admin/roster/student-links', {
    student_id: studentId,
    linked_contact_id: contacts[1]!.id,
    is_primary_guardian: false,
  });
  expect(link.status).toBe(201);

  const parents: Auth[] = [];
  for (const c of contacts) {
    const auth = await login(env, c.email, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    const active = await call(env, auth, 'PUT', '/v1/me/active-child', { student_id: studentId });
    expect(active.status).toBe(200);
    parents.push(auth);
  }
  return {
    admin,
    parentA: parents[0]!,
    parentB: parents[1]!,
    studentId,
    classId: klass.id,
    divisionId: division.id,
    contactIds: contacts.map((c) => c.id),
    primaryLinkId: student.body.primary_guardian.link_id as string,
  };
}

const PRIVACY = '/v1/linked-contact/privacy';
const ADMIN = '/v1/admin/privacy';

type Purpose = 'core' | 'photos' | 'ai' | 'marketing';

describe('F28 privacy notice and consents', () => {
  let env: TestEnv;
  let fx: Fixture;
  let logs: string[];

  beforeEach(async () => {
    logs = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => void logs.push(String(line)));
    env = createEnv();
    fx = await seed(env, 'ADM8128');
  });
  afterEach(() => vi.restoreAllMocks());

  const decide = (auth: Auth, purpose: Purpose, granted: boolean, extra: Record<string, unknown> = {}) =>
    call(env, auth, 'PUT', `${PRIVACY}/consents`, {
      student_id: fx.studentId,
      purpose,
      granted,
      notice_version: purpose === 'ai' ? '1' : '17',
      language: 'ml',
      ...extra,
    });
  async function statuses(auth: Auth): Promise<Record<Purpose, string>> {
    const res = await call(env, auth, 'GET', PRIVACY);
    expect(res.status).toBe(200);
    return Object.fromEntries(res.body.purposes.map((p: { purpose: string; status: string }) => [p.purpose, p.status]));
  }
  const adminRow = async () =>
    (await call(env, fx.admin, 'GET', `${ADMIN}/consents`)).body.data.find(
      (r: { student_id: string }) => r.student_id === fx.studentId,
    );
  const log = async () => (await call(env, fx.admin, 'GET', `${ADMIN}/consents/${fx.studentId}/log`)).body.data;
  const reassign = (contactId: string) =>
    call(env, fx.admin, 'POST', `/v1/admin/roster/students/${fx.studentId}/reassign-primary`, {
      linked_contact_id: contactId,
      consent_purpose: 'processing',
    });

  it('nothing is agreed by default, and existing access keeps working until the guardian decides', async () => {
    expect(await statuses(fx.parentA)).toEqual({ core: 'none', photos: 'none', ai: 'none', marketing: 'none' });
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/dashboard')).status).toBe(200);
  });

  it('each purpose is separate: agreeing to one never turns on another', async () => {
    expect((await decide(fx.parentA, 'core', true)).status).toBe(200);
    expect(await statuses(fx.parentA)).toEqual({ core: 'accepted', photos: 'none', ai: 'none', marketing: 'none' });
    await decide(fx.parentA, 'photos', true);
    await decide(fx.parentA, 'photos', false);
    expect(await statuses(fx.parentA)).toEqual({ core: 'accepted', photos: 'withdrawn', ai: 'none', marketing: 'none' });
  });

  it('only the primary guardian decides; the other guardian can read the choices', async () => {
    for (const granted of [true, false]) {
      const res = await decide(fx.parentB, 'core', granted);
      expect([res.status, res.body.error.code]).toEqual([403, 'NOT_PRIMARY_GUARDIAN']);
    }
    await decide(fx.parentA, 'photos', true);
    expect((await statuses(fx.parentB)).photos).toBe('accepted');
    expect((await call(env, fx.parentB, 'GET', PRIVACY)).body.is_primary_guardian).toBe(false);
  });

  it('refuses a decision for another child, an old notice, or a malformed body', async () => {
    expect((await decide(fx.parentA, 'photos', true, { student_id: 'other' })).body.error.code).toBe('CHILD_CHANGED');
    expect((await decide(fx.parentA, 'photos', true, { notice_version: '0' })).body.error.code).toBe('NOTICE_OUTDATED');
    expect((await decide(fx.parentA, 'photos', true, { purpose: 'all' })).status).toBe(422);
    expect((await decide(fx.parentA, 'photos', true, { granted: 'yes' })).status).toBe(422);
    expect((await statuses(fx.parentA)).photos).toBe('none');
  });

  it('withdrawing never needs the current notice', async () => {
    await decide(fx.parentA, 'marketing', true);
    expect((await decide(fx.parentA, 'marketing', false, { notice_version: '0' })).status).toBe(200);
    expect((await statuses(fx.parentA)).marketing).toBe('withdrawn');
  });

  it('withdrawing core freezes the child for every guardian and ends all other consents', async () => {
    await call(env, fx.admin, 'PUT', '/v1/admin/ai/settings', { enabled: true });
    for (const purpose of ['core', 'photos', 'ai', 'marketing'] as const) {
      expect((await decide(fx.parentA, purpose, true)).status).toBe(200);
    }
    expect((await decide(fx.parentA, 'core', false)).body).toEqual({ purpose: 'core', granted: false, frozen: true });
    for (const parent of [fx.parentA, fx.parentB]) {
      expect((await call(env, parent, 'GET', PRIVACY)).body.error.code).toBe('FROZEN');
      expect((await call(env, parent, 'GET', '/v1/linked-contact/dashboard')).status).toBe(403);
    }
    expect(await adminRow()).toMatchObject({ frozen: true, core: 'withdrawn', primary_guardian: null });
    const rows = await log();
    expect(rows).toHaveLength(4);
    for (const row of rows) expect(row).toMatchObject({ ended_by: 'guardian', revoked_at: expect.any(String) });
  });

  it('refusing core without ever agreeing is recorded and freezes too', async () => {
    expect((await decide(fx.parentA, 'core', false)).body.frozen).toBe(true);
    expect(await log()).toEqual([
      expect.objectContaining({ purpose: 'core', guardian: 'Parent a', accepted_at: null, ended_by: 'guardian' }),
    ]);
  });

  it('after the school restores access, the same or a new guardian is asked again', async () => {
    await decide(fx.parentA, 'core', true);
    await decide(fx.parentA, 'photos', true);
    await decide(fx.parentA, 'core', false);
    expect((await reassign(fx.contactIds[0]!)).status).toBe(200);
    const again = await statuses(fx.parentA);
    expect(again.core).toBe('none');
    expect(again.photos).not.toBe('accepted');
    await decide(fx.parentA, 'core', true);
    expect((await statuses(fx.parentA)).core).toBe('accepted');

    expect((await reassign(fx.contactIds[1]!)).status).toBe(200);
    expect(await statuses(fx.parentB)).toEqual({ core: 'none', photos: 'none', ai: 'none', marketing: 'none' });
    expect((await decide(fx.parentA, 'core', false)).body.error.code).toBe('NOT_PRIMARY_GUARDIAN');
    expect((await log())[0]).toMatchObject({ purpose: 'core', ended_by: 'school' });
  });

  it('an office revoke ends consents and is shown as the school\'s act, not the guardian\'s', async () => {
    await decide(fx.parentA, 'photos', true);
    await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    expect((await log())[0]).toMatchObject({ purpose: 'photos', ended_by: 'school' });
    expect(await adminRow()).toMatchObject({ frozen: true, core: 'none', photos: 'none' });
  });

  it('AI consent is the same one the AI helper checks, and needs the school switch', async () => {
    const off = await decide(fx.parentA, 'ai', true);
    expect([off.status, off.body.error.code]).toEqual([403, 'AI_DISABLED']);
    await call(env, fx.admin, 'PUT', '/v1/admin/ai/settings', { enabled: true });
    await decide(fx.parentA, 'ai', true);
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/ai')).body.consent.status).toBe('accepted');
    await call(env, fx.admin, 'PUT', '/v1/admin/ai/settings', { enabled: false });
    expect((await decide(fx.parentA, 'ai', false)).status).toBe(200);
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/ai')).body.consent.status).toBe('withdrawn');
  });

  it('the log keeps every decision with guardian, notice version and language; repeats add nothing', async () => {
    await decide(fx.parentA, 'photos', true);
    await decide(fx.parentA, 'photos', true);
    await decide(fx.parentA, 'photos', false);
    await decide(fx.parentA, 'photos', false);
    await decide(fx.parentA, 'photos', true, { language: 'en' });
    const rows = await log();
    expect(rows).toHaveLength(2);
    expect(rows.map((r: { language: string }) => r.language).sort()).toEqual(['en', 'ml']);
    for (const row of rows) expect(row).toMatchObject({ purpose: 'photos', guardian: 'Parent a', notice_version: '17' });
    expect(rows.filter((r: { revoked_at: string | null }) => r.revoked_at === null)).toHaveLength(1);
  });

  it('the privacy contact is set by the office and shown to parents', async () => {
    const put = (auth: Auth, body: unknown) => call(env, auth, 'PUT', `${ADMIN}/contact`, body);
    expect((await call(env, fx.parentA, 'GET', PRIVACY)).body.contact).toBeNull();
    for (const bad of [
      { name: '', email: 'a@b.co', phone: '' },
      { name: 'Office', email: '', phone: '' },
      { name: 'Office', email: 'nope', phone: '' },
      { name: 'Office', email: '', phone: 'call me' },
    ]) {
      expect((await put(fx.admin, bad)).status).toBe(422);
    }
    const contact = { name: 'Office', email: 'privacy@classsync.school', phone: '+91 484 123 4567' };
    expect((await put(fx.admin, contact)).status).toBe(200);
    expect((await call(env, fx.parentB, 'GET', PRIVACY)).body.contact).toEqual(contact);
  });

  it('parents cannot reach the admin views, and the office cannot decide for a parent', async () => {
    for (const path of ['/consents', `/consents/${fx.studentId}/log`, '/contact']) {
      expect((await call(env, fx.parentA, 'GET', ADMIN + path)).status).toBe(403);
    }
    expect((await call(env, fx.parentA, 'PUT', `${ADMIN}/contact`, {})).status).toBe(403);
    expect((await decide(fx.admin, 'core', true)).status).toBe(403);
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/consents/none/log`)).status).toBe(404);
  });

  it('decisions are audited, and neither logs nor audit hold names', async () => {
    logs.length = 0;
    await decide(fx.parentA, 'photos', true);
    const events = (await listAuditEvents(env.KV as never)).filter((e) => e.action.startsWith('consent.'));
    expect(events).toEqual([
      expect.objectContaining({
        action: 'consent.accept',
        meta: { student_id: fx.studentId, purpose: 'photos', notice_version: '17' },
      }),
    ]);
    expect(JSON.stringify(events) + logs.join()).not.toMatch(/Anjali|Parent a/);
  });
});
