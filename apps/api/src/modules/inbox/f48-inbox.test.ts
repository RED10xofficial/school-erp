import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { ERASURE_WAIT_DAYS, runDueErasures } from '../data-requests/erasure';
import { getLinkedContact } from '../roster/roster-store';
import { childInbox } from './inbox-store';
import { getRoute } from '../bus/bus-store';
import { notifyBusStatus, notifyTrip } from '../push/notify';
import { OUTBOX_KEY } from '../push/sender';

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

const INBOX = '/v1/linked-contact/inbox';
const TODAY = '/v1/linked-contact/today';
/** A Wednesday. */
const DAY = '2026-07-01';
const at = (time: string, day = DAY) => vi.setSystemTime(new Date(`${day}T${time}:00+05:30`));

describe('F48 inbox and today', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;
  let other: Fixture;
  let teacher: Auth;
  let assignmentId: string;

  const ok = async (method: string, path: string, body?: unknown, auth = fx.admin) => {
    const res = await call(env, auth, method, path, body);
    expect(res.status, `${method} ${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
    return res.body;
  };
  const inbox = (query = '', auth = fx.parentA) => ok('GET', `${INBOX}${query}`, undefined, auth);
  const today = (auth = fx.parentA) => ok('GET', TODAY, undefined, auth);
  const brief = (page: { data: any[] }) => page.data.map((i) => i.alert ?? i.event ?? i.title ?? i.notice?.title ?? i.type); // eslint-disable-line @typescript-eslint/no-explicit-any
  const mark = (status: string, date = DAY) =>
    ok('POST', '/v1/admin/attendance/override', { student_id: fx.studentId, division_id: fx.divisionId, date, status });
  const due = (title: string, due_date: string | null, amount_paise = 50000, studentId = fx.studentId) =>
    ok('POST', '/v1/admin/fees/dues', { student_id: studentId, title, amount_paise, due_date });
  const homework = (title: string, due_on: string) =>
    ok('POST', `/v1/teacher/homework/${assignmentId}`, { title, details: '', due_on }, teacher);
  const event = (title: string, start_date: string, extra: object = {}) =>
    ok('POST', '/v1/admin/calendar/events', { title, body: '', start_date, end_date: start_date, scope: 'school', publish: true, ...extra });
  const addBus = async () => {
    const { id } = await ok('POST', '/v1/admin/bus/routes', { name: 'Route 1' });
    const route = await ok('POST', `/v1/admin/bus/routes/${id}/stops`, { name: 'Church', pickup_time: '08:05', drop_time: '16:10' });
    await ok('PUT', `/v1/admin/bus/students/${fx.studentId}`, { route_id: id, stop_id: route.stops[0].id });
    return id as string;
  };

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('09:00', '2026-06-20');
    env = createEnv();
    fx = await seed(env, 'IN-1');
    other = await seed(env, 'IN-2', 'Biju Nair');
    const make = async (path: string, body: object) => (await ok('POST', `/v1/admin/roster/${path}`, body)).id as string;
    const email = 'maths.in@classsync.school';
    assignmentId = await make('teaching-assignments', {
      teacher_id: await make('teachers', { email, display_name: 'Anitha', password: PASSWORD }),
      class_id: fx.classId,
      division_id: fx.divisionId,
      subject_id: await make('subjects', { name: 'IN Maths' }),
      starts_on: '2026-01-01',
    });
    teacher = await login(env, email, 'mobile');
    env.KV.store.set('push:quiet-hours', JSON.stringify({ enabled: false }));
    base = new Map(env.KV.store);
  }, 60_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at('09:00');
  });
  afterAll(() => vi.useRealTimers());

  it('puts notices, alerts, homework and fees in one list, newest first, and filters it', async () => {
    await ok('POST', '/v1/admin/announcements', { title: 'PTA', body: 'Please come.', audience: 'school' });
    at('09:10');
    await mark('absent');
    at('09:20');
    await homework('Page 12', '2026-07-02');
    at('09:30');
    const { id } = await due('Term 1', '2026-07-10');
    at('09:40');
    await ok('POST', `/v1/admin/fees/dues/${id}/payments`, { amount_paise: 20000 });
    const all = await inbox();
    expect(brief(all)).toEqual(['paid', 'added', 'Page 12', 'absent', 'PTA']);
    expect(all.total).toBe(5);
    expect(all.data[0]).toMatchObject({ kind: 'fees', title: 'Term 1', amount_paise: 20000, due_on: '2026-07-10' });
    expect(all.data[4]).toMatchObject({ kind: 'news', notice: { body: 'Please come.', receipt: { read_at: null } } });
    for (const [kind, found] of [['fees', 2], ['attendance', 1], ['homework', 1], ['news', 1], ['bus', 0]] as const) {
      expect((await inbox(`?kind=${kind}`)).data, kind).toHaveLength(found);
    }
    expect(brief(await inbox('?q=page'))).toEqual(['Page 12']);
    expect(brief(await inbox('?q=term&kind=news'))).toEqual([]);
    const first = await inbox('?limit=3');
    expect(brief(await inbox(`?limit=3&cursor=${first.next_cursor}`))).toEqual(['absent', 'PTA']);
    expect((await call(env, fx.parentA, 'GET', `${INBOX}?kind=secret`)).status).toBe(422);
    expect((await call(env, fx.parentA, 'GET', `${INBOX}?cursor=x`)).status).toBe(422);
    // Another family sees only the school notice.
    expect(brief(await inbox('', other.parentA))).toEqual(['PTA']);
  });

  it('keeps alerts also when phone alerts are switched off or not available, but not "two stops away"', async () => {
    await ok('PUT', '/v1/linked-contact/notifications/preferences', { attendance: false, bus: false }, fx.parentA);
    await mark('absent');
    const route = await addBus();
    // Production has no phone alerts yet.
    const prod = createEnv('production', env.KV);
    at('09:05');
    const before = (await getRoute(env.KV, route))!;
    await notifyBusStatus(prod, before, { ...before, service_status: 'delayed', status_note: 'Rain at Church road' });
    await notifyTrip(prod, [{ alert: 'near', away: 2, choice: 2, students: [fx.studentId] }]);
    await notifyTrip(env, [{ alert: 'near', away: 2, choice: 2, students: [fx.studentId] }]);
    expect(brief(await inbox())).toEqual(['bus_delayed', 'absent']);
    expect(env.KV.store.has(OUTBOX_KEY)).toBe(false);
    const kept = [...env.KV.store.keys()].filter((k) => k.startsWith('inbox:'));
    expect(kept.join()).not.toMatch(/Rain|Anjali|Church/);
  });

  it('shows an answer only to the guardian who asked, and one line for many chat messages', async () => {
    const key = (time: string, alert: string, who = '-') =>
      env.KV.store.set(`inbox:alert:${fx.studentId}:${DAY}T0${time}:00.000Z|${alert}|${who}`, '1');
    key('1:00', 'certificate', fx.contactIds[1]);
    key('1:10', 'chat');
    key('1:20', 'chat');
    key('1:30', 'from_a_newer_version');
    expect(brief(await inbox())).toEqual(['chat']);
    expect((await inbox()).data[0].at).toContain('01:20');
    expect(brief(await inbox('?kind=messages', fx.parentB))).toEqual(['chat', 'certificate']);
  });

  it('marks what came after the last visit as new, for each parent alone', async () => {
    await mark('absent');
    at('10:00');
    const page = await inbox();
    expect(page.data[0].is_new).toBe(true);
    expect((await today()).new_count).toBe(1);
    // Came while the list was on the screen: still new afterwards.
    at('10:01');
    await due('Trip', null);
    at('10:02');
    await ok('PUT', `${INBOX}/seen`, { until: page.as_of }, fx.parentA);
    expect((await inbox()).data.map((i: { is_new: boolean }) => i.is_new)).toEqual([true, false]);
    expect((await today()).new_count).toBe(1);
    expect((await today(fx.parentB)).new_count).toBe(2);
    // A time in the future counts as now, and an older one changes nothing.
    await ok('PUT', `${INBOX}/seen`, { until: '2030-01-01T00:00:00.000Z' }, fx.parentA);
    await ok('PUT', `${INBOX}/seen`, { until: page.as_of }, fx.parentA);
    expect((await today()).new_count).toBe(0);
    at('10:03');
    await due('Books', null);
    expect((await today()).new_count).toBe(1);
    expect((await call(env, fx.parentA, 'PUT', `${INBOX}/seen`, { until: 'soon' })).status).toBe(422);
  });

  it('leaves out what is older than 30 days, but keeps notices and tells of overdue fees', async () => {
    await ok('POST', '/v1/admin/announcements', { title: 'Old notice', body: 'Text', audience: 'school' });
    at('09:01');
    await due('Term 1', '2026-07-20');
    at('00:01', '2026-07-21');
    // The login has ended by now, so the list is read directly.
    const userId = (await getLinkedContact(env.KV, fx.contactIds[0]!))!.user_id;
    const parts = async () => {
      const page = await childInbox(env.KV, userId, fx.studentId);
      return page.ok && page.items.map((i) => i.id.split(':')[0]);
    };
    expect(await parts()).toEqual(['overdue', 'added', 'notice']);
    at('09:00', '2026-08-05');
    expect(await parts()).toEqual(['overdue', 'notice']);
  });

  it('shows an emergency message meant for this child', async () => {
    const sent = await ok('POST', '/v1/admin/emergencies', {
      request_id: crypto.randomUUID(),
      kind: 'holiday',
      audience: { type: 'classes', class_ids: [fx.classId] },
      text: { en: 'No school today.', ml: '' },
    });
    await ok('POST', `/v1/admin/emergencies/${sent.id}/send-next`);
    expect((await inbox()).data).toMatchObject([{ type: 'emergency', kind: 'news', state: 'active', text: { en: 'No school today.' } }]);
    expect((await inbox('', other.parentA)).data).toEqual([]);
  });

  it('today: homework to do, coming events and fees due', async () => {
    expect(await today()).toEqual({
      today: DAY, bring: [], homework: { count: 0, items: [] }, bus: null, events: [], meetings: [], fees: null, documents: null, new_count: 0,
    });
    const first = await homework('Page 12', '2026-07-01');
    await homework('Essay', '2026-07-03');
    await event('Sports day', '2026-07-04');
    await event('Assembly', '2026-06-24', { recurrence: 'weekly' });
    await event('Onam', '2026-08-26');
    await event('Class trip', '2026-07-02', { scope: 'class', class_id: other.classId });
    await due('Late fee book', '2026-06-30', 10000);
    await due('Term 1', '2026-07-10', 50000);
    await due('Term 3', '2026-12-10', 70000);
    await due('Not theirs', null, 1000, other.studentId);
    const day = await today();
    expect(day.homework).toMatchObject({ count: 2, items: [{ title: 'Page 12', subject_name: 'IN Maths' }, { title: 'Essay' }] });
    expect(day.events.map((e: { title: string; date: string }) => [e.title, e.date])).toEqual([
      ['Assembly', '2026-07-01'],
      ['Sports day', '2026-07-04'],
    ]);
    expect(day.fees).toEqual({ amount_paise: 60000, overdue_paise: 10000, due_on: '2026-06-30' });
    await ok('PUT', `/v1/linked-contact/homework/${first.id}`, { status: 'done' }, fx.parentA);
    expect((await today()).homework).toMatchObject({ count: 1, items: [{ title: 'Essay' }] });
  });

  it('today: the bus with its times, its state on the road, and nothing on a day off', async () => {
    const route = await addBus();
    expect((await today()).bus).toEqual({
      route_name: 'Route 1', service_status: 'normal', stop_name: 'Church', pickup_time: '08:05', drop_time: '16:10', ride: null, trip: null,
    });
    const { key } = await ok('POST', `/v1/admin/bus/routes/${route}/driver-link`);
    await ok('POST', '/v1/driver/bus/start', { direction: 'morning' }, { 'X-Driver-Key': key });
    expect((await today()).bus.trip).toMatchObject({ direction: 'morning', stops_away: 1, skipped: false });
    await ok('POST', '/v1/driver/bus/end', undefined, { 'X-Driver-Key': key });
    expect((await today()).bus.trip).toBeNull();
    await event('Hartal', DAY, { kind: 'holiday', holiday_type: 'other' });
    expect((await today()).bus).toBeNull();
    await ok('PATCH', `/v1/admin/bus/routes/${route}`, { service_status: 'not_running' });
    expect((await today()).bus.service_status).toBe('not_running');
    expect((await today(other.parentA)).bus).toBeNull();
  });

  it('today: a booked meeting until it starts', async () => {
    const meeting = await ok('POST', '/v1/admin/meetings', {
      title: 'Open house', date: '2026-07-03', start: '10:00', end: '11:00', slot_minutes: 10, division_ids: [fx.divisionId],
    });
    const list = (await ok('GET', '/v1/linked-contact/meetings', undefined, fx.parentA)).data;
    expect((await today()).meetings).toEqual([]);
    const id = meeting.id ?? list[0].id;
    await ok('PUT', `/v1/linked-contact/meetings/${id}/teachers/${list[0].teachers[0].teacher_id}`, { time: '10:20' }, fx.parentA);
    expect((await today()).meetings).toMatchObject([{ teacher_name: 'Anitha', date: '2026-07-03', time: '10:20' }]);
    at('10:21', '2026-07-03');
    expect((await today()).meetings).toEqual([]);
  });

  it('is closed to other roles and a paused family, and is erased with the child', async () => {
    await mark('absent');
    await ok('PUT', `${INBOX}/seen`, { until: '2030-01-01T00:00:00.000Z' }, fx.parentA);
    for (const path of [INBOX, TODAY]) expect((await call(env, fx.admin, 'GET', path)).status).toBe(403);
    const kept = () => [...env.KV.store.keys()].filter((k) => k.startsWith('inbox:') && k.includes(fx.studentId)).length;
    expect(kept()).toBe(2);

    const paused = createMemoryKv();
    for (const [k, v] of env.KV.store) paused.store.set(k, v);
    await call(createEnv('dev', paused), fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    for (const path of [INBOX, TODAY]) {
      expect((await call(createEnv('dev', paused), fx.parentB, 'GET', path)).status, path).toBe(403);
    }

    const asked = await ok(
      'POST', '/v1/linked-contact/data-requests', { student_id: fx.studentId, type: 'erasure', details: '' }, fx.parentA,
    );
    await ok('POST', `/v1/admin/privacy/requests/${asked.id}/erasure`, { reply: 'ok' });
    await runDueErasures(env, new Date(Date.now() + (ERASURE_WAIT_DAYS * 24 + 1) * 3_600_000));
    expect(kept()).toBe(0);
  });
});
