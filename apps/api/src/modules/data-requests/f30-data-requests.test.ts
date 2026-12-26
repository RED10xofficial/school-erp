import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
    async list({ prefix }: { prefix: string }) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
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

const OWN = '/v1/linked-contact/data-requests';
const ADMIN = '/v1/admin/privacy/requests';

describe('F30 parent data requests', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  // Signing in is slow, so the fixture is built once and each test starts from a copy.
  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'DR-1');
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
  });

  const ask = (auth: Auth, type: string, details = 'The spelling is wrong', studentId = fx.studentId) =>
    call(env, auth, 'POST', OWN, { student_id: studentId, type, details });

  it('shows the child and the asking guardian only, with how long data is kept', async () => {
    await call(env, fx.admin, 'PUT', '/v1/admin/privacy/retention', { chat: 24 });
    const { status, body } = await call(env, fx.parentB, 'GET', '/v1/linked-contact/my-data');
    expect(status).toBe(200);
    expect(body.child).toMatchObject({ name: 'Anjali Menon', admission_no: 'DR-1', class_name: 'Class DR-1', division_name: 'A' });
    expect(body.guardian.name).toBe('Parent b');
    expect(body.kept_months).toEqual({ chat: 24, announcements: null, leave: null, homework: null, meetings: null, cases: null });
    expect(JSON.stringify(body)).not.toContain('Parent a');
  });

  it('sends a request with a due date, shown to its sender and the office but not to the other guardian', async () => {
    const created = await ask(fx.parentB, 'correction');
    expect(created.status).toBe(201);
    const days = (Date.parse(created.body.due_at) - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(30);

    const own = (await call(env, fx.parentB, 'GET', OWN)).body;
    expect(own.data).toHaveLength(1);
    expect(own.data[0]).toMatchObject({ type: 'correction', status: 'open', student_name: 'Anjali Menon', reply: null });
    expect((await call(env, fx.parentA, 'GET', OWN)).body.data).toEqual([]);
    expect((await call(env, fx.admin, 'GET', ADMIN)).body.data[0]).toMatchObject({
      details: 'The spelling is wrong',
      guardian: { name: 'Parent b' },
      class_name: 'Class DR-1',
    });
  });

  it('only the primary guardian can ask for erasure, once at a time', async () => {
    const children = async (auth: Auth) => (await call(env, auth, 'GET', OWN)).body.children;
    expect((await children(fx.parentA))[0].can_erase).toBe(true);
    expect((await children(fx.parentB))[0].can_erase).toBe(false);
    expect((await ask(fx.parentB, 'erasure', '')).body.error.code).toBe('NOT_PRIMARY_GUARDIAN');
    expect((await ask(fx.parentA, 'erasure', '')).status).toBe(201);
    expect((await ask(fx.parentA, 'erasure', '')).body.error.code).toBe('ALREADY_OPEN');
  });

  it('a family that withdrew consent can still ask, though the data itself is closed', async () => {
    const withdrawn = await call(env, fx.parentA, 'PUT', '/v1/linked-contact/privacy/consents', {
      student_id: fx.studentId,
      purpose: 'core',
      granted: false,
      notice_version: '4',
      language: 'en',
    });
    expect(withdrawn.body.frozen).toBe(true);
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/my-data')).status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', OWN)).body.children).toEqual([
      { student_id: fx.studentId, name: 'Anjali Menon', can_erase: true },
    ]);
    expect((await ask(fx.parentA, 'erasure', '')).status).toBe(201);
    expect((await ask(fx.parentB, 'complaint')).status).toBe(201);
  });

  it('refuses a restricted guardian, a removed guardian and an unknown child', async () => {
    const link = (await call(env, fx.admin, 'GET', `/v1/admin/roster/students/${fx.studentId}/profile`)).body.guardians.find(
      (g: { display_name: string }) => g.display_name === 'Parent b',
    );
    const path = `/v1/admin/roster/student-links/${link.link_id}`;
    await ask(fx.parentB, 'complaint');
    expect((await call(env, fx.admin, 'PATCH', path, { is_restricted: true })).status).toBe(200);
    expect((await ask(fx.parentB, 'complaint')).body.error.code).toBe('NOT_LINKED');
    await call(env, fx.admin, 'PATCH', path, { is_restricted: false });
    await call(env, fx.admin, 'DELETE', path);
    expect((await ask(fx.parentB, 'complaint')).body.error.code).toBe('NOT_LINKED');
    // The answer to an earlier complaint can still be read.
    const own = (await call(env, fx.parentB, 'GET', OWN)).body;
    expect(own.children).toEqual([]);
    expect(own.data).toHaveLength(1);
    expect((await ask(fx.parentA, 'complaint', 'x', 'stu_missing')).body.error.code).toBe('NOT_LINKED');
  });

  it('needs a reason for corrections and complaints, and limits text and open requests', async () => {
    expect((await ask(fx.parentA, 'correction', '  ')).status).toBe(422);
    expect((await ask(fx.parentA, 'complaint', 'x'.repeat(1001))).status).toBe(422);
    expect((await ask(fx.parentA, 'access')).status).toBe(422);
    for (let i = 0; i < 10; i += 1) expect((await ask(fx.parentA, 'complaint')).status).toBe(201);
    expect((await ask(fx.parentA, 'complaint')).body.error.code).toBe('TOO_MANY_OPEN');
  });

  it('the sender can cancel while it is open; nobody else can', async () => {
    const { id } = (await ask(fx.parentA, 'erasure', '')).body;
    expect((await call(env, fx.parentB, 'POST', `${OWN}/${id}/cancel`)).status).toBe(404);
    expect((await call(env, fx.parentA, 'POST', `${OWN}/${id}/cancel`)).body.status).toBe('cancelled');
    const late = await call(env, fx.admin, 'POST', `${ADMIN}/${id}/answer`, { outcome: 'done', reply: 'ok' });
    expect(late.body.error.code).toBe('NOT_OPEN');
    expect((await ask(fx.parentA, 'erasure', '')).status).toBe(201);
  });

  it('the office answers once, with a reply the parent can read, and nothing is erased', async () => {
    const { id } = (await ask(fx.parentA, 'erasure', '')).body;
    expect((await call(env, fx.admin, 'POST', `${ADMIN}/${id}/answer`, { outcome: 'refused', reply: ' ' })).status).toBe(422);
    const answer = { outcome: 'done', reply: 'We will do this in April.' };
    expect((await call(env, fx.admin, 'POST', `${ADMIN}/${id}/answer`, answer)).status).toBe(200);
    expect((await call(env, fx.admin, 'POST', `${ADMIN}/${id}/answer`, answer)).body.error.code).toBe('NOT_OPEN');
    const [own] = (await call(env, fx.parentA, 'GET', OWN)).body.data;
    expect(own).toMatchObject({ status: 'done', reply: 'We will do this in April.' });
    expect(env.KV.store.has(`roster:student:${fx.studentId}`)).toBe(true);
  });

  it('lists open requests by due date, before closed ones', async () => {
    const ids: string[] = [];
    for (const n of [1, 2, 3]) ids.push((await ask(fx.parentA, 'complaint', `c${n}`)).body.id);
    for (const [i, day] of ['20', '10', '05'].entries()) {
      const key = `datareq:item:${ids[i]}`;
      env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), due_at: `2027-01-${day}` }));
    }
    await call(env, fx.admin, 'POST', `${ADMIN}/${ids[2]}/answer`, { outcome: 'done', reply: 'ok' });
    const rows = (await call(env, fx.admin, 'GET', ADMIN)).body.data;
    expect(rows.map((r: { details: string }) => r.details)).toEqual(['c2', 'c1', 'c3']);
  });

  it('keeps parents out of the office list, and the text out of the audit log', async () => {
    const { id } = (await ask(fx.parentA, 'complaint', 'private words')).body;
    expect((await call(env, fx.parentA, 'GET', ADMIN)).status).toBe(403);
    expect((await call(env, fx.parentA, 'POST', `${ADMIN}/${id}/answer`, { outcome: 'done', reply: 'x' })).status).toBe(403);
    const events = (await listAuditEvents(env.KV as never)).filter((e) => e.action.startsWith('data_request.'));
    expect(events.map((e) => e.action)).toEqual(['data_request.create']);
    expect(JSON.stringify(events)).not.toContain('private words');
  });
});
