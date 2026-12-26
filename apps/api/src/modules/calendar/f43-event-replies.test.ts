import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { getCalendarEvent, schoolHolidays } from './calendar-store';
import { eraseStudentReplies } from './event-replies';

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

const OFFICE = '/v1/admin/calendar/events';
const FAMILY = '/v1/linked-contact/calendar/events';
/** 11:30 in India. */
const at = (day: string) => setFeesClock(() => Date.parse(`${day}T06:00:00Z`));

describe('F43 event replies', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let other: Fixture;

  const code = (res: { body: { error?: { code: string } } | null }) => res.body?.error?.code;
  const day = { start_date: '2026-12-20', end_date: '2026-12-20' };
  const permission = (answer_by = '2026-12-10', class_ids: string[] | null = null) => ({ kind: 'permission', answer_by, class_ids });
  const create = (extra: Record<string, unknown> = {}) =>
    call(env, fx.admin, 'POST', OFFICE, { title: 'Trip <to> the zoo', body: '', ...day, scope: 'school', publish: true, question: permission(), ...extra });
  const created = async (extra: Record<string, unknown> = {}) => (await create(extra)).body.event.id as string;
  const answer = (who: Auth, id: string, value: string, dates = day, kind = 'permission') =>
    call(env, who, 'POST', `${FAMILY}/${id}/reply`, { answer: value, kind, ...dates });
  const seen = async (who: Auth, id: string) =>
    (await call(env, who, 'GET', FAMILY)).body.data.find((e: { id: string }) => e.id === id);
  const change = (id: string, body: Record<string, unknown>) => call(env, fx.admin, 'PUT', `${OFFICE}/${id}`, { ...day, question: null, ...body });
  const report = async (id: string) => (await call(env, fx.admin, 'GET', `${OFFICE}/${id}/replies`)).body;
  const rowOf = async (id: string, who = fx) => (await report(id)).rows.find((r: { student_id: string }) => r.student_id === who.studentId);
  const outbox = () => JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'EV-1');
    other = await seed(env, 'EV-2', 'Biju Nair');
    base = new Map(env.KV.store);
  }, 60_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at('2026-12-01');
  });
  afterEach(() => setFeesClock(null));

  it('a parent answers, either guardian changes it, and the office sees who said what', async () => {
    const id = await created();
    expect((await seen(fx.parentA, id)).question).toEqual({ kind: 'permission', answer_by: '2026-12-10', open: true, reply: null });
    expect((await answer(fx.parentA, id, 'yes')).status).toBe(200);
    expect((await seen(fx.parentA, id)).question.reply).toMatchObject({ answer: 'yes', mine: true, outdated: false });
    expect((await seen(fx.parentB, id)).question.reply).toMatchObject({ answer: 'yes', mine: false });
    expect(await rowOf(id)).toMatchObject({ name: 'Anjali Menon', class_label: 'Class EV-1 A', answer: 'yes', answered_by: 'Parent a' });
    expect(await rowOf(id, other)).toMatchObject({ answer: null, answered_by: null });

    await answer(fx.parentB, id, 'no');
    expect(await rowOf(id)).toMatchObject({ answer: 'no', answered_by: 'Parent b' });
    // What was permitted before stays in the audit log.
    const audit = [...env.KV.store].filter(([k]) => k.includes('audit')).map(([, v]) => v).join();
    expect(audit).toContain('calendar.permission_yes');
    expect(audit).toContain('calendar.permission_no');
  });

  it('takes answers up to and on the last day, and none for a cancelled event', async () => {
    const id = await created();
    at('2026-12-10');
    expect((await answer(fx.parentA, id, 'yes')).status).toBe(200);
    at('2026-12-11');
    expect(code(await answer(fx.parentA, id, 'no'))).toBe('CLOSED');
    expect((await seen(fx.parentA, id)).question).toMatchObject({ open: false, reply: { answer: 'yes' } });
    // The office can give more time.
    expect((await change(id, { question: permission('2026-12-15') })).status).toBe(200);
    expect((await answer(fx.parentA, id, 'no')).status).toBe(200);
    expect((await call(env, fx.admin, 'POST', `${OFFICE}/${id}/cancel`, { note: 'Heavy rain' })).status).toBe(200);
    expect(await seen(fx.parentA, id)).toMatchObject({ cancelled: { note: 'Heavy rain' }, question: { open: false } });
    expect(code(await answer(fx.parentA, id, 'yes'))).toBe('CLOSED');
    expect(code(await change(id, {}))).toBe('CANCELLED');
  });

  it('asks again after the event is moved', async () => {
    const id = await created();
    await answer(fx.parentA, id, 'yes');
    const next = { start_date: '2026-12-22', end_date: '2026-12-23' };
    expect(code(await change(id, { start_date: '2026-12-05', end_date: '2026-12-05' }))).toBe('BAD_ANSWER_BY');
    expect(code(await change(id, { start_date: '2026-11-05', end_date: '2026-11-05' }))).toBe('BAD_DATES');
    expect((await change(id, next)).body.event).toMatchObject({ ...next, moved_from: day, question: permission() });
    expect((await seen(fx.parentA, id)).question.reply).toMatchObject({ outdated: true });
    expect(await rowOf(id)).toMatchObject({ answer: null, answered_by: null, outdated: true });
    // A screen that still shows the old day must not give permission for the new one.
    expect(code(await answer(fx.parentA, id, 'yes'))).toBe('CHANGED');
    expect((await answer(fx.parentA, id, 'yes', next)).status).toBe(200);
    expect(await rowOf(id)).toMatchObject({ answer: 'yes', outdated: false });
  });

  it('asks only the chosen classes, and shows the event to all', async () => {
    const id = await created({ question: permission('2026-12-10', [fx.classId]) });
    expect((await seen(other.parentA, id)).question).toBeNull();
    expect(code(await answer(other.parentA, id, 'yes'))).toBe('NOT_FOUND');
    expect((await report(id)).rows.map((r: { name: string }) => r.name)).toEqual(['Anjali Menon']);
    const own = await created({ scope: 'class', class_id: fx.classId });
    expect(await seen(other.parentA, own)).toBeUndefined();
    expect(code(await answer(other.parentA, own, 'yes'))).toBe('NOT_FOUND');
  });

  it('refuses a question that does not fit the event', async () => {
    expect(code(await create({ kind: 'holiday' }))).toBe('NOT_FOR_THIS_EVENT');
    expect(code(await create({ recurrence: 'weekly' }))).toBe('NOT_FOR_THIS_EVENT');
    expect(code(await create({ question: permission('2026-12-21') }))).toBe('BAD_ANSWER_BY');
    expect(code(await create({ question: permission('2026-11-30') }))).toBe('BAD_ANSWER_BY');
    expect(code(await create({ question: permission('2026-12-10', []) }))).toBe('BAD_CLASSES');
    expect(code(await create({ question: permission('2026-12-10', ['nope']) }))).toBe('BAD_CLASSES');
    expect(code(await create({ question: { kind: 'other' } }))).toBe('VALIDATION_ERROR');
  });

  it('adds a question later, and keeps an answered event from being deleted or asked differently', async () => {
    const id = await created({ question: null });
    expect(code(await answer(fx.parentA, id, 'yes'))).toBe('NOT_FOUND');
    expect((await change(id, { question: { ...permission(), kind: 'rsvp' } })).body.event.moved_from).toBeNull();
    // "We will come" on an older screen is no permission, and the other way round.
    expect(code(await answer(fx.parentA, id, 'yes'))).toBe('CHANGED');
    expect((await answer(fx.parentA, id, 'yes', day, 'rsvp')).status).toBe(200);
    expect(code(await change(id, { question: permission() }))).toBe('HAS_REPLIES');
    expect(code(await call(env, fx.admin, 'DELETE', `${OFFICE}/${id}`))).toBe('HAS_REPLIES');
    expect((await call(env, fx.admin, 'DELETE', `${OFFICE}/${await created()}`)).status).toBe(204);
    at('2026-12-21');
    expect(code(await change(id, {}))).toBe('OVER');
    expect(code(await call(env, fx.admin, 'POST', `${OFFICE}/${id}/cancel`, {}))).toBe('OVER');
  });

  it('a cancelled holiday is a school day again, and older events still load', async () => {
    const id = await created({ kind: 'holiday', question: null });
    const kv = env.KV as unknown as KVNamespace;
    expect((await schoolHolidays(kv))('2026-12-20')).toBe(true);
    await call(env, fx.admin, 'POST', `${OFFICE}/${id}/cancel`, {});
    expect((await schoolHolidays(kv))('2026-12-20')).toBe(false);
    const old = JSON.parse(env.KV.store.get(`calendar:event:${id}`)!);
    for (const key of ['question', 'moved_from', 'cancelled']) delete old[key];
    env.KV.store.set(`calendar:event:${id}`, JSON.stringify(old));
    expect(await getCalendarEvent(kv, id)).toMatchObject({ question: null, moved_from: null, cancelled: null });
  });

  it('the class teacher sees and prints the own class only', async () => {
    const teacher = await call(env, fx.admin, 'POST', '/v1/admin/roster/teachers', { email: 'ev.t@classsync.school', display_name: 'Teacher', password: PASSWORD });
    const ct = await call(env, fx.admin, 'POST', '/v1/admin/roster/class-teachers', { teacher_id: teacher.body.id, class_id: fx.classId, division_id: fx.divisionId });
    expect(ct.status).toBeLessThan(300);
    const auth = await login(env, 'ev.t@classsync.school', 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'Teacher' });
    const all = await created();
    const others = await created({ question: permission('2026-12-10', [other.classId]) });
    await answer(fx.parentA, all, 'yes');
    const path = '/v1/teacher/calendar/events';
    const list = (await call(env, auth, 'GET', path)).body.data as { id: string; class_asked: boolean }[];
    expect(Object.fromEntries(list.map((e) => [e.id, e.class_asked]))).toEqual({ [all]: true, [others]: false });
    expect((await call(env, auth, 'GET', `${path}/${all}/replies`)).body.rows).toMatchObject([{ name: 'Anjali Menon', answer: 'yes' }]);
    expect((await call(env, auth, 'GET', `${path}/${others}/replies`)).status).toBe(404);
    const { html } = (await call(env, auth, 'GET', `${path}/${all}/replies/print?lang=ml`)).body;
    expect(html).toContain('Anjali Menon');
    expect(html).toContain('Trip &lt;to&gt; the zoo');
    expect(html).not.toContain('Biju Nair');
    expect((await call(env, fx.parentA, 'GET', `${OFFICE}/${all}/replies`)).status).toBe(403);
  });

  it('alerts the families asked, without naming the event', async () => {
    const register = (who: Auth, token: string) =>
      call(env, who, 'PUT', '/v1/linked-contact/notifications/device', { token, language: 'en' });
    expect((await register(fx.parentA, 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]')).status).toBeLessThan(300);
    expect((await register(other.parentA, 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]')).status).toBeLessThan(300);
    const id = await created({ question: permission('2026-12-10', [fx.classId]) });
    await change(id, { question: permission('2026-12-12', [fx.classId]) });
    expect(outbox()).toHaveLength(1);
    await change(id, { start_date: '2026-12-22', end_date: '2026-12-22' });
    await call(env, fx.admin, 'POST', `${OFFICE}/${id}/cancel`, {});
    expect(outbox().map((m) => [m.data.screen, m.to.includes('aaa')])).toEqual(Array(3).fill(['events', true]));
    expect(JSON.stringify(outbox())).not.toContain('zoo');
  });

  it('erases a child\'s answers', async () => {
    const ids = [await created(), await created()];
    for (const id of ids) await answer(fx.parentA, id, 'yes');
    await answer(other.parentA, ids[0]!, 'yes');
    const kv = env.KV as unknown as KVNamespace;
    expect(await eraseStudentReplies(kv, fx.studentId, new OpBudget(4))).toEqual({ deleted: 1, complete: false });
    expect(await eraseStudentReplies(kv, fx.studentId, new OpBudget(9))).toEqual({ deleted: 1, complete: true });
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('calendar:') && k.includes(fx.studentId))).toEqual([]);
    expect(await rowOf(ids[0]!, other)).toMatchObject({ answer: 'yes' });
  });
});
