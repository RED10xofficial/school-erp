import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { nextAllowed } from '../push/quiet-hours';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';

function createMemoryKv() {
  const store = new Map<string, string>();
  const metadata = new Map<string, unknown>();
  return {
    store,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number; metadata?: unknown }) {
      store.set(key, value);
      metadata.set(key, opts?.metadata);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      const names = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      return { keys: names.map((name) => ({ name, metadata: metadata.get(name) })), list_complete: true };
    },
  };
}

function createEnv(kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv> } {
  return {
    ENVIRONMENT: 'dev',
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

const EVERY_MINUTE = { cron: '* * * * *' } as ScheduledController;
/** 28 December 2026 is a Monday. */
const at = (time: string, day = '2026-12-28') => vi.setSystemTime(new Date(`${day}T${time}:00+05:30`));

/** Class 1 (Anu, Balu) and class 2 (Anu's sister Cini); a teacher for class 1. */
async function setup(env: TestEnv) {
  const admin = await login(env, 'admin@classsync.school', 'web');
  const ok = async (method: string, path: string, body?: unknown, auth: Auth = admin) => {
    const res = await call(env, auth, method, path, body);
    expect(res.status, `${method} ${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
    return res.body;
  };
  const classes = [];
  for (const name of ['1', '2']) {
    const klass = await ok('POST', '/v1/admin/roster/classes', { name: `Class ${name}`, grade: name });
    const division = await ok('POST', `/v1/admin/roster/classes/${klass.id}/divisions`, { name: 'A' });
    classes.push({ id: klass.id as string, division: division.id as string });
  }
  const contact: Record<string, string> = {};
  for (const name of ['Anitha', 'Biju']) {
    const email = `${name.toLowerCase()}@classsync.school`;
    contact[name] = (
      await ok('POST', '/v1/admin/roster/linked-contacts', { email, display_name: name, password: PASSWORD, phone: '9847011223' })
    ).id;
  }
  const child: Record<string, string> = {};
  for (const [name, klass, parent] of [['Anu', 0, 'Anitha'], ['Balu', 0, 'Biju'], ['Cini', 1, 'Anitha']] as const) {
    const student = await ok('POST', '/v1/admin/roster/students', {
      name,
      admission_no: name,
      class_id: classes[klass]!.id,
      division_id: classes[klass]!.division,
      primary_guardian: { linked_contact_id: contact[parent] },
    });
    child[name] = student.id;
  }
  const parent: Record<string, Auth> = {};
  for (const [name, kid, language] of [['Anitha', 'Anu', 'ml'], ['Biju', 'Balu', 'en']] as const) {
    const auth = await login(env, `${name.toLowerCase()}@classsync.school`, 'mobile');
    await ok('POST', '/v1/mode', { mode: 'LinkedContact' }, auth);
    await ok('PUT', '/v1/me/active-child', { student_id: child[kid] }, auth);
    await ok('PUT', '/v1/linked-contact/notifications/device', { token: `StandInToken[${name}]`, language }, auth);
    parent[name] = auth;
  }
  const staff = await ok('POST', '/v1/admin/roster/teachers', {
    email: 'tara@classsync.school',
    display_name: 'Tara',
    password: PASSWORD,
  });
  const subject = await ok('POST', '/v1/admin/roster/subjects', { name: 'Maths' });
  await ok('POST', '/v1/admin/roster/teaching-assignments', {
    teacher_id: staff.id,
    class_id: classes[0]!.id,
    division_id: classes[0]!.division,
    subject_id: subject.id,
    starts_on: '2026-06-01',
  });
  const teacher = await login(env, 'tara@classsync.school', 'mobile');
  await ok('POST', '/v1/mode', { mode: 'Teacher' }, teacher);
  await ok('PUT', '/v1/teacher/notifications/device', { token: 'StandInToken[Tara]', language: 'en' }, teacher);
  env.KV.store.delete(OUTBOX_KEY);
  /** Who got which alert since the last look. */
  const alerts = () => {
    const sent = JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
    env.KV.store.delete(OUTBOX_KEY);
    return sent.map((m) => ({ ...m, who: /\[(.+)\]/.exec(m.to)![1]! })).sort((a, b) => a.who.localeCompare(b.who));
  };
  const seenBy = async (name: string) => (await ok('GET', '/v1/emergencies', undefined, parent[name]!)).data;
  return { admin, ok, classes, child, contact, parent, teacher, staffId: staff.id as string, subjectId: subject.id as string, alerts, seenBy };
}

const EM = '/v1/admin/emergencies';
const message = (more: object = {}) => ({
  request_id: crypto.randomUUID(),
  kind: 'holiday',
  audience: { type: 'school' },
  text: { en: 'No school today because of heavy rain.', ml: 'കനത്ത മഴ കാരണം ഇന്ന് സ്കൂൾ ഇല്ല.' },
  ...more,
});

describe('F45 — emergency message', () => {
  let env: TestEnv;
  let fx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('05:30');
    env = createEnv();
    fx = await setup(env);
  });
  afterEach(() => vi.useRealTimers());

  const send = async (more: object = {}) => {
    const sent = await fx.ok('POST', EM, message(more));
    expect((await fx.ok('POST', `${EM}/${sent.id}/send-next`)).done).toBe(true);
    return sent;
  };

  it('reaches every family once and every teacher, at night and with alerts switched off', async () => {
    await fx.ok('PUT', '/v1/linked-contact/notifications/preferences', { events: false, chat: false }, fx.parent.Biju);
    await send();
    const alerts = fx.alerts();
    expect(alerts.map((a) => a.who)).toEqual(['Anitha', 'Biju', 'Tara']);
    expect(alerts[0]).toMatchObject({ body: 'കനത്ത മഴ കാരണം ഇന്ന് സ്കൂൾ ഇല്ല.', data: { screen: 'emergency' }, urgent: true });
    expect(alerts[1]!.title).toContain('URGENT');
    expect(await fx.seenBy('Biju')).toMatchObject([{ kind: 'holiday', version: 1, state: 'active', seen_at: null }]);
    expect((await fx.ok('GET', '/v1/emergencies', undefined, fx.teacher)).data).toHaveLength(1);
  });

  it('counts first, and goes only to the chosen classes or bus', async () => {
    const classes = { type: 'classes', class_ids: [fx.classes[1]!.id] };
    expect(await fx.ok('POST', `${EM}/preview`, classes)).toEqual({ children: 1, teachers: expect.any(Number) });
    await send({ kind: 'other', audience: classes });
    expect(fx.alerts().map((a) => a.who)).toEqual(['Anitha', 'Tara']);
    expect(await fx.seenBy('Biju')).toEqual([]);

    const route = await fx.ok('POST', '/v1/admin/bus/routes', { name: 'Route 1' });
    const { stops } = await fx.ok('POST', `/v1/admin/bus/routes/${route.id}/stops`, { name: 'Church', pickup_time: '08:00' });
    await fx.ok('PUT', `/v1/admin/bus/students/${fx.child.Balu}`, { route_id: route.id, stop_id: stops[0].id });
    fx.alerts();
    await send({ kind: 'bus', audience: { type: 'bus_route', route_id: route.id } });
    expect(fx.alerts().map((a) => a.who)).toEqual(['Biju', 'Tara']);
  });

  it('shows the office who has not confirmed, and asks again after an update', async () => {
    const { id } = await send();
    await fx.ok('POST', `/v1/emergencies/${id}/seen`, { version: 1 }, fx.parent.Anitha);
    expect((await fx.seenBy('Anitha'))[0].seen_at).toBeTruthy();
    const waiting = async () =>
      (await fx.ok('GET', `${EM}/${id}/report`)).rows
        .filter((r: { kind: string; seen_at: string | null }) => r.kind === 'family' && !r.seen_at)
        .map((r: { name: string; phone: string }) => [r.name, r.phone]);
    expect(await waiting()).toEqual([['Balu', '9847011223']]);

    fx.alerts();
    const clear = { version: 1, state: 'clear', text: { en: 'School opens at 10.', ml: '' } };
    await fx.ok('POST', `${EM}/${id}/update`, clear);
    await fx.ok('POST', `${EM}/${id}/send-next`);
    const alerts = fx.alerts();
    expect(alerts).toHaveLength(3);
    // No Malayalam was written, so the English is shown.
    expect(alerts[0]!.body).toBe('School opens at 10.');
    expect(await waiting()).toHaveLength(3);
    // A second office page, or a phone that still shows the first text.
    expect((await call(env, fx.admin, 'POST', `${EM}/${id}/update`, clear)).status).toBe(409);
    expect((await call(env, fx.parent.Biju!, 'POST', `/v1/emergencies/${id}/seen`, { version: 1 })).status).toBe(409);
  });

  it('sends a repeated request once, and goes on by itself when the page was closed', async () => {
    const body = message();
    const first = await fx.ok('POST', EM, body);
    expect((await fx.ok('POST', EM, body)).id).toBe(first.id);
    await app.scheduled(EVERY_MINUTE, env);
    expect(fx.alerts()).toEqual([]);
    at('05:32');
    await app.scheduled(EVERY_MINUTE, env);
    expect(fx.alerts()).toHaveLength(3);
    at('05:34');
    await app.scheduled(EVERY_MINUTE, env);
    expect(fx.alerts()).toEqual([]);
  });

  it('is sent in parts when the school is large', async () => {
    const ids = Array.from({ length: 900 }, (_, i) => `gone${i}`);
    env.KV.store.set('roster:list:students', JSON.stringify([...ids, fx.child.Balu]));
    const { id } = await fx.ok('POST', EM, message());
    expect((await fx.ok('POST', `${EM}/${id}/send-next`)).done).toBe(false);
    expect((await fx.ok('POST', `${EM}/${id}/send-next`)).done).toBe(true);
    expect(fx.alerts().map((a) => a.who)).toEqual(['Biju', 'Tara']);
  });

  it('adds the holiday to the calendar, and leaves the app after two days', async () => {
    const holiday = { title: 'Rain holiday', start_date: '2026-12-28', end_date: '2026-12-28' };
    expect((await send({ holiday })).holiday_added).toBe(true);
    const events = (await fx.ok('GET', '/v1/admin/calendar/events')).data;
    expect(events[0]).toMatchObject({ title: 'Rain holiday', kind: 'holiday', published: true });
    at('05:31', '2026-12-30');
    expect((await call(env, fx.admin, 'GET', EM)).body.data[0].ended).toBe(true);
    expect(await fx.seenBy('Biju')).toEqual([]);
  });

  it('only the office can send, and a guardian who lost access does not see it', async () => {
    expect((await call(env, fx.teacher, 'POST', EM, message())).status).toBe(403);
    expect((await call(env, fx.admin, 'POST', EM, message({ text: { en: ' ', ml: '' } }))).status).toBe(422);
    await send();
    const profile = await fx.ok('GET', `/v1/admin/roster/students/${fx.child.Balu}/profile`);
    const links = [...env.KV.store].filter(([k]) => k.startsWith('roster:link:')).map(([, v]) => JSON.parse(v));
    const link = links.find((l) => l.student_id === fx.child.Balu);
    env.KV.store.set(`roster:link:${link.id}`, JSON.stringify({ ...link, is_restricted: true }));
    expect(profile).toBeTruthy();
    expect(await fx.seenBy('Biju')).toEqual([]);
  });
});

describe('F45 — quiet hours', () => {
  const quiet = { from: '21:00', to: '06:00' };
  const none = () => false;

  it('finds the next time an ordinary alert may go', () => {
    const rules = { quiet, office: null, isRestDay: none };
    expect(nextAllowed('2026-12-28T12:00', rules)).toBe('2026-12-28T12:00');
    expect(nextAllowed('2026-12-28T21:00', rules)).toBe('2026-12-29T06:00');
    expect(nextAllowed('2026-12-28T05:59', rules)).toBe('2026-12-28T06:00');
    expect(nextAllowed('2026-12-28T06:00', rules)).toBe('2026-12-28T06:00');
    // Saturday night, Sunday, then a holiday on Monday.
    const isRestDay = (d: string) => ['2026-12-27', '2026-12-28'].includes(d);
    expect(nextAllowed('2026-12-26T22:00', { ...rules, isRestDay })).toBe('2026-12-29T06:00');
    const office = { from: '08:30', to: '16:00' };
    expect(nextAllowed('2026-12-28T16:00', { ...rules, office })).toBe('2026-12-29T08:30');
    expect(nextAllowed('2026-12-28T07:00', { quiet: null, office, isRestDay: none })).toBe('2026-12-28T08:30');
  });

  describe('for a school', () => {
    let env: TestEnv;
    let fx: Awaited<ReturnType<typeof setup>>;
    let threadId: string;
    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      at('12:00');
      env = createEnv();
      fx = await setup(env);
      const body = { student_id: fx.child.Balu, subject_id: fx.subjectId };
      threadId = (await fx.ok('POST', '/v1/chat/threads', body, fx.parent.Biju)).id;
    });
    afterEach(() => vi.useRealTimers());

    const write = (auth: Auth) => fx.ok('POST', `/v1/chat/threads/${threadId}/messages`, { body: 'Hello' }, auth);
    const run = () => app.scheduled(EVERY_MINUTE, env);
    const event = () =>
      fx.ok('POST', '/v1/admin/calendar/events', {
        title: 'Trip',
        body: '',
        start_date: '2027-01-20',
        end_date: '2027-01-20',
        scope: 'school',
        publish: true,
        question: { kind: 'rsvp', answer_by: '2027-01-10', class_ids: null },
      });

    it('a chat message alerts the other side by day, and next morning when it was written at night', async () => {
      await write(fx.parent.Biju!);
      expect(fx.alerts()).toMatchObject([{ who: 'Tara', data: { screen: 'chat' } }]);
      await write(fx.teacher);
      expect(fx.alerts()).toMatchObject([{ who: 'Biju', data: { screen: 'chat', student_id: fx.child.Balu } }]);

      at('22:00');
      await write(fx.teacher);
      await write(fx.teacher);
      await run();
      expect(fx.alerts()).toEqual([]);
      at('06:00', '2026-12-29');
      await run();
      expect(fx.alerts()).toMatchObject([{ who: 'Biju', title: 'New message' }]);
      await run();
      expect(fx.alerts()).toEqual([]);
    });

    it('several alerts become one, and urgent ones do not wait', async () => {
      at('21:30');
      await event();
      await write(fx.teacher);
      expect(fx.alerts()).toEqual([]);
      const mark = { student_id: fx.child.Balu, division_id: fx.classes[0]!.division, date: '2026-12-28', status: 'absent' };
      await fx.ok('POST', '/v1/admin/attendance/override', mark);
      expect(fx.alerts()).toMatchObject([{ who: 'Biju', title: 'Attendance' }]);
      at('06:01', '2026-12-29');
      await run();
      expect(fx.alerts()).toMatchObject([
        { who: 'Anitha', data: { screen: 'events' } },
        { who: 'Biju', data: { screen: 'home' }, title: 'News from the school' },
      ]);
    });

    it('does not tell a guardian who lost access while the alert waited', async () => {
      at('21:30');
      await write(fx.teacher);
      const [key, raw] = [...env.KV.store].find(
        ([k, v]) => k.startsWith('roster:link:') && JSON.parse(v).student_id === fx.child.Balu,
      )!;
      env.KV.store.set(key, JSON.stringify({ ...JSON.parse(raw), is_restricted: true }));
      at('06:01', '2026-12-29');
      await run();
      expect(fx.alerts()).toEqual([]);
    });

    it('waits on Sundays and holidays unless the office switches that off', async () => {
      at('12:00', '2026-12-27');
      await write(fx.teacher);
      expect(fx.alerts()).toEqual([]);
      await fx.ok('PUT', '/v1/admin/quiet-hours', { enabled: true, from: '20:00', to: '07:00', rest_days: false });
      await write(fx.teacher);
      expect(fx.alerts()).toHaveLength(1);
      const wrong = { enabled: true, from: '08:00', to: '07:00', rest_days: false };
      expect((await call(env, fx.admin, 'PUT', '/v1/admin/quiet-hours', wrong)).status).toBe(422);
      expect((await call(env, fx.parent.Biju!, 'PUT', '/v1/admin/quiet-hours', wrong)).status).toBe(403);
    });

    it("keeps to a teacher's own hours, and tells the family", async () => {
      const away = async () => (await fx.ok('GET', `/v1/chat/threads/${threadId}`, undefined, fx.parent.Biju)).teacher_away_until;
      at('17:00');
      expect(await away()).toBeNull();
      const office_hours = { from: '08:30', to: '16:00' };
      await fx.ok('PUT', '/v1/teacher/notifications/office-hours', { office_hours }, fx.teacher);
      expect((await fx.ok('GET', '/v1/teacher/notifications', undefined, fx.teacher)).office_hours).toEqual(office_hours);
      expect(await away()).toBe('2026-12-29T08:30');
      await write(fx.parent.Biju!);
      expect(fx.alerts()).toEqual([]);
      at('08:30', '2026-12-29');
      await run();
      expect(fx.alerts()).toMatchObject([{ who: 'Tara', title: 'New message' }]);
      expect((await fx.ok('GET', `/v1/chat/threads/${threadId}`, undefined, fx.teacher)).teacher_away_until).toBeNull();
    });
  });
});
