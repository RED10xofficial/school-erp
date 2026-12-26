import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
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

const OFFICE = '/v1/admin/staff-leave';
const PLAN = '/v1/admin/substitutes';
const OWN = '/v1/teacher/staff-leave';
const COVERS = '/v1/teacher/covers';
const SHEET = '/v1/teacher/attendance';
/** A Monday, 11:30 in India. */
const MON = '2026-12-28';
const TUE = '2026-12-29';
const at = (time: string) => setFeesClock(() => Date.parse(time));

type Person = { id: string; auth: Auth };
type Item = { key: string; kind: string; substitute_id: string | null; clash: boolean; options: { teacher_id: string }[] };

describe('F40 staff leave and substitutes', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  /** Class teacher of A, teaches maths there. */
  let anu: Person;
  /** Teaches science in A. */
  let biju: Person;
  /** Teaches science in Z. */
  let chitra: Person;
  /** Has no lessons. */
  let dev: Person;
  let otherDivision: string;

  const code = (res: { body: { error?: { code: string } } | null }) => res.body?.error?.code;
  const leave = (over: object = {}) => ({ type: 'casual', start: MON, end: MON, reason: 'Family function', ...over });
  const apply = (over: object = {}, who = anu) => call(env, who.auth, 'POST', OWN, leave(over));
  const record = (over: object = {}, who = anu) =>
    call(env, fx.admin, 'POST', OFFICE, { teacher_id: who.id, ...leave(over) });
  const decide = (id: string, approve = true, note = '') =>
    call(env, fx.admin, 'POST', `${OFFICE}/${id}/decide`, { approve, note });
  const own = async (who = anu) => (await call(env, who.auth, 'GET', OWN)).body;
  const plan = async (date = MON) => (await call(env, fx.admin, 'GET', `${PLAN}?date=${date}`)).body;
  const pick = (key: string, teacher_id: string | null, date = MON) =>
    call(env, fx.admin, 'PUT', PLAN, { date, key, teacher_id });
  const covers = async (who: Person) => (await call(env, who.auth, 'GET', COVERS)).body.data;
  const item = (items: Item[], kind: string) => items.find((i) => i.kind === kind)!;
  const changes = async () => (await call(env, fx.parentA, 'GET', '/v1/linked-contact/timetable')).body.changes;

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'SL-1');
    const make = async (path: string, body: object) => {
      const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
      expect(res.status, path).toBe(201);
      return res.body.id as string;
    };
    const teacher = async (name: string): Promise<Person> => {
      const email = `${name}.sl@classsync.school`;
      const id = await make('teachers', { email, display_name: name, password: PASSWORD });
      const auth = await login(env, email, 'mobile');
      await call(env, auth, 'POST', '/v1/mode', { mode: 'Teacher' });
      return { id, auth };
    };
    const teach = (who: Person, division_id: string, subject_id: string) =>
      make('teaching-assignments', { teacher_id: who.id, class_id: fx.classId, division_id, subject_id, starts_on: '2026-01-01' });
    [anu, biju, chitra, dev] = [await teacher('Anu'), await teacher('Biju'), await teacher('Chitra'), await teacher('Dev')];
    const maths = await make('subjects', { name: 'SL Maths' });
    const science = await make('subjects', { name: 'SL Science' });
    otherDivision = await make(`classes/${fx.classId}/divisions`, { name: 'Z' });
    await teach(anu, fx.divisionId, maths);
    await teach(biju, fx.divisionId, science);
    await teach(chitra, otherDivision, science);
    await make('class-teachers', { teacher_id: anu.id, class_id: fx.classId, division_id: fx.divisionId });
    const saved = await call(env, fx.admin, 'PUT', '/v1/admin/timetable', {
      days: [1, 2, 3, 4, 5],
      periods: [
        { start: '09:00', end: '09:45' },
        { start: '10:00', end: '10:45' },
      ],
    });
    const [p1, p2] = saved.body.periods.map((p: { id: string }) => p.id);
    const fill = async (division: string, slots: object[]) =>
      expect((await call(env, fx.admin, 'PUT', `/v1/admin/timetable/${division}`, { slots })).status).toBe(200);
    await fill(fx.divisionId, [
      { day: 1, period_id: p1, subject_id: maths },
      { day: 1, period_id: p2, subject_id: science },
      { day: 2, period_id: p1, subject_id: maths },
    ]);
    await fill(otherDivision, [{ day: 1, period_id: p1, subject_id: science }]);
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at(`${MON}T06:00:00Z`);
  });
  afterEach(() => setFeesClock(null));

  it('a teacher applies, the office answers, and only school days are counted', async () => {
    await call(env, fx.admin, 'PUT', `${OFFICE}/settings`, { casual: 12, sick: 10, other: null });
    const holiday = await call(env, fx.admin, 'POST', '/v1/admin/calendar/events', {
      title: 'New Year', start_date: '2027-01-01', kind: 'holiday', holiday_type: 'government', publish: true,
    });
    expect(holiday.status).toBe(201);
    // Monday to the next Monday: six weekdays without the holiday on Friday, minus the weekend.
    const { body, status } = await apply({ end: '2027-01-04' });
    expect(status).toBe(201);
    expect((await own()).balances[0]).toEqual({ type: 'casual', allowed: 12, taken: 0, waiting: 5 });
    const list = (await call(env, fx.admin, 'GET', OFFICE)).body;
    expect(list.data[0]).toMatchObject({ teacher_name: 'Anu', days: 5, status: 'pending', balance: { allowed: 12, taken: 0 } });
    expect((await decide(body.id, true, 'Get well')).status).toBe(200);
    const after = await own();
    expect(after.balances[0]).toMatchObject({ taken: 5, waiting: 0 });
    expect(after.data[0]).toMatchObject({ status: 'approved', note: 'Get well', days: 5 });
    expect(code(await decide(body.id, false))).toBe('CLOSED');
    expect((await own(biju)).data).toEqual([]);
  });

  it('refuses wrong days, closed days and leave on top of other leave', async () => {
    for (const bad of [
      { end: '2026-12-27' },
      { start: '2026-11-20', end: '2026-11-20' },
      { end: '2027-07-01' },
    ]) {
      expect(code(await apply(bad)), JSON.stringify(bad)).toBe('BAD_DATE');
    }
    expect(code(await apply({ end: '2026-02-30' }))).toBe('VALIDATION_ERROR');
    expect(code(await apply({ type: 'party' }))).toBe('VALIDATION_ERROR');
    expect(code(await apply({ start: '2027-01-02', end: '2027-01-03' }))).toBe('NO_SCHOOL_DAY');
    const first = await apply({ end: TUE });
    expect(code(await apply({ start: TUE, end: TUE }))).toBe('OVERLAP');
    expect(code(await record({ start: TUE, end: TUE }))).toBe('OVERLAP');
    await decide(first.body.id, false);
    expect((await apply({ start: TUE, end: TUE })).status).toBe(201);
  });

  it('a teacher can take back leave until it starts, and never someone else’s', async () => {
    const waiting = (await apply()).body.id;
    expect(code(await call(env, biju.auth, 'POST', `${OWN}/${waiting}/withdraw`))).toBe('NOT_FOUND');
    expect((await call(env, anu.auth, 'POST', `${OWN}/${waiting}/withdraw`)).status).toBe(200);
    const today = (await record()).body.id;
    expect(code(await call(env, anu.auth, 'POST', `${OWN}/${today}/withdraw`))).toBe('CLOSED');
    const tomorrow = (await record({ start: TUE, end: TUE })).body.id;
    expect((await call(env, anu.auth, 'POST', `${OWN}/${tomorrow}/withdraw`)).status).toBe(200);
  });

  it('lists the lessons and the attendance to cover, with teachers who are free', async () => {
    expect((await plan()).items).toEqual([]);
    await apply();
    expect((await plan()).items, 'waiting leave').toEqual([]);

    await record({ start: MON, end: TUE }, biju);
    const { items, away } = await plan();
    expect(away).toEqual([{ teacher_id: biju.id, name: 'Biju', end: TUE }]);
    expect(items).toHaveLength(1);
    // Everyone else is free in the second period; Anu knows the class, but has more lessons.
    expect(items[0].options.map((o: { name: string }) => o.name).slice(0, 3)).toEqual(['Anu', 'Dev', 'Chitra']);
    expect((await plan(TUE)).items).toEqual([]);
    expect((await plan('2027-01-02')).school_day).toBe(false);
  });

  it('a substitute must be at school and free, and takes one class at a time', async () => {
    await record();
    await record({}, chitra);
    const { items } = await plan();
    const mine = items.filter((i: Item) => i.kind === 'lesson');
    expect(mine).toHaveLength(2);
    for (const wrong of [anu, chitra]) expect(code(await pick(mine[0].key, wrong.id))).toBe('NOT_FREE');
    expect((await pick(mine[0].key, biju.id)).status).toBe(200);
    expect(code(await pick(mine[1].key, biju.id))).toBe('NOT_FREE');
    expect((await pick(mine[1].key, dev.id)).status).toBe(200);
    expect((await pick(mine[0].key, null)).body.items.filter((i: Item) => i.substitute_id)).toHaveLength(1);
    expect(code(await pick('nope', dev.id))).toBe('NOT_FOUND');
    expect(code(await pick(mine[0].key, dev.id, '2026-12-24'))).toBe('CLOSED');
  });

  it('tells the substitute and the families, without the reason', async () => {
    await record({ type: 'sick', reason: 'Surgery', end: TUE });
    expect(await changes()).toEqual([]);
    const tuesday = item((await plan(TUE)).items, 'lesson');
    await pick(tuesday.key, dev.id, TUE);
    expect(await covers(dev)).toEqual([
      expect.objectContaining({ date: TUE, start: '09:00', subject_name: 'SL Maths', absent_name: 'Anu' }),
    ]);
    expect(await covers(biju)).toEqual([]);
    expect(await changes()).toEqual([
      { date: TUE, start: '09:00', end: '09:45', subject_name: 'SL Maths', teacher_name: 'Anu', substitute_name: 'Dev' },
    ]);
    for (const seen of [await covers(dev), await changes()]) expect(JSON.stringify(seen)).not.toMatch(/surgery|sick/i);
  });

  it('opens the class only on the day, and only to its substitute', async () => {
    const klass = (who: Person, division = fx.divisionId) => call(env, who.auth, 'GET', `${COVERS}/${division}`);
    await record({ end: TUE });
    await pick(item((await plan(TUE)).items, 'lesson').key, dev.id, TUE);
    expect(code(await klass(dev)), 'the day before').toBe('NOT_COVERING');
    at(`${TUE}T06:00:00Z`);
    const open = await klass(dev);
    expect(open.status).toBe(200);
    expect(open.body).toMatchObject({ register: false, students: [{ student_id: fx.studentId, status: 'unmarked' }] });
    expect(Object.keys(open.body.students[0]).sort()).toEqual(['half_leave', 'late_at', 'name', 'status', 'student_id']);
    expect((await klass(biju)).status).toBe(403);
    expect((await klass(dev, otherDivision)).status).toBe(403);
    // Seeing the class does not include its attendance, chats or health details.
    expect((await call(env, dev.auth, 'GET', `${SHEET}?date=${TUE}&division_id=${fx.divisionId}`)).status).toBe(403);
    expect((await call(env, dev.auth, 'GET', '/v1/teacher/child-health')).status).toBe(403);
    at('2026-12-30T06:00:00Z');
    expect((await klass(dev)).status, 'the day after').toBe(403);
  });

  it('the substitute for the attendance can keep it today, and no other day', async () => {
    const sheet = (date: string) => call(env, dev.auth, 'GET', `${SHEET}?date=${date}&division_id=${fx.divisionId}`);
    const marks = [{ student_id: fx.studentId, status: 'absent' }];
    const save = (date: string) =>
      call(env, dev.auth, 'PUT', SHEET, { date, division_id: fx.divisionId, marks });
    await record({ end: TUE });
    expect((await save(MON)).status).toBe(403);
    await pick(item((await plan()).items, 'register').key, dev.id);
    expect((await sheet(MON)).body.class_division.division_id).toBe(fx.divisionId);
    expect((await save(MON)).status).toBe(200);
    const fix = (date: string) =>
      call(env, dev.auth, 'PATCH', `${SHEET}/${fx.studentId}`, { date, status: 'present' });
    expect((await fix(MON)).status).toBe(200);
    for (const res of [await sheet(TUE), await save(TUE), await fix(TUE)]) expect(res.status).toBe(403);
    const day = await call(env, fx.admin, 'GET', `/v1/admin/attendance?division_id=${fx.divisionId}&date=${MON}`);
    expect(JSON.stringify(day.body)).toContain('"last_changed_by":"substitute"');
    // The class teacher keeps their own access.
    expect((await call(env, anu.auth, 'GET', `${SHEET}?date=${MON}`)).status).toBe(200);
  });

  it('a choice ends with the leave, the lesson or the substitute’s own leave', async () => {
    const id = (await record({ end: TUE })).body.id;
    const lesson = item((await plan()).items, 'lesson');
    await pick(lesson.key, dev.id);
    expect(await covers(dev)).toHaveLength(1);

    const own = (await record({}, dev)).body.id;
    expect(await covers(dev)).toEqual([]);
    expect(item((await plan()).items, 'lesson').substitute_id).toBeNull();
    await call(env, fx.admin, 'POST', `${OFFICE}/${own}/end`);
    expect(await covers(dev)).toHaveLength(1);

    await call(env, fx.admin, 'POST', `${OFFICE}/${id}/end`);
    expect(await covers(dev)).toEqual([]);
    expect(await changes()).toEqual([]);
  });

  it('warns when the timetable now gives the substitute a lesson at that time', async () => {
    await record({}, biju);
    const lesson = item((await plan()).items, 'lesson');
    await pick(lesson.key, chitra.id);
    const view = (await call(env, fx.admin, 'GET', `/v1/admin/timetable/${otherDivision}`)).body;
    const [first] = view.slots;
    await call(env, fx.admin, 'PUT', `/v1/admin/timetable/${otherDivision}`, {
      slots: [{ ...first, period_id: view.periods[1].id }],
    });
    expect(item((await plan()).items, 'lesson')).toMatchObject({ substitute_id: chitra.id, clash: true });
  });

  it('a teacher who is back early keeps only the days taken', async () => {
    const id = (await record({ end: '2026-12-31' })).body.id;
    at('2026-12-30T06:00:00Z');
    expect((await call(env, fx.admin, 'POST', `${OFFICE}/${id}/end`)).status).toBe(200);
    expect((await own()).data[0]).toMatchObject({ status: 'approved', start: MON, end: TUE, days: 2 });
    expect((await plan('2026-12-30')).away).toEqual([]);
  });

  it('the teacher home shows a lesson taken for someone else', async () => {
    await record({}, biju);
    await pick(item((await plan()).items, 'lesson').key, anu.id);
    const { schedule } = (await call(env, anu.auth, 'GET', '/v1/teacher/dashboard')).body;
    expect(schedule.map((s: Record<string, unknown>) => [s.time, s.subject_name, s.instead_of])).toEqual([
      ['09:00', 'SL Maths', undefined],
      ['10:00', 'SL Science', 'Biju'],
    ]);
  });

  it('is closed to families, and a teacher cannot approve or choose', async () => {
    const id = (await apply()).body.id;
    for (const auth of [anu.auth, fx.parentA]) {
      expect((await call(env, auth, 'GET', OFFICE)).status).toBe(403);
      expect((await call(env, auth, 'GET', PLAN)).status).toBe(403);
      expect((await call(env, auth, 'POST', `${OFFICE}/${id}/decide`, { approve: true })).status).toBe(403);
    }
    for (const path of [OWN, COVERS]) expect((await call(env, fx.parentA, 'GET', path)).status).toBe(403);
  });

  it('keeps the kind of leave and the reason out of the activity log', async () => {
    const before = env.KV.store.size;
    const { id } = (await apply({ type: 'sick', reason: 'Surgery' })).body;
    await decide(id, true, 'Rest well');
    const log = [...env.KV.store].filter(([key]) => key.startsWith('audit:'));
    expect(env.KV.store.size).toBeGreaterThan(before);
    expect(JSON.stringify(log)).toContain('staff_leave.approve');
    expect(JSON.stringify(log)).not.toMatch(/surgery|sick|rest well/i);
  });

  it('the clean-up removes old leave, but never from the current school year', async () => {
    await call(env, fx.admin, 'PUT', '/v1/admin/privacy/retention', { leave: 12 });
    const id = (await record()).body.id;
    await pick(item((await plan()).items, 'lesson').key, dev.id);
    const has = (part: string) => [...env.KV.store.keys()].some((k) => k.includes(part));
    const sweep = async (day: string) => {
      at(`${day}T20:00:00Z`);
      await runRetentionCleanup(env, new Date(`${day}T20:00:00Z`));
    };
    await sweep('2028-01-15');
    expect(has(`staff-cover:day:${MON}`)).toBe(false);
    expect(has(`staff-leave:item:${id}`)).toBe(true);
    await sweep('2028-06-15');
    expect(has(`staff-leave:item:${id}`)).toBe(false);
  });
});
