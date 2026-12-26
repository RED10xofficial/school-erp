import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { ERASURE_WAIT_DAYS, runDueErasures } from './erasure';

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

const ADMIN = '/v1/admin/privacy/requests';
const later = () => new Date(Date.now() + (ERASURE_WAIT_DAYS * 24 + 1) * 3_600_000);

describe('F31 erasing a child’s records', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let requestId: string;

  const put = (key: string, value: unknown) => env.KV.store.set(key, JSON.stringify(value));
  const read = (key: string) => JSON.parse(env.KV.store.get(key) ?? 'null');
  const has = (key: string) => env.KV.store.has(key);
  const path = (id = requestId) => `${ADMIN}/${id}/erasure`;
  const row = async () =>
    (await call(env, fx.admin, 'GET', ADMIN)).body.data.find((r: { id: string }) => r.id === requestId);
  const schedule = () => call(env, fx.admin, 'POST', path(), { reply: 'Agreed. Collect the TC first.' });
  const addStudent = (admission_no: string, contactId: string) =>
    call(env, fx.admin, 'POST', '/v1/admin/roster/students', {
      name: `Child ${admission_no}`,
      admission_no,
      class_id: fx.classId,
      division_id: fx.divisionId,
      primary_guardian: { linked_contact_id: contactId },
    });

  /** The same kinds of record for the child who leaves and for a classmate, who must keep them. */
  function records(sid: string, messages = 3) {
    const list = (key: string, ...ids: string[]) => put(key, [...(read(key) ?? []), ...ids]);
    const msgs = Array.from({ length: messages }, (_, i) => `m${i}_${sid}`);
    put(`chat:thread:t_${sid}`, { id: `t_${sid}`, student_id: sid, subject_id: 'sub' });
    env.KV.store.set(`chat:thread_pair:${sid}:sub`, `t_${sid}`);
    list('chat:list:threads', `t_${sid}`);
    put(`chat:thread_msgs:t_${sid}`, msgs);
    for (const id of msgs) put(`chat:msg:${id}`, { id, body: 'private words' });
    put(`leave:app:l_${sid}`, { id: `l_${sid}`, student_id: sid, reason: 'fever' });
    put(`leave:student:${sid}:ids`, [`l_${sid}`]);
    list('leave:all-ids', `l_${sid}`);
    list('leave:pending-ids', `l_${sid}`);
    put(`bus:enrol:${sid}`, { student_id: sid, status: 'active', route_id: 'r', stop_id: 's' });
    list('bus:active-student-ids', sid);
    put(`bus:request:b_${sid}`, { id: `b_${sid}`, student_id: sid });
    put(`bus:student:${sid}:request-ids`, [`b_${sid}`]);
    list('bus:all-request-ids', `b_${sid}`);
    put('services:all-ids', ['svc']);
    put('services:offer:svc', { id: 'svc', title: 'Chess', capacity: 5, status: 'open' });
    put(`services:enrol:svc:${sid}`, { id: 'e', student_id: sid, enrolled_at: '2026-01-01' });
    list('services:service:svc:enrolled-student-ids', sid);
    put(`announce:admin:item:a_${sid}`, { id: `a_${sid}`, student_id: sid });
    put(`announce:admin:student:${sid}`, [`a_${sid}`]);
    list('announce:admin:list', `a_${sid}`);
    put(`student:insights:${sid}`, { study: 1 });
    put(`attendance:notify:${sid}:2026-06-02`, { id: 'n' });
    // Kept.
    put(`attendance:mark:${fx.divisionId}:2026-06-02:${sid}`, { status: 'absent' });
    put(`marks:entry:as1:${sid}`, { score: 40 });
  }

  const erasedKeys = (sid: string) => [
    `chat:thread:t_${sid}`,
    `chat:thread_pair:${sid}:sub`,
    `chat:thread_msgs:t_${sid}`,
    `chat:msg:m0_${sid}`,
    `leave:app:l_${sid}`,
    `leave:student:${sid}:ids`,
    `bus:enrol:${sid}`,
    `bus:request:b_${sid}`,
    `bus:student:${sid}:request-ids`,
    `services:enrol:svc:${sid}`,
    `announce:admin:item:a_${sid}`,
    `announce:admin:student:${sid}`,
    `student:insights:${sid}`,
    `attendance:notify:${sid}:2026-06-02`,
  ];

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'ER-1');
    const asked = await call(env, fx.parentA, 'POST', '/v1/linked-contact/data-requests', {
      student_id: fx.studentId,
      type: 'erasure',
      details: '',
    });
    expect(asked.status).toBe(201);
    requestId = asked.body.id;
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
  });

  it('shows what goes before anything is decided, and changes nothing', async () => {
    records(fx.studentId);
    await call(env, fx.admin, 'POST', '/v1/admin/fees/dues', {
      student_id: fx.studentId,
      title: 'Term 1',
      amount_paise: 50_000,
    });
    const before = JSON.stringify([...env.KV.store].filter(([k]) => !k.startsWith('sess')));
    const { status, body } = await call(env, fx.admin, 'GET', path());
    expect(status).toBe(200);
    expect(body.deletes).toEqual({ messages: 3, leave: 1, bus: 2, services: 1, announcements: 1, cases: 0 });
    expect(body.outstanding_paise).toBe(50_000);
    expect(body.guardians).toEqual(
      expect.arrayContaining([
        { name: 'Parent a', outcome: 'erased' },
        { name: 'Parent b', outcome: 'erased' },
      ]),
    );
    expect(JSON.stringify([...env.KV.store].filter(([k]) => !k.startsWith('sess')))).toBe(before);
  });

  it('is for admins, and only for an open erasure request, with a reply', async () => {
    for (const method of ['GET', 'POST', 'DELETE']) {
      expect((await call(env, fx.parentA, method, path(), method === 'POST' ? { reply: 'x' } : undefined)).status).toBe(403);
    }
    expect((await call(env, fx.admin, 'POST', path(), { reply: ' ' })).status).toBe(422);
    expect((await call(env, fx.admin, 'GET', path('missing'))).status).toBe(404);
    const complaint = await call(env, fx.parentA, 'POST', '/v1/linked-contact/data-requests', {
      student_id: fx.studentId,
      type: 'complaint',
      details: 'x',
    });
    expect((await call(env, fx.admin, 'POST', path(complaint.body.id), { reply: 'x' })).body.error.code).toBe('NOT_ERASURE');
    expect((await schedule()).status).toBe(201);
    expect((await schedule()).body.error.code).toBe('NOT_OPEN');
  });

  it('waits a week, tells the parent, and the office can stop it', async () => {
    records(fx.studentId);
    const { body } = await schedule();
    expect(Math.round((Date.parse(body.erase_on) - Date.now()) / 86_400_000)).toBe(7);
    expect(await row()).toMatchObject({ status: 'open', erase_on: body.erase_on, erasing: false, erased: false });
    const own = (await call(env, fx.parentA, 'GET', '/v1/linked-contact/data-requests')).body.data[0];
    expect(own).toMatchObject({ status: 'open', erase_on: body.erase_on, reply: 'Agreed. Collect the TC first.' });

    // It cannot be closed around the plan.
    const answer = await call(env, fx.admin, 'POST', `${ADMIN}/${requestId}/answer`, { outcome: 'refused', reply: 'x' });
    expect(answer.body.error.code).toBe('NOT_OPEN');

    await runDueErasures(env);
    expect(erasedKeys(fx.studentId).every(has)).toBe(true);

    expect((await call(env, fx.admin, 'DELETE', path())).status).toBe(200);
    expect((await call(env, fx.admin, 'DELETE', path())).body.error.code).toBe('NOT_SCHEDULED');
    await runDueErasures(env, later());
    expect(erasedKeys(fx.studentId).every(has)).toBe(true);
    expect(await row()).toMatchObject({ status: 'open', erase_on: null, reply: null });
  });

  it('a parent can still cancel during the wait', async () => {
    records(fx.studentId);
    await schedule();
    const cancel = await call(env, fx.parentA, 'POST', `/v1/linked-contact/data-requests/${requestId}/cancel`);
    expect(cancel.body.status).toBe('cancelled');
    await runDueErasures(env, later());
    expect(erasedKeys(fx.studentId).every(has)).toBe(true);
    expect(read('erasure:request-ids')).toEqual([]);
  });

  it('stops by itself when the child gets another primary guardian during the wait', async () => {
    records(fx.studentId);
    await schedule();
    const moved = await call(env, fx.admin, 'POST', `/v1/admin/roster/students/${fx.studentId}/reassign-primary`, {
      linked_contact_id: fx.contactIds[1],
      consent_purpose: 'processing',
    });
    expect(moved.status).toBe(200);
    await runDueErasures(env, later());
    expect(erasedKeys(fx.studentId).every(has)).toBe(true);
    expect(await row()).toMatchObject({ status: 'open', erase_on: null });
  });

  it('deletes the child’s records, keeps the register, and leaves a classmate alone', async () => {
    const other = (await addStudent('ER-2', fx.contactIds[1]!)).body.id as string;
    records(fx.studentId);
    records(other);
    put('announce:group-ids', ['g1']);
    put('announce:group:g1', { id: 'g1', name: 'Choir', student_ids: [fx.studentId, other] });
    await schedule();
    await runDueErasures(env, later());

    expect(erasedKeys(fx.studentId).filter(has)).toEqual([]);
    expect(erasedKeys(other).filter((k) => !has(k))).toEqual([]);
    for (const key of ['chat:list:threads', 'leave:all-ids', 'leave:pending-ids', 'bus:active-student-ids', 'bus:all-request-ids', 'announce:admin:list', 'services:service:svc:enrolled-student-ids']) {
      expect(read(key), key).toHaveLength(1);
      expect(JSON.stringify(read(key)), key).toContain(other);
    }
    expect(read('announce:group:g1').student_ids).toEqual([other]);

    expect(read(`roster:student:${fx.studentId}`)).toMatchObject({
      name: 'Anjali Menon',
      admission_no: 'ER-1',
      status: 'inactive',
    });
    expect(has(`attendance:mark:${fx.divisionId}:2026-06-02:${fx.studentId}`)).toBe(true);
    expect(has(`marks:entry:as1:${fx.studentId}`)).toBe(true);

    expect(await row()).toMatchObject({ status: 'done', erased: true, erase_on: null, reply: 'Agreed. Collect the TC first.' });
    const audit = [...env.KV.store].filter(([k, v]) => k.startsWith('audit:') && v.includes('data_request.erased'));
    expect(audit).toHaveLength(1);
    expect(audit[0]![1]).not.toContain('Anjali');

    // Gone from the office's lists, but the kept records still open.
    const listed = (await call(env, fx.admin, 'GET', '/v1/admin/roster/students')).body.items;
    expect(listed.map((s: { id: string }) => s.id)).not.toContain(fx.studentId);
    const profile = await call(env, fx.admin, 'GET', `/v1/admin/roster/students/${fx.studentId}/profile`);
    expect(profile.status).toBe(200);
    expect(profile.body.student.status).toBe('inactive');

    // Old registers still show the child; the class list of today does not.
    const day = (date: string) =>
      call(env, fx.admin, 'GET', `/v1/admin/attendance/divisions/${fx.divisionId}?from=${date}&to=${date}`);
    expect(JSON.stringify((await day('2026-06-02')).body)).toContain(fx.studentId);
    expect(JSON.stringify((await day('2026-06-03')).body)).not.toContain(fx.studentId);
  });

  it('deletes the login and contact details, except for a guardian with another child or a job here', async () => {
    await addStudent('ER-2', fx.contactIds[1]!);
    await schedule();
    await runDueErasures(env, later());

    const [a, b] = fx.contactIds.map((id) => read(`roster:lc:${id}`));
    expect(a).toMatchObject({ display_name: 'Parent a', email: '', phone: null, status: 'inactive' });
    expect(b).toMatchObject({ email: 'privacy.b.ER-1@classsync.school'.toLowerCase(), status: 'active' });
    expect([...env.KV.store].filter(([k, v]) => k.startsWith('user') && /privacy\.a\./i.test(k + v))).toEqual([]);
    const signIn = (who: string) =>
      app.request(
        '/v1/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
          body: JSON.stringify({ identifier: `privacy.${who}.ER-1@classsync.school`, password: PASSWORD }),
        },
        env,
      );
    expect((await signIn('a')).status).toBe(401);
    expect((await signIn('b')).status).toBe(200);
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/data-requests')).status).toBe(401);
    // The parent who stays no longer reaches the erased child.
    const own = (await call(env, fx.parentB, 'GET', '/v1/linked-contact/data-requests')).body;
    expect(own.children.map((s: { student_id: string }) => s.student_id)).not.toContain(fx.studentId);
  });

  it('a guardian who also teaches here keeps the staff account', async () => {
    const userId = read(`roster:lc:${fx.contactIds[0]}`).user_id as string;
    for (const [k, v] of [...env.KV.store]) {
      if (k.startsWith('user') && v.startsWith('{') && JSON.parse(v).id === userId) {
        put(k, { ...JSON.parse(v), roles: ['LinkedContact', 'Teacher'] });
      }
    }
    const preview = (await call(env, fx.admin, 'GET', path())).body;
    expect(preview.guardians).toContainEqual({ name: 'Parent a', outcome: 'staff' });
    await schedule();
    await runDueErasures(env, later());
    expect(read(`user_id:${userId}`).roles).toEqual(['Teacher']);
  });

  it('continues over several runs when there is a lot to delete', async () => {
    records(fx.studentId, 400);
    await schedule();
    await runDueErasures(env, later(), 300);
    expect(await row()).toMatchObject({ status: 'open', erasing: true });
    expect((await call(env, fx.admin, 'DELETE', path())).body.error.code).toBe('NOT_SCHEDULED');
    for (let i = 0; i < 8; i += 1) await runDueErasures(env, later(), 300);
    expect(await row()).toMatchObject({ status: 'done', erased: true });
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('chat:msg:'))).toEqual([]);
    expect(read(`datareq:item:${requestId}`).erasure.deleted).toMatchObject({ messages: 400, leave: 1 });
    expect(read('erasure:request-ids')).toEqual([]);
  });
});
