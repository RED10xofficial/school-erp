import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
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

const TEACHER = '/v1/teacher/diary';
const PARENT = '/v1/linked-contact/diary';
/** A Wednesday. */
const TODAY = '2026-07-01';
const TOMORROW = '2026-07-02';
const at = (time: string, date = TODAY) => setFeesClock(() => Date.parse(`${date}T${time}:00+05:30`));

describe('F55 class diary', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let maths: Auth;
  let science: Auth;
  let mathsId: string;

  const write = (kind: string, date: string, text: string, auth = maths, place = mathsId) =>
    call(env, auth, 'PUT', `${TEACHER}/${place}`, { kind, date, text });
  const read = async (auth = maths, place = mathsId) => (await call(env, auth, 'GET', `${TEACHER}/${place}`)).body;
  const mine = async (auth = fx.parentA) => (await call(env, auth, 'GET', PARENT)).body;
  const home = async () => (await call(env, fx.parentA, 'GET', '/v1/linked-contact/today')).body.bring;
  const outbox = () => JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as { title: string; body: string; data: object }[];
  const phone = () =>
    call(env, fx.parentA, 'PUT', '/v1/linked-contact/notifications/device', { token: 'StandInToken[d-1]', language: 'en' });
  const minute = () => app.scheduled({ cron: '* * * * *' } as ScheduledController, env);

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'DI-1');
    const make = async (path: string, body: object) => {
      const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
      expect(res.status, path).toBe(201);
      return res.body.id as string;
    };
    const place = { class_id: fx.classId, division_id: fx.divisionId };
    const teach = async (name: string, subject: string) => {
      const email = `${name}.di@classsync.school`;
      const teacher_id = await make('teachers', { email, display_name: name, password: PASSWORD });
      const subject_id = await make('subjects', { name: subject });
      const id = await make('teaching-assignments', { teacher_id, ...place, subject_id, starts_on: '2026-01-01' });
      return { id, teacher_id, auth: await login(env, email, 'mobile') };
    };
    ({ id: mathsId, auth: maths } = await teach('maths', 'DI Maths'));
    const second = await teach('science', 'DI Science');
    science = second.auth;
    await make('class-teachers', { teacher_id: second.teacher_id, ...place });
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at('15:00');
  });
  afterEach(() => setFeesClock(null));

  it('a teacher writes what was done, changes it and removes it; both guardians read it', async () => {
    expect((await call(env, maths, 'GET', TEACHER)).body.data).toEqual([
      { id: mathsId, class_name: 'Class DI-1', division_name: 'A', subject_name: 'DI Maths', written_today: false },
    ]);
    expect((await write('taught', TODAY, '  Fractions  ')).status).toBe(200);
    await write('taught', '2026-06-30', 'Decimals');
    expect((await call(env, maths, 'GET', TEACHER)).body.data[0].written_today).toBe(true);
    for (const parent of [fx.parentA, fx.parentB]) {
      expect((await mine(parent)).days).toEqual([
        { date: TODAY, away: false, taught: [{ subject_name: 'DI Maths', text: 'Fractions' }], homework: [] },
        { date: '2026-06-30', away: false, taught: [{ subject_name: 'DI Maths', text: 'Decimals' }], homework: [] },
      ]);
    }
    await write('taught', TODAY, 'Fractions, page 12');
    expect((await read()).taught).toEqual([
      { date: TODAY, text: 'Fractions, page 12' },
      { date: '2026-06-30', text: 'Decimals' },
    ]);
    await write('taught', TODAY, ' ');
    expect((await mine()).days).toHaveLength(1);
  });

  it('the class teacher also writes to the whole class; others do not', async () => {
    const places = (await call(env, science, 'GET', TEACHER)).body.data;
    expect(places.map((p: { id: string; subject_name: string | null }) => [p.id === 'class', p.subject_name])).toEqual([
      [true, null],
      [false, 'DI Science'],
    ]);
    expect((await write('bring', TOMORROW, 'Sports uniform', science, 'class')).status).toBe(200);
    await write('bring', TOMORROW, 'Graph book');
    // Each teacher sees only their own entry.
    expect((await read()).bring).toEqual([{ date: TOMORROW, text: 'Graph book' }]);
    expect((await mine()).bring).toEqual([
      { date: TOMORROW, subject_name: null, text: 'Sports uniform' },
      { date: TOMORROW, subject_name: 'DI Maths', text: 'Graph book' },
    ]);
    for (const [auth, place] of [[maths, 'class'], [science, mathsId]] as const) {
      expect((await write('bring', TOMORROW, 'x', auth, place)).body.error.code).toBe('NOT_ASSIGNED');
      expect((await call(env, auth, 'GET', `${TEACHER}/${place}`)).status).toBe(403);
    }
    expect((await call(env, fx.parentA, 'GET', TEACHER)).status).toBe(403);
    expect((await call(env, maths, 'GET', PARENT)).status).toBe(403);
  });

  it('refuses days that make no sense', async () => {
    const code = async (kind: string, date: string, text = 'x') => (await write(kind, date, text)).body.error?.code;
    expect(await code('taught', TOMORROW)).toBe('BAD_DATE');
    expect(await code('taught', '2026-06-16')).toBe('BAD_DATE');
    expect(await code('taught', '2026-06-17')).toBeUndefined();
    expect(await code('bring', TODAY)).toBe('BAD_DATE');
    expect(await code('bring', '2026-07-16')).toBe('BAD_DATE');
    expect(await code('bring', '2026-07-05')).toBe('NO_SCHOOL');
    expect(await code('bring', '2026-07-04')).toBeUndefined();
    expect(await code('bring', '2026-02-30')).toBe('VALIDATION_ERROR');
    expect(await code('other', TOMORROW)).toBe('VALIDATION_ERROR');
    expect(await code('taught', TODAY, 'x'.repeat(501))).toBe('VALIDATION_ERROR');
  });

  it('suggests the next school day', async () => {
    expect(await read()).toMatchObject({ today: TODAY, first_day: '2026-06-17', last_day: '2026-07-15', next_school_day: TOMORROW });
    at('15:00', '2026-07-03');
    expect((await read()).next_school_day).toBe('2026-07-06');
  });

  it('shows homework on the day it was given, and that the child was away', async () => {
    const real = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    at('15:00', real);
    const due = new Date(Date.parse(real) + 2 * 86_400_000).toISOString().slice(0, 10);
    await call(env, maths, 'POST', `/v1/teacher/homework/${mathsId}`, { title: 'Page 12', details: '', due_on: due });
    const marks = [{ student_id: fx.studentId, status: 'absent' }];
    const register = await call(env, science, 'PUT', '/v1/teacher/attendance', { date: real, marks });
    expect(register.status).toBe(200);
    expect((await mine()).days).toMatchObject([
      { date: real, away: true, taught: [], homework: [{ title: 'Page 12', subject_name: 'DI Maths', due_on: due }] },
    ]);
  });

  it('is on the home page until the morning is over', async () => {
    await write('bring', TOMORROW, 'Atlas');
    const row = { date: TOMORROW, subject_name: 'DI Maths', text: 'Atlas' };
    expect(await home()).toEqual([row]);
    at('08:00', TOMORROW);
    expect(await home()).toEqual([row]);
    at('10:00', TOMORROW);
    expect(await home()).toEqual([]);
    expect((await mine()).bring).toEqual([row]);
  });

  it('alerts the families once, the evening before', async () => {
    await phone();
    await write('bring', TOMORROW, 'Atlas');
    await write('bring', '2026-07-03', 'Paint');
    at('17:59');
    await minute();
    expect(outbox()).toEqual([]);
    at('18:00');
    await minute();
    await minute();
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0]).toMatchObject({ title: 'Class diary', data: { screen: 'diary', student_id: fx.studentId } });
    expect(JSON.stringify(outbox())).not.toMatch(/Atlas|Anjali|Maths/);
    const inbox = await call(env, fx.parentA, 'GET', '/v1/linked-contact/inbox?kind=homework');
    expect(inbox.body.data.map((i: { alert?: string }) => i.alert)).toEqual(['bring']);
    // A correction is only shown in the app; something new later in the evening is told.
    await write('bring', TOMORROW, 'Atlas and pencils');
    await minute();
    expect(outbox()).toHaveLength(1);
    await write('bring', TOMORROW, 'Uniform', science, 'class');
    await minute();
    expect(outbox()).toHaveLength(2);
  });

  it('sends no alert when it was removed again or alerts are off', async () => {
    await phone();
    await write('bring', TOMORROW, 'Atlas');
    await write('bring', TOMORROW, '');
    at('18:00');
    await minute();
    expect(outbox()).toEqual([]);
    await call(env, fx.parentA, 'PUT', '/v1/linked-contact/notifications/preferences', { homework: false });
    await write('bring', TOMORROW, 'Atlas');
    await minute();
    expect(outbox()).toEqual([]);
  });

  it('a child who moved up does not see what the class was told before', async () => {
    await write('taught', '2026-06-29', 'Last year');
    await write('bring', TOMORROW, 'Last year');
    const key = [...env.KV.store.keys()].find((k) => k.endsWith(fx.studentId) && env.KV.store.get(k)!.includes('"admission_no"'))!;
    const student = JSON.parse(env.KV.store.get(key)!);
    const past = { class_id: 'c', division_id: 'd', school_year: '2025-26', class_label: '3 A', until: '9998-12-31', move_id: 'm' };
    env.KV.store.set(key, JSON.stringify({ ...student, past_classes: [past] }));
    expect(await mine()).toMatchObject({ bring: [], days: [] });
    expect(await home()).toEqual([]);
  });
});
