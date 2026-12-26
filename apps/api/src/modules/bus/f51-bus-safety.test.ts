import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { countStudentRides, eraseStudentRides } from './boarding-store';

function createMemoryKv() {
  // F45 — alerts must not wait because the tests run at night or on a Sunday.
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

const DAY = '2026-12-28';
const at = (time: string) => vi.setSystemTime(new Date(`${DAY}T${time}:00+05:30`));

/** Five stops going north, about 1.1 km apart. */
const STOPS = ['Church', 'Market', 'Bridge', 'Temple', 'Library'];
const place = (i: number) => ({ lat: 10 + i * 0.01, lng: 76.2 });
const TIMES = ['07:30', '07:35', '07:40', '07:45', '07:50'];

/** A child at every stop named in `riders`, each with a parent whose phone gets alerts. */
async function setup(env: TestEnv, riders: string[]) {
  const admin = await login(env, 'admin@classsync.school', 'web');
  const ok = async (method: string, path: string, body?: unknown, auth: Auth = admin) => {
    const res = await call(env, auth, method, path, body);
    expect(res.status, `${method} ${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
    return res.body;
  };
  const klass = await ok('POST', '/v1/admin/roster/classes', { name: 'Class 4', grade: '4' });
  const division = await ok('POST', `/v1/admin/roster/classes/${klass.id}/divisions`, { name: 'A' });
  const { id: routeId } = await ok('POST', '/v1/admin/bus/routes', { name: 'Route 1' });
  let route: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const [i, name] of STOPS.entries()) {
    route = await ok('POST', `/v1/admin/bus/routes/${routeId}/stops`, { name, pickup_time: TIMES[i], location: place(i) });
  }
  const stop = Object.fromEntries(route.stops.map((s: { id: string; name: string }) => [s.name, s.id])) as Record<string, string>;
  const parent: Record<string, Auth> = {};
  const child: Record<string, string> = {};
  for (const name of riders) {
    const email = `bus.${name.toLowerCase()}@classsync.school`;
    const contact = await ok('POST', '/v1/admin/roster/linked-contacts', { email, display_name: name, password: PASSWORD });
    const student = await ok('POST', '/v1/admin/roster/students', {
      name: `Child ${name}`,
      admission_no: name,
      class_id: klass.id,
      division_id: division.id,
      primary_guardian: { linked_contact_id: contact.id },
    });
    child[name] = student.id;
    await ok('PUT', `/v1/admin/bus/students/${student.id}`, { route_id: routeId, stop_id: stop[name] });
    parent[name] = await login(env, email, 'mobile');
    await ok('POST', '/v1/mode', { mode: 'LinkedContact' }, parent[name]);
    await ok('PUT', '/v1/me/active-child', { student_id: student.id }, parent[name]);
    const device = { token: `StandInToken[${name}]`, language: 'en' };
    await ok('PUT', '/v1/linked-contact/notifications/device', device, parent[name]);
  }
  const { key } = await ok('POST', `/v1/admin/bus/routes/${routeId}/driver-link`);
  const driver = { 'X-Driver-Key': key as string };
  env.KV.store.delete(OUTBOX_KEY);
  return {
    admin,
    parent,
    child,
    stop,
    routeId: routeId as string,
    driver,
    ok,
    drive: (path: string, body: unknown = {}) => ok('POST', `/v1/driver/bus/${path}`, body, driver),
    at: (i: number) => ok('POST', '/v1/driver/bus/position', { ...place(i), accuracy: 10 }, driver),
    live: (name: string) => ok('GET', '/v1/linked-contact/bus/live', undefined, parent[name]!),
    /** Who was told what since the last look: "Temple: The bus is 3 stops…". */
    alerts: () => {
      const sent = JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
      env.KV.store.delete(OUTBOX_KEY);
      return sent.map((m) => `${m.to.slice(13, -1)}: ${m.body}`).sort();
    },
  };
}

const ON = 'Your child is on the school bus.';
const OFF = 'Your child got off the school bus.';
const AT_SCHOOL = 'Your child has reached school by bus.';
const MISSED = 'Your child did not get on the school bus. Open the app for details.';
const news = (list: string[]) => list.filter((a) => !/stops before|next one for the bus/.test(a));

describe('F51 bus safety', () => {
  let env: TestEnv;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('07:25');
    env = createEnv();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const start = async (fx: Awaited<ReturnType<typeof setup>>, direction = 'morning') => {
    const view = await fx.drive('start', { direction });
    news(fx.alerts());
    return view;
  };
  const list = (fx: Awaited<ReturnType<typeof setup>>, place: string, ticked: string[]) =>
    fx.drive('list', { place, ticked: ticked.map((n) => fx.child[n]) });
  const handled = (fx: Awaited<ReturnType<typeof setup>>, body: object) =>
    call(env, fx.admin, 'POST', '/v1/admin/bus/alerts/handled', body);

  it('tells families who got on, who did not, and when they reach school', async () => {
    const fx = await setup(env, ['Church', 'Market', 'Temple']);
    const view = await start(fx);
    expect(view.trip.stops[0].children).toEqual([
      { id: fx.child.Church, name: 'Child Church', class_label: 'Class 4 A', expected: true, state: null },
    ]);
    await fx.drive('reached', { stop_id: fx.stop.Church });
    let now = await list(fx, fx.stop.Church!, ['Church']);
    expect(now.trip).toMatchObject({ on_bus: 1 });
    expect(now.trip.stops[0]).toMatchObject({ listed: true, children: [{ state: 'on' }] });
    expect(news(fx.alerts())).toEqual([`Church: ${ON}`]);
    // The same list again is no news.
    await list(fx, fx.stop.Church!, ['Church']);
    expect(news(fx.alerts())).toEqual([]);

    at('07:36');
    await fx.drive('reached', { stop_id: fx.stop.Market });
    await list(fx, fx.stop.Market!, []);
    expect(news(fx.alerts())).toEqual([`Market: ${MISSED}`]);
    const office = await fx.ok('GET', '/v1/admin/bus/alerts');
    expect(office.missed).toMatchObject([
      { route_name: 'Route 1', stop_name: 'Market', direction: 'morning', student: { name: 'Child Market', class_name: 'Class 4' } },
    ]);
    expect((await fx.live('Market')).rides.morning).toMatchObject({ state: 'missed' });

    // Came running: the correction reaches the family and the office.
    now = await list(fx, fx.stop.Market!, ['Market']);
    expect(news(fx.alerts())).toEqual([`Market: ${ON}`]);
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).missed).toEqual([]);
    expect(now.trip.on_bus).toBe(2);

    const day = await fx.ok('GET', `/v1/admin/bus/boarding?route_id=${fx.routeId}&date=${DAY}`);
    expect(day.data.map((r: any) => [r.student.name, r.stop_name, r.ride?.state ?? null])).toEqual([ // eslint-disable-line @typescript-eslint/no-explicit-any
      ['Child Church', 'Church', 'on'],
      ['Child Market', 'Market', 'on'],
      ['Child Temple', 'Temple', null],
    ]);

    at('08:10');
    // Nobody may be left in the bus.
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/end', {})).body.error.code).toBe('CHILDREN_ON_BUS');
    const ended = await fx.drive('end', { all_off: true });
    expect(ended.trip).toBeNull();
    expect(news(fx.alerts())).toEqual([`Church: ${AT_SCHOOL}`, `Market: ${AT_SCHOOL}`]);
    // Names and marks leave the trip with its end; the family still sees today's.
    expect(env.KV.store.get(`bus:trip:${fx.routeId}`)).not.toContain('Child');
    expect((await fx.live('Church')).rides.morning).toMatchObject({ state: 'off', on_at: `${DAY}T02:00:00.000Z`.replace('02:00', '01:55') });
    const home = await fx.ok('GET', '/v1/linked-contact/today', undefined, fx.parent.Church);
    expect(home.bus.ride).toMatchObject({ direction: 'morning', state: 'off' });
  });

  it('does not take a stop the bus has not reached, or leaves out, as a child who did not come', async () => {
    const fx = await setup(env, ['Church', 'Market', 'Temple']);
    await start(fx);
    await list(fx, fx.stop.Church!, []);
    await fx.drive('reached', { stop_id: fx.stop.Church });
    await fx.drive('report', { kind: 'route_changed', skipped: [fx.stop.Market] });
    fx.alerts();
    await fx.drive('reached', { stop_id: fx.stop.Bridge });
    await list(fx, fx.stop.Market!, []);
    expect(news(fx.alerts())).toEqual([]);
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).missed).toEqual([]);
    // The office sees which stop the driver never sent a list for.
    const live = await fx.ok('GET', '/v1/admin/bus/live');
    expect(live.data[0].trip.boarding).toEqual({ children: 3, on: 0, off: 0, missed: 0, not_listed: ['Church'] });
    // Children of another bus, or a made-up id, are refused.
    const wrong = { place: fx.stop.Church, ticked: ['stu_other'] };
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/list', wrong)).status).toBe(404);
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/list', { place: 'school', ticked: [] })).status).toBe(404);
  });

  it('leaves out children on leave, also when leave is approved during the trip', async () => {
    const fx = await setup(env, ['Church', 'Market', 'Temple']);
    const mark = (name: string, more: object) => {
      const student = JSON.parse(env.KV.store.get(`roster:student:${fx.child[name]}`)!);
      const key = `attendance:mark:${student.division_id}:${DAY}:${student.id}`;
      env.KV.store.set(key, JSON.stringify({ student_id: student.id, division_id: student.division_id, date: DAY, ...more }));
    };
    mark('Church', { status: 'leave' });
    mark('Temple', { status: 'unmarked', half_leave: 'afternoon' });
    const view = await fx.drive('start', { direction: 'morning' });
    // Not even "the bus is near", and the driver only sees that the child is not expected.
    expect(fx.alerts().filter((a) => a.startsWith('Church'))).toEqual([]);
    expect(view.trip.stops[0].children[0]).toMatchObject({ expected: false });
    expect(JSON.stringify(view.trip)).not.toContain('leave');
    expect(view.trip.stops[3].children[0]).toMatchObject({ expected: true });
    await fx.drive('reached', { stop_id: fx.stop.Market });
    fx.alerts();
    mark('Market', { status: 'leave' });
    await list(fx, fx.stop.Church!, []);
    await list(fx, fx.stop.Market!, []);
    expect(news(fx.alerts())).toEqual([]);
    // One who comes all the same is on the bus like the others.
    await list(fx, fx.stop.Church!, ['Church']);
    expect(news(fx.alerts())).toEqual([`Church: ${ON}`]);
  });

  it('checks children on at school and off at their stops in the afternoon', async () => {
    const fx = await setup(env, ['Church', 'Market', 'Temple']);
    at('15:30');
    await start(fx, 'afternoon');
    await list(fx, 'school', ['Church', 'Temple']);
    expect(news(fx.alerts())).toEqual([`Church: ${ON}`, `Market: ${MISSED}`, `Temple: ${ON}`]);
    await fx.drive('reached', { stop_id: fx.stop.Temple });
    // Not ticked: still on the bus, and not a missing child.
    await list(fx, fx.stop.Temple!, []);
    expect(news(fx.alerts())).toEqual([]);
    await list(fx, fx.stop.Temple!, ['Temple']);
    expect(news(fx.alerts())).toEqual([`Temple: ${OFF}`]);
    // Ticked by mistake.
    await list(fx, fx.stop.Temple!, []);
    expect(news(fx.alerts())).toEqual([`Temple: ${ON}`]);
    await list(fx, fx.stop.Temple!, ['Temple']);
    fx.alerts();
    // A child who is not on the bus hears no more about it.
    await fx.drive('report', { kind: 'breakdown' });
    expect(fx.alerts().map((a) => a.split(':')[0])).toEqual(['Church']);
    // "All off" is only for the arrival at school; the office can always end a trip.
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/end', { all_off: true })).status).toBe(409);
    await fx.ok('POST', `/v1/admin/bus/routes/${fx.routeId}/end-trip`);
    expect((await fx.live('Church')).rides.afternoon).toMatchObject({ state: 'on', off_at: null });
  });

  it('keeps the marks when a trip is ended too early and started again', async () => {
    const fx = await setup(env, ['Church', 'Market']);
    await start(fx);
    await fx.drive('reached', { stop_id: fx.stop.Church });
    await list(fx, fx.stop.Church!, []);
    await fx.drive('end');
    fx.alerts();
    const again = await fx.drive('start', { direction: 'morning' });
    expect(again.trip.stops[0]).toMatchObject({ listed: true, children: [{ state: 'missed' }] });
    await fx.drive('reached', { stop_id: fx.stop.Church });
    await list(fx, fx.stop.Church!, []);
    expect(news(fx.alerts())).toEqual([]);
  });

  it('tells a family that its child did not get on even with bus alerts turned off', async () => {
    const fx = await setup(env, ['Church', 'Market']);
    for (const name of ['Church', 'Market']) {
      await fx.ok('PUT', '/v1/linked-contact/notifications/preferences', { bus: false }, fx.parent[name]);
    }
    await start(fx);
    await fx.drive('reached', { stop_id: fx.stop.Church });
    await fx.drive('reached', { stop_id: fx.stop.Market });
    await list(fx, fx.stop.Church!, ['Church']);
    await list(fx, fx.stop.Market!, []);
    expect(fx.alerts()).toEqual([`Market: ${MISSED}`]);
  });

  it('brings an SOS with the place to the office until it is handled', async () => {
    const fx = await setup(env, ['Church']);
    // Also without a trip, and without a place.
    expect((await fx.drive('sos')).sos).toMatchObject({ handled_at: null, cancelled_at: null });
    let office = await fx.ok('GET', '/v1/admin/bus/alerts');
    expect(office.sos).toMatchObject([{ route_name: 'Route 1', position: null }]);
    const first = office.sos[0].at;
    // Sent again with a place: the same call.
    at('07:26');
    await fx.drive('sos', { position: place(1) });
    office = await fx.ok('GET', '/v1/admin/bus/alerts');
    expect(office.sos).toMatchObject([{ at: first, position: place(1) }]);
    // On the road the bus is followed.
    await start(fx);
    await fx.at(2);
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).sos[0].position).toEqual(place(2));
    // A mistake still has to be looked at.
    expect((await fx.drive('sos/cancel')).sos.cancelled_at).not.toBeNull();
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).sos).toHaveLength(1);
    expect((await handled(fx, { kind: 'sos', route_id: fx.routeId, at: '2020-01-01' })).status).toBe(404);
    expect((await handled(fx, { kind: 'sos', route_id: fx.routeId, at: first })).status).toBe(200);
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).sos).toEqual([]);
    expect((await fx.ok('GET', '/v1/driver/bus', undefined, fx.driver)).sos.handled_at).not.toBeNull();
    // Help needed again.
    at('07:40');
    await fx.drive('sos');
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).sos).toMatchObject([{ position: place(2) }]);
  });

  it('is for the office only, and lets it settle a missed child and set its phone number', async () => {
    const fx = await setup(env, ['Church']);
    const parent = fx.parent.Church!;
    for (const path of ['alerts', `boarding?route_id=${fx.routeId}&date=${DAY}`]) {
      expect((await call(env, parent, 'GET', `/v1/admin/bus/${path}`)).status).toBe(403);
      expect((await call(env, fx.driver, 'GET', `/v1/admin/bus/${path}`)).status).toBe(401);
    }
    expect((await call(env, {}, 'POST', '/v1/driver/bus/sos', {})).status).toBe(401);
    await start(fx);
    await fx.drive('reached', { stop_id: fx.stop.Church });
    await list(fx, fx.stop.Church!, []);
    const [missed] = (await fx.ok('GET', '/v1/admin/bus/alerts')).missed;
    expect((await handled(fx, { kind: 'missed', ...missed })).status).toBe(200);
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).missed).toEqual([]);

    expect((await call(env, fx.admin, 'PUT', '/v1/admin/bus/office-phone', { phone: 'call me' })).status).toBe(422);
    await fx.ok('PUT', '/v1/admin/bus/office-phone', { phone: '0484 123 4567' });
    expect((await fx.ok('GET', '/v1/driver/bus', undefined, fx.driver)).office_phone).toBe('0484 123 4567');
    const old = `/v1/admin/bus/boarding?route_id=${fx.routeId}&date=2026-01-01`;
    expect((await call(env, fx.admin, 'GET', old)).status).toBe(422);
  });

  it('erases a child\'s bus records', async () => {
    const fx = await setup(env, ['Church', 'Market']);
    await start(fx);
    await fx.drive('reached', { stop_id: fx.stop.Market });
    await list(fx, fx.stop.Church!, []);
    await list(fx, fx.stop.Market!, ['Market']);
    const kv = env.KV as unknown as KVNamespace;
    expect(await countStudentRides(kv, fx.child.Church!)).toBe(1);
    expect(await eraseStudentRides(kv, fx.child.Church!, new OpBudget(2))).toEqual({ deleted: 0, complete: false });
    expect(await eraseStudentRides(kv, fx.child.Church!, new OpBudget(100))).toEqual({ deleted: 1, complete: true });
    expect([...env.KV.store.keys()].filter((k) => /bus:(ride|alert)/.test(k))).toHaveLength(1);
  });
});
