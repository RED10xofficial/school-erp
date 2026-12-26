import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { schoolHolidays } from './calendar-store';
import { reminderDay } from './reminders';

function createMemoryKv() {
  // F45 — alerts must not wait because the tests run at night or on a Sunday.
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
  const metadata = new Map<string, unknown>();
  return {
    store,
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
    async list({ prefix, limit = 1000 }: { prefix: string; limit?: number }) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name, metadata: metadata.get(name) })), list_complete: true };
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

const OFFICE = '/v1/admin/calendar/events';
const HOLIDAYS = '/v1/admin/calendar/holidays';
const FAMILY = '/v1/linked-contact/calendar/events';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));

describe('F58 Kerala holidays and reminders', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let other: Fixture;

  /** Oldest first. */
  const outbox = () => (JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[]).reverse();
  const screens = () => outbox().map((m) => [m.data.screen, m.data.student_id]);
  /** Enough runs to make the list and send all of it. */
  const evening = async (ist: string) => {
    at(ist);
    for (let i = 0; i < 6; i += 1) await app.scheduled({ cron: '* * * * *' } as ScheduledController, env);
  };
  const create = async (start: string, extra: Record<string, unknown> = {}) => {
    const body = { title: 'Zoo trip', body: '', start_date: start, end_date: start, scope: 'school', publish: true, ...extra };
    const res = await call(env, fx.admin, 'POST', OFFICE, body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.event.id as string;
  };
  const answer = (who: Auth, id: string, value: string, day: string) =>
    call(env, who, 'POST', `${FAMILY}/${id}/reply`, { answer: value, kind: 'rsvp', start_date: day, end_date: day });
  const list = async () => (await call(env, fx.admin, 'GET', HOLIDAYS)).body.data;
  const row = async (year: number, key: string) =>
    (await list()).find((y: { year: number }) => y.year === year).holidays.find((h: { key: string }) => h.key === key);
  const add = (year: number, ...holidays: { key: string; date: string }[]) => call(env, fx.admin, 'POST', HOLIDAYS, { year, holidays });

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'RM-1');
    other = await seed(env, 'RM-2', 'Biju Nair');
    for (const [auth, token] of [[fx.parentA, 'A'], [other.parentA, 'O']] as const) {
      const res = await call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', { token: `StandInToken[${token}-1]`, language: 'en' });
      expect(res.status).toBeLessThan(300);
    }
    base = new Map(env.KV.store);
  }, 60_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    // Sundays and holidays count, the hours of the night do not get in the way.
    kv.store.set('push:quiet-hours', JSON.stringify({ enabled: true, from: '23:00', to: '06:00', rest_days: true }));
    env = createEnv('dev', kv);
    at('2027-01-05T10:00');
  });
  afterEach(() => setFeesClock(null));

  it('lists the holidays still to come, with the dates it knows', async () => {
    const [year, next] = await list();
    expect([year.year, year.complete, next.year, next.complete]).toEqual([2027, true, 2028, false]);
    expect(await row(2027, 'mannam')).toBeUndefined();
    expect(await row(2027, 'vishu')).toEqual({ key: 'vishu', en: 'Vishu', ml: 'വിഷു', date: '2027-04-15', moon: false, on_calendar: false });
    expect(await row(2027, 'bakrid')).toMatchObject({ date: '2027-05-17', moon: true });
    expect(await row(2028, 'christmas')).toMatchObject({ date: '2028-12-25' });
    // No guess for a date that the state has not announced.
    expect(await row(2028, 'onam_2')).toMatchObject({ date: null });
    at('2026-12-26T10:00');
    expect((await list()).map((y: { year: number }) => y.year)).toEqual([2027]);
    expect((await call(env, fx.parentA, 'GET', HOLIDAYS)).status).toBe(403);
  });

  it('adds the chosen ones with the dates the office confirmed, and never twice', async () => {
    const res = await add(2027, { key: 'vishu', date: '2027-04-15' }, { key: 'id_ul_fitr', date: '2027-03-11' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject([
      { title: 'Vishu / വിഷു', kind: 'holiday', holiday_type: 'government', scope: 'school', published: true },
      { start_date: '2027-03-11', end_date: '2027-03-11' },
    ]);
    const isHoliday = await schoolHolidays(env.KV as unknown as KVNamespace);
    expect([isHoliday('2027-03-10'), isHoliday('2027-03-11')]).toEqual([false, true]);
    expect((await call(env, fx.parentA, 'GET', FAMILY)).body.data).toHaveLength(2);
    // Also known as added when its date is not the one of the list.
    expect(await row(2027, 'id_ul_fitr')).toMatchObject({ on_calendar: true });
    expect((await add(2027, { key: 'id_ul_fitr', date: '2027-03-10' })).body.data).toEqual([]);
    // What the office had entered itself covers that day too.
    await create('2027-09-10', { title: 'Onam holidays', kind: 'holiday', end_date: '2027-09-19' });
    expect(await row(2027, 'onam_3')).toMatchObject({ on_calendar: true });
    const vishu = res.body.data[0].id;
    await call(env, fx.admin, 'POST', `${OFFICE}/${vishu}/cancel`, {});
    expect(await row(2027, 'vishu')).toMatchObject({ on_calendar: false });
  });

  it('refuses dates and holidays that make no sense', async () => {
    const code = async (year: number, ...rows: { key: string; date: string }[]) => (await add(year, ...rows)).body.error?.code;
    expect(await code(2027, { key: 'vishu', date: '2027-01-04' })).toBe('BAD_DATES');
    expect(await code(2027, { key: 'vishu', date: '2028-04-15' })).toBe('BAD_DATES');
    expect(await code(2027, { key: 'vishu', date: '2027-02-30' })).toBe('BAD_DATES');
    expect(await code(2029, { key: 'vishu', date: '2029-04-15' })).toBe('VALIDATION_ERROR');
    expect(await code(2027, { key: 'other', date: '2027-04-15' })).toBe('VALIDATION_ERROR');
    expect(await code(2027, { key: 'vishu', date: '2027-04-15' }, { key: 'vishu', date: '2027-04-16' })).toBe('VALIDATION_ERROR');
    expect(await code(2027)).toBe('VALIDATION_ERROR');
  });

  it('comes on the last school day before', () => {
    const rest = (...days: string[]) => (d: string) => new Date(d).getUTCDay() === 0 || days.includes(d);
    expect(reminderDay('2027-01-07', rest())).toBe('2027-01-06');
    expect(reminderDay('2027-01-11', rest())).toBe('2027-01-09');
    expect(reminderDay('2027-01-11', rest('2027-01-09'))).toBe('2027-01-08');
    // Everything before it is free: the day before after all.
    expect(reminderDay('2027-01-11', () => true)).toBe('2027-01-10');
  });

  it('reminds each parent once of an event, also of one added later that day', async () => {
    await create('2027-01-06', { scope: 'class', class_id: fx.classId });
    await create('2027-01-08');
    await create('2027-01-06', { kind: 'holiday', title: 'Local holiday', scope: 'class', class_id: other.classId });
    await evening('2027-01-05T15:59');
    expect(outbox()).toEqual([]);
    await evening('2027-01-05T16:00');
    expect(screens()).toEqual([['events', fx.studentId]]);
    expect(JSON.stringify(outbox())).not.toMatch(/Zoo|Anjali|tomorrow/);
    const inbox = (await call(env, fx.parentB, 'GET', '/v1/linked-contact/inbox?kind=events')).body.data;
    expect(inbox.map((i: { alert?: string }) => i.alert)).toEqual(['event_soon']);
    await create('2027-01-06');
    await evening('2027-01-05T16:20');
    expect(outbox()).toHaveLength(1);
    await evening('2027-01-05T16:40');
    expect(screens()).toEqual([['events', fx.studentId], ['events', other.studentId]]);
    await evening('2027-01-05T20:30');
    expect(outbox()).toHaveLength(2);
  });

  it('one alert for a parent of two children', async () => {
    const [contact] = fx.contactIds;
    const link = await call(env, fx.admin, 'POST', '/v1/admin/roster/student-links', { student_id: other.studentId, linked_contact_id: contact, is_primary_guardian: false });
    expect(link.status).toBe(201);
    await create('2027-01-06');
    await evening('2027-01-05T16:00');
    expect(outbox().filter((m) => m.to.includes('A-1'))).toHaveLength(1);
  });

  it('a Monday event is told on Saturday and not again on Sunday', async () => {
    await create('2027-01-11');
    await evening('2027-01-08T17:00');
    expect(outbox()).toEqual([]);
    await evening('2027-01-09T17:00');
    expect(outbox()).toHaveLength(2);
    await evening('2027-01-10T17:00');
    expect(outbox()).toHaveLength(2);
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('push:wait'))).toEqual([]);
  });

  it('asks only those who have not answered, and does not remind a family that is not coming', async () => {
    const question = { kind: 'rsvp', answer_by: '2027-01-08', class_ids: null };
    const id = await create('2027-01-12', { question });
    await answer(fx.parentA, id, 'no', '2027-01-12');
    const asked = outbox().length;
    await evening('2027-01-07T16:00');
    expect(screens().slice(asked)).toEqual([['events', other.studentId]]);
    expect(outbox()[asked]!.body).toContain('waiting for your answer');
    await evening('2027-01-11T16:00');
    expect(screens().slice(asked)).toEqual([['events', other.studentId], ['events', other.studentId]]);
    expect(outbox()[asked + 1]!.body).toContain('coming up');
  });

  it('is silent about cancelled, moved and weekly events, and when alerts are off', async () => {
    const id = await create('2027-01-06');
    await call(env, fx.admin, 'POST', `${OFFICE}/${id}/cancel`, {});
    await create('2027-01-06', { recurrence: 'weekly' });
    const sent = outbox().length;
    await evening('2027-01-05T16:00');
    expect(outbox()).toHaveLength(sent);
    await create('2027-01-07');
    for (const auth of [fx.parentA, other.parentA]) {
      expect((await call(env, auth, 'PUT', '/v1/linked-contact/notifications/preferences', { events: false })).status).toBe(200);
    }
    await evening('2027-01-06T16:00');
    expect(outbox()).toHaveLength(sent);
  });

  it('reminds of a booked meeting and of a document that is still missing', async () => {
    const teacher = await call(env, fx.admin, 'POST', '/v1/admin/roster/teachers', { email: 'rm.t@classsync.school', display_name: 'Teacher', password: PASSWORD });
    const place = { class_id: fx.classId, division_id: fx.divisionId };
    await call(env, fx.admin, 'POST', '/v1/admin/roster/class-teachers', { teacher_id: teacher.body.id, ...place });
    const slots = { start: '10:00', end: '11:00', slot_minutes: 15, division_ids: [fx.divisionId, other.divisionId] };
    const meeting = await call(env, fx.admin, 'POST', '/v1/admin/meetings', { title: 'Term 2', date: '2027-01-06', ...slots });
    expect(meeting.status, JSON.stringify(meeting.body)).toBe(201);
    const booked = await call(env, fx.parentA, 'PUT', `/v1/linked-contact/meetings/${meeting.body.id}/teachers/${teacher.body.id}`, { time: '10:15' });
    expect(booked.status, JSON.stringify(booked.body)).toBe(200);
    const ask = { type: 'other', title: 'Photo', note: '', due_on: '2027-01-06', keep_months: 12, audience: { kind: 'all' } };
    const asked = await call(env, fx.admin, 'POST', '/v1/admin/document-requests', ask);
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    const sent = outbox().length;
    await evening('2027-01-05T16:00');
    expect(screens().slice(sent).map((s) => s.join()).sort()).toEqual(
      [`meetings,${fx.studentId}`, `documents,${fx.studentId}`, `documents,${other.studentId}`].sort(),
    );
  });
});
