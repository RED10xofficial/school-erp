import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';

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

const ADMIN = '/v1/admin/timetable';
const TEACHER = '/v1/teacher/timetable';
const PARENT = '/v1/linked-contact/timetable';
const PERIODS = [
  { start: '09:00', end: '09:45' },
  { start: '10:00', end: '10:45' },
];

describe('F34 class timetable', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let anu: { id: string; auth: Auth };
  let biju: { id: string; auth: Auth };
  let maths: string;
  let science: string;
  let otherDivision: string;
  let p1: string;
  let p2: string;

  const put = (slots: object[], division = fx.divisionId, auth = fx.admin) =>
    call(env, auth, 'PUT', `${ADMIN}/${division}`, { slots });
  const slot = (day: number, period_id: string, subject_id: string) => ({ day, period_id, subject_id });
  const settings = (body: unknown, auth = fx.admin) => call(env, auth, 'PUT', ADMIN, body);
  const get = async (auth: Auth, path: string) => (await call(env, auth, 'GET', path)).body;

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'TT-1');
    const make = async (path: string, body: object) => {
      const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
      expect(res.status, path).toBe(201);
      return res.body.id as string;
    };
    const teacher = async (name: string) => {
      const email = `${name}.tt@classsync.school`;
      const id = await make('teachers', { email, display_name: name, password: PASSWORD });
      return { id, auth: await login(env, email, 'mobile') };
    };
    const teach = (teacher_id: string, division_id: string, subject_id: string) =>
      make('teaching-assignments', { teacher_id, class_id: fx.classId, division_id, subject_id, starts_on: '2026-01-01' });
    anu = await teacher('Anu');
    biju = await teacher('Biju');
    maths = await make('subjects', { name: 'TT Maths' });
    science = await make('subjects', { name: 'TT Science' });
    otherDivision = await make(`classes/${fx.classId}/divisions`, { name: 'Z' });
    await teach(anu.id, fx.divisionId, maths);
    await teach(biju.id, fx.divisionId, science);
    await teach(anu.id, otherDivision, science);
    await call(env, fx.parentA, 'PUT', '/v1/me/active-child', { student_id: fx.studentId });
    await call(env, fx.parentB, 'PUT', '/v1/me/active-child', { student_id: fx.studentId });
    const saved = await settings({ days: [5, 1], periods: PERIODS });
    expect(saved.status).toBe(200);
    expect(saved.body.days).toEqual([1, 5]);
    [p1, p2] = saved.body.periods.map((p: { id: string }) => p.id);
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
  });
  afterEach(() => setFeesClock(null));

  it('the office fills in a class and the parent sees it in order, with teachers', async () => {
    expect((await put([slot(5, p1, maths), slot(1, p2, science), slot(1, p1, maths)])).status).toBe(200);
    const view = await get(fx.parentA, PARENT);
    expect(view.days).toEqual([1, 5]);
    expect(view.lessons.map((l: Record<string, unknown>) => [l.day, l.start, l.end, l.subject_name, l.teacher_name])).toEqual([
      [1, '09:00', '09:45', 'TT Maths', 'Anu'],
      [1, '10:00', '10:45', 'TT Science', 'Biju'],
      [5, '09:00', '09:45', 'TT Maths', 'Anu'],
    ]);
  });

  it('a teacher sees only their own lessons, from every class', async () => {
    await put([slot(1, p1, maths), slot(1, p2, science)]);
    await put([slot(5, p1, science)], otherDivision);
    const own = (await get(anu.auth, TEACHER)).lessons;
    expect(own.map((l: Record<string, unknown>) => [l.day, l.subject_name, l.division_name === 'Z'])).toEqual([
      [1, 'TT Maths', false],
      [5, 'TT Science', true],
    ]);
    expect((await get(biju.auth, TEACHER)).lessons).toHaveLength(1);
  });

  it('tells the office when a teacher is busy in another class', async () => {
    await put([slot(1, p1, science)], otherDivision);
    const view = await get(fx.admin, `${ADMIN}/${fx.divisionId}`);
    // Anu teaches science there and maths here; Biju teaches science here and is free.
    expect(view.busy).toEqual([
      { day: 1, period_id: p1, subject_id: maths, teacher_name: 'Anu', class_label: expect.stringMatching(/ Z$/) },
    ]);
    // A warning, not a block.
    expect((await put([slot(1, p1, maths)])).status).toBe(200);
  });

  it('follows a handover without touching the timetable', async () => {
    await put([slot(1, p1, maths)]);
    const done = await call(env, fx.admin, 'POST', `/v1/admin/roster/teachers/${anu.id}/handover`, {
      to_teacher_id: biju.id,
    });
    expect(done.status).toBe(200);
    expect((await get(fx.parentA, PARENT)).lessons[0].teacher_name).toBe('Biju');
    expect((await get(anu.auth, TEACHER)).lessons).toEqual([]);
    expect((await get(biju.auth, TEACHER)).lessons).toHaveLength(1);
  });

  it('keeps lessons when a period moves, and drops them with a removed period or day', async () => {
    await put([slot(1, p1, maths), slot(1, p2, science), slot(5, p1, maths)]);
    await settings({ days: [1], periods: [{ id: p1, start: '08:30', end: '09:15' }, PERIODS[1]] });
    const { lessons } = await get(fx.parentA, PARENT);
    expect(lessons.map((l: Record<string, unknown>) => [l.day, l.start])).toEqual([[1, '08:30']]);
  });

  it('keeps a subject without a teacher until the office replaces it', async () => {
    await put([slot(1, p1, maths)]);
    const rows = (await get(fx.admin, '/v1/admin/roster/teaching-assignments')).items;
    const row = rows.find((a: Record<string, string>) => a.subject_id === maths);
    await call(env, fx.admin, 'DELETE', `/v1/admin/roster/teaching-assignments/${row.id}`);
    expect((await get(fx.parentA, PARENT)).lessons[0].teacher_name).toBeNull();
    const view = await get(fx.admin, `${ADMIN}/${fx.divisionId}`);
    expect(view.subjects.find((s: { id: string }) => s.id === maths).teachers).toEqual([]);
    expect((await put(view.slots)).status).toBe(200);
    await put([]);
    expect((await put([slot(1, p1, maths)])).status).toBe(422);
  });

  it('refuses bad times, days and lessons', async () => {
    for (const bad of [
      { days: [], periods: PERIODS },
      { days: [1, 1], periods: PERIODS },
      { days: [8], periods: PERIODS },
      { days: [1], periods: [{ start: '9:00', end: '10:00' }] },
      { days: [1], periods: [{ start: '10:00', end: '09:00' }] },
      { days: [1], periods: [PERIODS[0], { start: '09:30', end: '10:30' }] },
      null,
    ]) {
      expect((await settings(bad)).status, JSON.stringify(bad)).toBe(422);
    }
    for (const bad of [
      [slot(2, p1, maths)],
      [slot(1, 'nope', maths)],
      [slot(1, p1, 'nope')],
      [slot(1, p1, maths), slot(1, p1, science)],
    ]) {
      expect((await put(bad)).status, JSON.stringify(bad)).toBe(422);
    }
    expect((await put([], 'nope')).status).toBe(404);
  });

  it('is changed only by the office and closed to a paused family', async () => {
    expect((await settings({ days: [1], periods: [] }, anu.auth)).status).toBe(403);
    expect((await put([], fx.divisionId, anu.auth)).status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', `${ADMIN}/${fx.divisionId}`)).status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', TEACHER)).status).toBe(403);
    await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    expect((await call(env, fx.parentB, 'GET', PARENT)).status).toBe(403);
  });

  it('the teacher home lists today’s real lessons, by the date in India', async () => {
    await put([slot(1, p1, maths), slot(1, p2, science), slot(5, p2, maths)]);
    const schedule = async () => (await get(anu.auth, '/v1/teacher/dashboard')).schedule;
    // Sunday evening in UTC is already Monday in India.
    setFeesClock(() => Date.parse('2026-12-27T20:00:00Z'));
    const monday = await schedule();
    setFeesClock(() => Date.parse('2026-12-29T06:00:00Z'));
    const tuesday = await schedule();
    expect(monday).toEqual([
      { time: '09:00', subject_name: 'TT Maths', class_label: expect.any(String) },
    ]);
    expect(tuesday).toEqual([]);
  });
});
