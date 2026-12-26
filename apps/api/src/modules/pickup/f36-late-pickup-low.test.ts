import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OpBudget } from '../retention/expire';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { eraseStudentPickups, purgePickups } from './pickup-store';

function createMemoryKv() {
  // F45 — alerts must not wait because the tests run at night or on a Sunday.
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
  const metadata = new Map<string, unknown>();
  return {
    store,
    metadata,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { metadata?: unknown }) {
      store.set(key, value);
      metadata.set(key, opts?.metadata);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: metadata.get(name) })), list_complete: true };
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

const PARENT = '/v1/linked-contact/pickups';
const ADMIN = '/v1/admin/pickups';
const LOW = '/v1/admin/attendance/low';
const TODAY = '2026-06-30';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

let base: { store: Map<string, string>; metadata: Map<string, unknown> };
let env: TestEnv;
let fx: Fixture;
let teacher: Auth;
let otherTeacher: Auth;
let classmate: string;

beforeAll(async () => {
  env = createEnv();
  fx = await seed(env, 'LP-1');
  const make = async (path: string, body: object) => {
    const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
    expect(res.status, path).toBeLessThan(300);
    return res.body.id as string;
  };
  const logins: Auth[] = [];
  for (const [name, division_id] of [
    ['anu', fx.divisionId],
    ['biju', await make(`classes/${fx.classId}/divisions`, { name: 'Z' })],
  ]) {
    const email = `${name}.lp@classsync.school`;
    const teacher_id = await make('teachers', { email, display_name: name, password: PASSWORD });
    await make('class-teachers', { teacher_id, class_id: fx.classId, division_id });
    logins.push(await login(env, email!, 'mobile'));
  }
  [teacher, otherTeacher] = logins as [Auth, Auth];
  classmate = await make('students', {
    name: 'Rahul Das', admission_no: 'LP-2', class_id: fx.classId, division_id: fx.divisionId,
    primary_guardian: { linked_contact_id: fx.contactIds[1] },
  });
  for (const student of [fx.studentId, classmate]) {
    const key = `roster:student:${student}`;
    env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), admitted_on: '2020-06-01' }));
  }
  base = { store: new Map(env.KV.store), metadata: new Map(env.KV.metadata) };
}, 30_000);

beforeEach(() => {
  const kv = createMemoryKv();
  for (const [k, v] of base.store) kv.store.set(k, v);
  for (const [k, v] of base.metadata) kv.metadata.set(k, v);
  env = createEnv('dev', kv);
  at(`${TODAY}T10:00`);
});
afterEach(() => setFeesClock(null));

/** Texts sent to phones since the last call. */
function take(): string[] {
  const sent = JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
  env.KV.store.delete(OUTBOX_KEY);
  return sent.map((m) => `${m.to} ${m.body}`);
}
async function registerPhone(auth: Auth, id: string) {
  const res = await call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', {
    token: `StandInToken[${id}]`, language: 'en',
  });
  expect(res.status).toBe(200);
}

describe('F36 late arrival', () => {
  const save = (marks: object[], date = TODAY) =>
    call(env, teacher, 'PUT', '/v1/teacher/attendance', { date, marks });
  const correct = (body: object) =>
    call(env, teacher, 'PATCH', `/v1/teacher/attendance/${fx.studentId}`, { date: TODAY, ...body });
  const office = (body: object) =>
    call(env, fx.admin, 'POST', '/v1/admin/attendance/override', {
      student_id: fx.studentId, division_id: fx.divisionId, date: TODAY, ...body,
    });
  const sheetRow = async () =>
    (await call(env, teacher, 'GET', `/v1/teacher/attendance?date=${TODAY}`)).body.students.find(
      (s: { student_id: string }) => s.student_id === fx.studentId,
    );

  it('shows the time to the teacher, the office and the parent, and still counts as present', async () => {
    const saved = await save([
      { student_id: fx.studentId, status: 'present', late_at: '09:40' },
      { student_id: classmate, status: 'present' },
    ]);
    expect(saved.status).toBe(200);
    expect(await sheetRow()).toMatchObject({ status: 'present', late_at: '09:40' });
    const day = await call(env, fx.admin, 'GET', `/v1/admin/attendance?date=${TODAY}&division_id=${fx.divisionId}`);
    expect(day.body.students.map((s: { late_at: string }) => s.late_at).sort()).toEqual(['09:40', null]);
    const month = await call(env, fx.parentA, 'GET', '/v1/linked-contact/attendance?month=2026-06');
    expect(month.body.items.at(-1)).toMatchObject({ date: TODAY, status: 'present', late_at: '09:40' });
  });

  it('keeps the time when an older app saves the register again, and drops it with the status', async () => {
    await office({ status: 'present', late_at: '09:40' });
    await save([{ student_id: fx.studentId, status: 'present' }]);
    expect((await sheetRow()).late_at).toBe('09:40');
    expect((await correct({ status: 'present', late_at: null })).body.late_at).toBeNull();
    await correct({ status: 'present', late_at: '09:50' });
    await correct({ status: 'absent', late_at: '09:50' });
    await correct({ status: 'present' });
    expect((await sheetRow()).late_at).toBeNull();
  });

  it('refuses a time that has not come yet, and a wrong time', async () => {
    for (const res of [
      await office({ status: 'present', late_at: '10:01' }),
      await correct({ status: 'present', late_at: '10:01' }),
      await save([{ student_id: fx.studentId, status: 'present', late_at: '10:01' }]),
    ]) {
      expect(res.status).toBe(422);
      expect(code(res)).toBe('LATE_FUTURE');
    }
    expect((await office({ status: 'present', late_at: '25:00' })).status).toBe(400);
    expect((await sheetRow()).status).toBe('unmarked');
    expect((await office({ status: 'present', late_at: '10:00' })).status).toBe(200);
  });

  it('tells the parents once, in place of the absence correction', async () => {
    await registerPhone(fx.parentA, 'a');
    await office({ status: 'absent' });
    expect(take()).toEqual([expect.stringContaining('marked absent')]);
    await office({ status: 'present', late_at: '09:55' });
    expect(take()).toEqual([expect.stringContaining('marked late')]);
    await office({ status: 'present', late_at: '09:50' });
    expect(take()).toEqual([]);
  });
});

describe('F36 early pickup', () => {
  const ask = (auth = fx.parentA, body: object = {}) =>
    call(env, auth, 'POST', PARENT, { date: TODAY, time: '13:30', reason: 'Dentist', ...body });
  const asked = async (body: object = {}) => {
    const res = await ask(fx.parentA, body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.id as string;
  };
  const act = (id: string, action: string, body: object = {}) =>
    call(env, fx.admin, 'POST', `${ADMIN}/${id}/${action}`, body);
  const collect = () =>
    call(env, fx.admin, 'POST', `/v1/admin/collectors/${fx.studentId}/collected`, { kind: 'guardian', id: fx.contactIds[0] });
  const mine = async (auth = fx.parentA) => (await call(env, auth, 'GET', PARENT)).body;
  const office = async (view = 'upcoming') => (await call(env, fx.admin, 'GET', `${ADMIN}?view=${view}`)).body.data;
  const setPickup = async (can_pickup: boolean) => {
    const res = await call(env, fx.admin, 'PATCH', `/v1/admin/roster/student-links/${fx.primaryLinkId}`, { can_pickup });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };
  const classList = async (auth = teacher) => (await call(env, auth, 'GET', '/v1/teacher/pickups')).body.data;

  it('goes from request to approval to collected', async () => {
    const id = await asked();
    expect((await mine()).data).toMatchObject([{ id, status: 'pending', can_cancel: true, reason: 'Dentist' }]);
    expect(await office()).toMatchObject([
      { id, student_name: 'Anjali Menon', class_label: 'Class LP-1 A', guardian_name: 'Parent a', allowed: true, today: true },
    ]);
    expect(await classList()).toEqual([]);

    expect((await act(id, 'approve')).status).toBe(200);
    expect(await classList()).toMatchObject([{ student_name: 'Anjali Menon', guardian_name: 'Parent a', time: '13:30', collected_at: null }]);
    expect(await classList(otherTeacher)).toEqual([]);

    at(`${TODAY}T13:35`);
    expect((await collect()).status).toBe(200);
    expect((await mine()).data[0]).toMatchObject({ status: 'collected', collected_at: '13:35', can_cancel: false });
    expect(code(await act(id, 'decline'))).toBe('CLOSED');
  });

  it('only lets a guardian with the permission ask, and checks it again at each step', async () => {
    expect(await mine(fx.parentB)).toMatchObject({ allowed: false, data: [] });
    expect(code(await ask(fx.parentB))).toBe('NOT_ALLOWED');

    const id = await asked();
    await setPickup(false);
    expect((await office())[0].allowed).toBe(false);
    expect(code(await act(id, 'approve'))).toBe('NOT_ALLOWED');
    await setPickup(true);
    await act(id, 'approve');
    await setPickup(false);
    expect(await classList()).toEqual([]);
    expect(code(await collect())).toBe('NOT_ALLOWED');
    expect((await act(id, 'decline', { note: 'Please call us' })).status).toBe(200);
    expect((await mine()).data[0]).toMatchObject({ status: 'declined', note: 'Please call us' });
  });

  it('shows another guardian that the child leaves early, without who or why', async () => {
    const id = await asked();
    await act(id, 'decline', { note: 'Exam today' });
    const seen = await mine(fx.parentB);
    expect(seen.data).toMatchObject([{ id, mine: false, reason: '', note: '', can_cancel: false }]);
    expect(JSON.stringify(seen)).not.toMatch(/Parent a|Dentist|Exam/);
    expect((await call(env, fx.parentB, 'DELETE', `${PARENT}/${id}`)).status).toBe(404);
  });

  it('refuses past and far days, a second request for a day, and bad input', async () => {
    expect(code(await ask(fx.parentA, { time: '10:00' }))).toBe('BAD_DATE');
    expect(code(await ask(fx.parentA, { date: '2026-06-29' }))).toBe('BAD_DATE');
    expect(code(await ask(fx.parentA, { date: '2026-07-31' }))).toBe('BAD_DATE');
    for (const bad of [{ date: '2026-02-30' }, { time: '9:00' }, { reason: '  ' }]) {
      expect((await ask(fx.parentA, bad)).status).toBe(422);
    }
    const results = await Promise.all([ask(), ask()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    await asked({ date: '2026-07-30' });
  });

  it('alerts only the guardian who asked, when the office answers', async () => {
    await registerPhone(fx.parentA, 'a');
    await registerPhone(fx.parentB, 'b');
    const id = await asked();
    expect(take()).toEqual([]);
    await act(id, 'approve');
    expect(take()).toEqual(['StandInToken[a] The school has answered your early pickup request. Open the app to read it.']);
    await collect();
    expect(take()).toHaveLength(2); // F53: both guardians hear that the child has left.
  });

  it('can be cancelled after approval, and then asked again', async () => {
    const id = await asked();
    await act(id, 'approve');
    expect((await call(env, fx.parentA, 'DELETE', `${PARENT}/${id}`)).status).toBe(200);
    expect(await classList()).toEqual([]);
    await asked();
  });

  it('moves to the past list afterwards', async () => {
    const id = await asked({ date: '2026-07-01' });
    await act(id, 'approve');
    at('2026-07-02T09:00');
    expect(await office()).toEqual([]);
    expect(await office('past')).toMatchObject([{ id, status: 'approved', over: true }]);
    expect((await mine()).data[0]).toMatchObject({ over: true, can_cancel: false });
  });

  it('keeps each role to its own routes', async () => {
    expect((await call(env, fx.parentA, 'GET', ADMIN)).status).toBe(403);
    expect((await call(env, teacher, 'GET', ADMIN)).status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', '/v1/teacher/pickups')).status).toBe(403);
    expect((await call(env, {}, 'GET', PARENT)).status).toBe(401);
    expect((await call(env, teacher, 'PUT', LOW, { limit: 75 })).status).toBe(403);
  });

  it('is deleted by the clean-up and with the child', async () => {
    const first = await asked();
    const second = await asked({ date: '2026-07-10' });
    expect(await purgePickups(env.KV, '2026-07-05T00:00:00.000Z', new OpBudget(100))).toEqual({ deleted: 1, complete: true });
    expect((await mine()).data.map((p: { id: string }) => p.id)).toEqual([second]);
    expect(await eraseStudentPickups(env.KV, fx.studentId, new OpBudget(3))).toEqual({ deleted: 0, complete: false });
    expect(await eraseStudentPickups(env.KV, fx.studentId, new OpBudget(100))).toEqual({ deleted: 1, complete: true });
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('pickup:'))).toEqual([]);
    expect(first).not.toBe(second);
  });
});

describe('F36 low attendance', () => {
  const day = (n: number) => `2026-06-${String(n).padStart(2, '0')}`;
  /** Marks days 1..total; the first `absent` of them as absent. */
  const mark = async (studentId: string, total: number, absent: number) => {
    for (let n = 1; n <= total; n += 1) {
      const res = await call(env, fx.admin, 'POST', '/v1/admin/attendance/override', {
        student_id: studentId, division_id: fx.divisionId, date: day(n), status: n <= absent ? 'absent' : 'present',
      });
      expect(res.status).toBe(200);
    }
  };
  const setLimit = (limit: unknown) => call(env, fx.admin, 'PUT', LOW, { limit });
  const parentSees = async () => (await call(env, fx.parentA, 'GET', '/v1/linked-contact/attendance/low')).body.low;

  it('is off until the office sets a limit', async () => {
    await mark(fx.studentId, 12, 12);
    expect((await call(env, fx.admin, 'GET', LOW)).body).toMatchObject({ limit: null, since: '2026-06-01', students: [] });
    expect(await parentSees()).toBeNull();
    for (const bad of [0, 101, 74.5, '75']) expect((await setLimit(bad)).status).toBe(422);
  });

  it('flags a child below the limit to the office, the class teacher and the parents', async () => {
    await mark(fx.studentId, 12, 4); // 66.7%
    await mark(classmate, 12, 3); // exactly 75%
    const flagged = { present: 8, marked: 12, percent: 67 };
    expect((await setLimit(75)).body.students).toEqual([
      expect.objectContaining({ student_id: fx.studentId, admission_no: 'LP-1', class_name: 'Class LP-1', ...flagged }),
    ]);
    const classView = await call(env, teacher, 'GET', '/v1/teacher/attendance/low');
    expect(classView.body.students).toEqual([{ student_id: fx.studentId, ...flagged }]);
    expect((await call(env, otherTeacher, 'GET', '/v1/teacher/attendance/low')).body.students).toEqual([]);
    expect(await parentSees()).toEqual({ ...flagged, limit: 75, since: '2026-06-01' });
    const attention = async () => (await call(env, teacher, 'GET', '/v1/teacher/dashboard')).body.students_attention;
    expect(await attention()).toEqual([
      expect.objectContaining({ student_id: fx.studentId, issue: 'attendance_concern' }),
    ]);
    // 66.7% is below 67%, and must not be shown as 67%.
    expect((await setLimit(67)).body.students[0].percent).toBe(66);
    await setLimit(null);
    expect(await parentSees()).toBeNull();
    expect(await attention()).toEqual([]);
  });

  it('waits for ten marked days, and leaves out coming leave and last year', async () => {
    await setLimit(75);
    await mark(fx.studentId, 9, 9);
    const put = (date: string, status: string) => {
      // Saved before F36: no list metadata.
      env.KV.store.set(`attendance:mark:${fx.divisionId}:${date}:${fx.studentId}`, JSON.stringify({ status }));
    };
    put('2026-05-29', 'absent');
    put('2026-07-01', 'leave');
    expect(await parentSees()).toBeNull();
    put('2026-06-10', 'present');
    expect(await parentSees()).toMatchObject({ present: 1, marked: 10, percent: 10 });
  });
});
