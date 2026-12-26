import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { ERASURE_WAIT_DAYS, runDueErasures } from '../data-requests/erasure';
import { todayIst } from '../fees/fees-store';
import { runRetentionCleanup } from '../retention/cleanup';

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

const TEACHER = '/v1/teacher/homework';
const PARENT = '/v1/linked-contact/homework';
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.parse(todayIst()) + n * DAY).toISOString().slice(0, 10);

describe('F33 daily homework', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let maths: Auth;
  let other: Auth;
  let mathsId: string;
  let scienceId: string;

  const work = (over: object = {}) => ({ title: 'Page 12', details: 'Sums 1 to 5', due_on: inDays(1), ...over });
  const post = (over: object = {}, auth = maths, id = mathsId) => call(env, auth, 'POST', `${TEACHER}/${id}`, work(over));
  const list = async (auth = maths, id = mathsId) => (await call(env, auth, 'GET', `${TEACHER}/${id}`)).body;
  const mine = async (auth = fx.parentA) => (await call(env, auth, 'GET', PARENT)).body.data;
  const mark = (id: string, status: string, auth = fx.parentA) => call(env, auth, 'PUT', `${PARENT}/${id}`, { status });

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'HW-1');
    const make = async (path: string, body: object) => {
      const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
      expect(res.status, path).toBe(201);
      return res.body.id as string;
    };
    const teach = async (name: string, subject: string) => {
      const email = `${name}.hw@classsync.school`;
      const teacher_id = await make('teachers', { email, display_name: name, password: PASSWORD });
      const subject_id = await make('subjects', { name: subject });
      const id = await make('teaching-assignments', {
        teacher_id,
        class_id: fx.classId,
        division_id: fx.divisionId,
        subject_id,
        starts_on: '2026-01-01',
      });
      return { id, auth: await login(env, email, 'mobile') };
    };
    ({ id: mathsId, auth: maths } = await teach('maths', 'HW Maths'));
    ({ id: scienceId, auth: other } = await teach('science', 'HW Science'));
    for (const auth of [fx.parentA, fx.parentB]) {
      const set = await call(env, auth, 'PUT', '/v1/me/active-child', { student_id: fx.studentId });
      expect(set.status).toBe(200);
    }
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
  });

  it('a teacher posts for a class they teach and the parent sees it', async () => {
    const classes = (await call(env, maths, 'GET', TEACHER)).body.data;
    expect(classes).toMatchObject([{ assignment_id: mathsId, subject_name: 'HW Maths' }]);
    const { status, body } = await post();
    expect(status).toBe(201);
    expect(await mine()).toEqual([
      { id: body.id, title: 'Page 12', details: 'Sums 1 to 5', due_on: inDays(1), files: [], subject_name: 'HW Maths', status: null, missed: false, note: null, can_hand_in: false, work: null, comment: null, created_at: expect.any(String) },
    ]);
  });

  it('refuses other teachers, parents, bad text and bad dates', async () => {
    const { id } = (await post()).body;
    expect((await post({}, other)).status).toBe(403);
    expect((await call(env, other, 'GET', `${TEACHER}/${mathsId}`)).status).toBe(403);
    // Same class, but another subject.
    expect((await call(env, other, 'PUT', `${TEACHER}/${scienceId}/${id}`, work())).status).toBe(404);
    expect((await call(env, other, 'DELETE', `${TEACHER}/${scienceId}/${id}`)).status).toBe(404);
    expect((await post({}, fx.parentA)).status).toBe(403);
    expect((await call(env, maths, 'GET', PARENT)).status).toBe(403);
    for (const bad of [
      { title: ' ' },
      { title: 'x'.repeat(121) },
      { due_on: '2026-02-30' },
      { due_on: 'soon' },
      { due_on: inDays(-1) },
      { due_on: inDays(200) },
    ]) {
      expect((await post(bad)).status, JSON.stringify(bad)).toBe(422);
    }
  });

  it('lets the teacher change and remove it', async () => {
    const { id } = (await post()).body;
    const path = `${TEACHER}/${mathsId}/${id}`;
    expect((await call(env, maths, 'PUT', path, work({ title: 'Page 13', due_on: inDays(3) }))).status).toBe(200);
    expect(await mine()).toMatchObject([{ title: 'Page 13', due_on: inDays(3) }]);
    expect((await call(env, maths, 'DELETE', path)).status).toBe(200);
    expect(await mine()).toEqual([]);
    expect((await call(env, maths, 'PUT', path, work())).status).toBe(404);
  });

  it('counts families that have seen or finished it', async () => {
    const { id } = (await post()).body;
    expect(await list()).toMatchObject({ students: 1, data: [{ seen: 0, done: 0 }] });
    expect((await mark(id, 'seen')).status).toBe(200);
    expect(await list()).toMatchObject({ data: [{ seen: 1, done: 0 }] });
    // Either guardian answers for the child.
    await mark(id, 'done', fx.parentB);
    expect(await mine()).toMatchObject([{ status: 'done' }]);
    expect(await list()).toMatchObject({ data: [{ seen: 1, done: 1 }] });
    expect((await mark(id, 'lost')).status).toBe(422);
    expect((await mark('hw_other', 'done')).status).toBe(404);
  });

  it('follows the child’s class, hides old homework, and corrects text after the due date', async () => {
    const { id } = (await post()).body;
    const key = `homework:division:${fx.divisionId}`;
    const due = (days: number) => {
      const item = JSON.parse(env.KV.store.get(`homework:item:${id}`)!);
      env.KV.store.set(`homework:item:${id}`, JSON.stringify({ ...item, due_on: inDays(days) }));
      env.KV.store.set(key, env.KV.store.get(key)!.replace(/"due_on":"[^"]+"/, `"due_on":"${inDays(days)}"`));
    };
    due(-14);
    expect(await mine()).toHaveLength(1);
    const fixed = await call(env, maths, 'PUT', `${TEACHER}/${mathsId}/${id}`, work({ title: 'Page 21', due_on: inDays(-14) }));
    expect(fixed.status).toBe(200);
    due(-15);
    expect(await mine()).toEqual([]);
    expect((await list()).data).toHaveLength(1);
    due(1);
    const student = JSON.parse(env.KV.store.get(`roster:student:${fx.studentId}`)!);
    env.KV.store.set(`roster:student:${fx.studentId}`, JSON.stringify({ ...student, division_id: 'elsewhere' }));
    expect(await mine()).toEqual([]);
    expect((await mark(id, 'done')).status).toBe(404);
  });

  it('is closed to a paused family', async () => {
    const { id } = (await post()).body;
    await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    expect((await call(env, fx.parentB, 'GET', PARENT)).status).toBe(403);
    expect((await mark(id, 'done', fx.parentB)).status).toBe(403);
  });

  it('is deleted after the period the office chose', async () => {
    const { id } = (await post()).body;
    const saved = await call(env, fx.admin, 'PUT', '/v1/admin/privacy/retention', { homework: 12 });
    expect(saved.status).toBe(200);
    await runRetentionCleanup(env, new Date(Date.now() + 300 * DAY));
    expect(env.KV.store.has(`homework:item:${id}`)).toBe(true);
    await runRetentionCleanup(env, new Date(Date.now() + 400 * DAY));
    expect(env.KV.store.has(`homework:item:${id}`)).toBe(false);
    expect(env.KV.store.get(`homework:division:${fx.divisionId}`)).toBe('[]');
  });

  it('erasing a child removes their marks, not the class homework', async () => {
    const { id } = (await post()).body;
    await mark(id, 'done');
    const asked = await call(env, fx.parentA, 'POST', '/v1/linked-contact/data-requests', {
      student_id: fx.studentId,
      type: 'erasure',
      details: '',
    });
    await call(env, fx.admin, 'POST', `/v1/admin/privacy/requests/${asked.body.id}/erasure`, { reply: 'ok' });
    await runDueErasures(env, new Date(Date.now() + (ERASURE_WAIT_DAYS * 24 + 1) * 3_600_000));
    expect(env.KV.store.has(`homework:student:${fx.studentId}`)).toBe(false);
    expect(env.KV.store.has(`homework:item:${id}`)).toBe(true);
  });
});
