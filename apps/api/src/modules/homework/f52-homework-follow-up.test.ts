import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { ERASURE_WAIT_DAYS, runDueErasures } from '../data-requests/erasure';
import { todayIst } from '../fees/fees-store';
import { OUTBOX_KEY } from '../push/sender';

function createMemoryKv() {
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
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

describe('F52 homework follow-up', () => {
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

  const check = (id: string, auth = maths, assignment = mathsId) =>
    call(env, auth, 'GET', `${TEACHER}/${assignment}/${id}/check`);
  const save = (id: string, missed: string[], auth = maths) =>
    call(env, auth, 'PUT', `${TEACHER}/${mathsId}/${id}/check`, { missed });
  const note = (id: string, text: string, auth = fx.parentA) =>
    call(env, auth, 'PUT', `${PARENT}/${id}/note`, { text });
  const today = async () => (await post({ due_on: inDays(0) })).body.id as string;
  const outbox = () => JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as { title: string; body: string; data: object }[];
  const phone = (auth = fx.parentA) =>
    call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', { token: 'StandInToken[hw-1]', language: 'en' });

  it('the teacher marks a child, the family is told once and sees it', async () => {
    await phone();
    const id = await today();
    expect((await check(id)).body).toMatchObject({
      can_check: true,
      checked_at: null,
      children: [{ student_id: fx.studentId, name: 'Anjali Menon', family: null, note: null, missed: false, away: false }],
    });
    expect((await save(id, [fx.studentId])).body).toEqual({ told: 1 });
    expect((await save(id, [fx.studentId])).body).toEqual({ told: 0 });
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0]).toMatchObject({ title: 'Homework', data: { screen: 'homework', student_id: fx.studentId } });
    expect(JSON.stringify(outbox())).not.toMatch(/Anjali|Maths|Page 12/);
    expect(await mine()).toMatchObject([{ id, missed: true }]);
    expect((await list()).data).toMatchObject([{ checked: true, missed: 1 }]);
    const inbox = await call(env, fx.parentA, 'GET', '/v1/linked-contact/inbox?kind=homework');
    expect(inbox.body.data.map((i: { alert?: string }) => i.alert)).toContain('homework_missed');

    // Taken back: only shown in the app.
    expect((await save(id, [])).body).toEqual({ told: 0 });
    expect(await mine()).toMatchObject([{ missed: false }]);
    expect(outbox()).toHaveLength(1);
  });

  it('sends nothing to a parent who turned homework alerts off', async () => {
    await phone();
    const off = await call(env, fx.parentA, 'PUT', '/v1/linked-contact/notifications/preferences', { homework: false });
    expect(off.body.preferences.homework).toBe(false);
    await save(await today(), [fx.studentId]);
    expect(outbox()).toEqual([]);
  });

  it('cannot be marked before the due date, by others, or for a child outside the class', async () => {
    const later = (await post()).body.id;
    expect((await check(later)).body.can_check).toBe(false);
    expect((await save(later, [fx.studentId])).body.error.code).toBe('NOT_DUE');
    const id = await today();
    expect((await save(id, ['st_other'])).body.error.code).toBe('BAD_CHILD');
    expect((await save(id, [fx.studentId], other)).status).toBe(403);
    expect((await save(id, [], fx.parentA)).status).toBe(403);
    expect((await check(id, other)).status).toBe(403);
    expect((await check(id, other, scienceId)).status).toBe(404);
    expect((await call(env, maths, 'PUT', `${TEACHER}/${mathsId}/${id}/check`, {})).status).toBe(422);
    expect(await mine()).toMatchObject([{ missed: false }, { missed: false }]);
  });

  it('shows the teacher who was away on the due date', async () => {
    const id = await today();
    env.KV.store.set(
      `attendance:mark:${fx.divisionId}:${inDays(0)}:${fx.studentId}`,
      JSON.stringify({ student_id: fx.studentId, division_id: fx.divisionId, date: inDays(0), status: 'absent' }),
    );
    expect((await check(id)).body.children).toMatchObject([{ away: true }]);
  });

  it('a guardian writes a note, changes it and removes it', async () => {
    const id = await today();
    expect((await note(id, '  Was ill yesterday ')).body).toEqual({ note: 'Was ill yesterday' });
    // The other guardian of the child sees the same note.
    expect(await mine(fx.parentB)).toMatchObject([{ note: 'Was ill yesterday' }]);
    expect((await check(id)).body.children).toMatchObject([{ note: 'Was ill yesterday' }]);
    expect((await list()).data).toMatchObject([{ notes: 1, seen: 1, done: 0 }]);
    expect((await note(id, 'x'.repeat(301))).status).toBe(422);
    expect((await note('hw_other', 'hello')).status).toBe(404);
    expect((await note(id, 'hello', maths)).status).toBe(403);
    await note(id, '');
    expect(await mine()).toMatchObject([{ note: null }]);
    expect((await list()).data).toMatchObject([{ notes: 0 }]);
  });

  it('correcting the text keeps who had not done it', async () => {
    const id = await today();
    await save(id, [fx.studentId]);
    await call(env, maths, 'PUT', `${TEACHER}/${mathsId}/${id}`, work({ title: 'Page 14', due_on: inDays(0) }));
    expect((await list()).data).toMatchObject([{ title: 'Page 14', checked: true, missed: 1 }]);
  });

  it('moving it to a later day takes the marks back', async () => {
    const id = await today();
    await save(id, [fx.studentId]);
    await call(env, maths, 'PUT', `${TEACHER}/${mathsId}/${id}`, work({ due_on: inDays(2) }));
    expect((await list()).data).toMatchObject([{ checked: false, missed: 0 }]);
    expect(await mine()).toMatchObject([{ missed: false }]);
  });

  it('gives the class teacher an overview of all subjects', async () => {
    const path = '/v1/teacher/homework-overview';
    expect((await call(env, maths, 'GET', path)).status).toBe(403);
    expect((await call(env, maths, 'GET', TEACHER)).body.class_teacher).toBe(false);
    const teachers = (await call(env, fx.admin, 'GET', '/v1/admin/roster/teachers')).body;
    const rows = (teachers.data ?? teachers.items ?? teachers) as { id: string; display_name: string }[];
    const set = await call(env, fx.admin, 'POST', '/v1/admin/roster/class-teachers', {
      teacher_id: rows.find((t) => t.display_name === 'maths')!.id,
      class_id: fx.classId,
      division_id: fx.divisionId,
    });
    expect(set.status).toBeLessThan(300);
    expect((await call(env, maths, 'GET', TEACHER)).body.class_teacher).toBe(true);

    const first = await today();
    await save(first, [fx.studentId]);
    await save(await today(), []);
    const science = (await post({ due_on: inDays(0) }, other, scienceId)).body.id;
    await call(env, other, 'PUT', `${TEACHER}/${scienceId}/${science}/check`, { missed: [fx.studentId] });
    await today(); // Not looked at yet, so it does not count.
    expect((await call(env, maths, 'GET', path)).body).toMatchObject({
      checked: 3,
      children: [{ name: 'Anjali Menon', checked: 3, missed: 2, subjects: [{ name: 'HW Maths', count: 1 }, { name: 'HW Science', count: 1 }] }],
    });
    // Homework that was removed no longer counts.
    await call(env, maths, 'DELETE', `${TEACHER}/${mathsId}/${first}`);
    expect((await call(env, maths, 'GET', path)).body.children).toMatchObject([{ missed: 1 }]);
  });

  it('erasing a child removes its marks and notes', async () => {
    const id = await today();
    await save(id, [fx.studentId]);
    await note(id, 'Was ill');
    const kept = () => [...env.KV.store.keys()].filter((k) => k.startsWith('homework:follow:'));
    expect(kept()).toHaveLength(2);
    const asked = await call(env, fx.parentA, 'POST', '/v1/linked-contact/data-requests', {
      student_id: fx.studentId,
      type: 'erasure',
      details: '',
    });
    await call(env, fx.admin, 'POST', `/v1/admin/privacy/requests/${asked.body.id}/erasure`, { reply: 'ok' });
    await runDueErasures(env, new Date(Date.now() + (ERASURE_WAIT_DAYS * 24 + 1) * 3_600_000));
    expect(kept()).toEqual([]);
  });
});
