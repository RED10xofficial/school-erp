import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';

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

const NEAR = {
  3: "The bus is 3 stops before your child's stop.",
  2: "The bus is 2 stops before your child's stop.",
  1: "Your child's stop is the next one for the bus.",
};
const LATE = "Your child's bus is delayed. Open the app for details.";

describe('F44 live bus tracking', () => {
  let env: TestEnv;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('07:25');
    env = createEnv();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tells each family once, as many stops ahead as they chose', async () => {
    const fx = await setup(env, ['Church', 'Temple', 'Library']);
    await fx.ok('PUT', '/v1/linked-contact/bus/near', { stops: 2 }, fx.parent.Library);
    expect((await call(env, fx.parent.Library!, 'PUT', '/v1/linked-contact/bus/near', { stops: 9 })).status).toBe(422);

    await fx.drive('start', { direction: 'morning' });
    expect(fx.alerts()).toEqual([`Church: ${NEAR[1]}`]);
    at('07:30');
    await fx.at(0);
    expect(fx.alerts()).toEqual([`Temple: ${NEAR[3]}`]);
    // Standing at the stop, or sending the same place again, tells nobody twice.
    await fx.at(0);
    at('07:35');
    await fx.at(1);
    expect(fx.alerts()).toEqual([]);
    at('07:40');
    await fx.at(2);
    expect(fx.alerts()).toEqual([`Library: ${NEAR[2]}`]);
    // A page loaded again carries on with the same trip.
    const again = await fx.drive('start', { direction: 'morning' });
    expect(again.trip.stops.map((s: { state: string }) => s.state)).toEqual(['reached', 'reached', 'reached', 'next', 'ahead']);
    expect(fx.alerts()).toEqual([]);
  });

  it('shows a family the bus, stops away and expected time, and nothing after the trip', async () => {
    const fx = await setup(env, ['Temple']);
    expect((await fx.live('Temple')).trip).toBeNull();
    await fx.drive('start', { direction: 'morning' });
    at('07:41');
    await fx.at(1);
    let live = await fx.live('Temple');
    expect(live.trip.position).toMatchObject(place(1));
    expect(live.trip).toMatchObject({ running: true, delay_minutes: 6 });
    expect(live.trip.child).toEqual({ stop_id: fx.stop.Temple, stops_away: 2, expected: '07:51' });
    expect(live.map.credit).toContain('OpenStreetMap');
    expect(JSON.stringify(live)).not.toContain(fx.child.Temple);

    await fx.drive('end');
    live = await fx.live('Temple');
    expect(live.trip).toMatchObject({ running: false, position: null });
    // Nothing is left of where the bus or the children were.
    const kept = JSON.parse(env.KV.store.get(`bus:trip:${fx.routeId}`)!);
    expect(kept).toMatchObject({ position: null, riders: {} });
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/position', place(2))).body.error.code).toBe('NO_TRIP');
  });

  it('is only for families on that bus, and the driver sees names only during the trip', async () => {
    const fx = await setup(env, ['Church', 'Temple']);
    const start = await fx.drive('start', { direction: 'morning' });
    expect(start.trip.stops.map((s: { children: unknown[] }) => s.children.length)).toEqual([1, 0, 0, 1, 0]);
    await fx.ok('POST', `/v1/admin/bus/students/${fx.child.Church}/end`, {});
    expect((await call(env, fx.parent.Church!, 'GET', '/v1/linked-contact/bus/live')).status).toBe(404);
    expect((await call(env, fx.parent.Temple!, 'GET', '/v1/admin/bus/live')).status).toBe(403);
    expect((await call(env, {}, 'GET', '/v1/driver/bus')).status).toBe(401);
  });

  it('a new link stops the old one, and the key itself is not kept', async () => {
    const fx = await setup(env, []);
    expect([...env.KV.store.entries()].flat().join()).not.toContain(fx.driver['X-Driver-Key']);
    const { key } = await fx.ok('POST', `/v1/admin/bus/routes/${fx.routeId}/driver-link`);
    expect((await call(env, fx.driver, 'GET', '/v1/driver/bus')).status).toBe(401);
    expect((await call(env, { 'X-Driver-Key': key }, 'GET', '/v1/driver/bus')).status).toBe(200);
    expect(JSON.stringify(await fx.ok('GET', '/v1/admin/bus/routes'))).not.toContain('hash');
    await fx.ok('DELETE', `/v1/admin/bus/routes/${fx.routeId}/driver-link`);
    expect((await call(env, { 'X-Driver-Key': key }, 'GET', '/v1/driver/bus')).status).toBe(401);
  });

  it('a late bus is noticed without the driver, once, for the stops still to come', async () => {
    const fx = await setup(env, ['Church', 'Library']);
    await fx.drive('start', { direction: 'morning' });
    await fx.at(0);
    fx.alerts();
    at('07:44');
    await fx.ok('POST', '/v1/driver/bus/position', { lat: 10.005, lng: 76.2 }, fx.driver);
    expect(fx.alerts()).toEqual([]);
    at('07:46');
    await fx.ok('POST', '/v1/driver/bus/position', { lat: 10.006, lng: 76.2 }, fx.driver);
    expect(fx.alerts()).toEqual([`Library: ${LATE}`]);
    at('07:50');
    await fx.at(1);
    expect(fx.alerts()).toEqual([`Library: ${NEAR[3]}`]);
  });

  it('the driver reports late, a breakdown and all well again', async () => {
    const fx = await setup(env, ['Church', 'Library']);
    await fx.drive('start', { direction: 'morning' });
    fx.alerts();
    await fx.drive('report', { kind: 'late', minutes: 20 });
    expect(fx.alerts()).toEqual([`Church: ${LATE}`, `Library: ${LATE}`]);
    expect((await fx.live('Library')).route).toMatchObject({ service_status: 'delayed', status_minutes: 20 });
    await fx.drive('report', { kind: 'late', minutes: 20 });
    expect(fx.alerts()).toEqual([]);
    await fx.drive('report', { kind: 'breakdown' });
    expect(fx.alerts()[0]).toContain('broken down');
    await fx.drive('report', { kind: 'normal' });
    expect(fx.alerts()).toHaveLength(2);
    expect((await fx.live('Library')).route.service_status).toBe('normal');

    // Late ends with the trip; a breakdown stays until the next one starts.
    await fx.drive('report', { kind: 'breakdown' });
    await fx.drive('end');
    expect((await fx.live('Library')).route.service_status).toBe('breakdown');
    await fx.drive('start', { direction: 'afternoon' });
    expect((await fx.live('Library')).route.service_status).toBe('normal');
  });

  it('a changed route tells the families of a left-out stop apart, and can be taken back', async () => {
    const fx = await setup(env, ['Church', 'Market', 'Library']);
    await fx.drive('start', { direction: 'morning' });
    fx.alerts();
    await fx.drive('report', { kind: 'route_changed', skipped: [fx.stop.Market, fx.stop.Bridge] });
    expect(fx.alerts()).toEqual([
      "Church: Your child's bus takes a different way today. Open the app for details.",
      `Library: ${NEAR[3]}`,
      "Library: Your child's bus takes a different way today. Open the app for details.",
      "Market: The bus will not come to your child's stop today. Open the app for details.",
    ]);
    expect((await fx.live('Market')).trip.child).toMatchObject({ stops_away: null, expected: null });
    // Driving past a left-out stop does not count as being there.
    await fx.at(1);
    expect((await fx.live('Market')).trip.stops[1].state).toBe('skipped');
    await fx.drive('report', { kind: 'normal' });
    expect(fx.alerts()).toContain("Market: The bus will come to your child's stop today after all.");
  });

  it('counts a stop only when near it with a good signal, and lets the driver tap it', async () => {
    const fx = await setup(env, ['Library']);
    await fx.drive('start', { direction: 'morning' });
    const states = async () => (await fx.live('Library')).trip.stops.map((s: { state: string }) => s.state);
    await fx.ok('POST', '/v1/driver/bus/position', { ...place(0), accuracy: 900 }, fx.driver);
    // The road passes the last stop early: not yet.
    await fx.at(4);
    expect(await states()).toEqual(['next', 'ahead', 'ahead', 'ahead', 'ahead']);
    await fx.drive('reached', { stop_id: fx.stop.Market });
    expect(await states()).toEqual(['reached', 'reached', 'next', 'ahead', 'ahead']);
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/reached', { stop_id: fx.stop.Church })).status).toBe(404);
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/position', { lat: 200, lng: 0 })).status).toBe(422);
  });

  it('goes the other way in the afternoon and stops telling families whose child got off', async () => {
    const fx = await setup(env, ['Church', 'Library']);
    at('16:00');
    const start = await fx.drive('start', { direction: 'afternoon' });
    expect(start.trip.stops[0].name).toBe('Library');
    await fx.at(4);
    fx.alerts();
    await fx.drive('report', { kind: 'breakdown' });
    expect(fx.alerts()).toEqual(["Church: Your child's bus has broken down. Open the app for details."]);
  });

  it('the office sees every bus and can end a forgotten trip, which also ends by itself', async () => {
    const fx = await setup(env, ['Church']);
    await fx.drive('start', { direction: 'morning' });
    await fx.drive('report', { kind: 'late', minutes: 10 });
    await fx.at(1);
    const live = (await fx.ok('GET', '/v1/admin/bus/live')).data[0];
    expect(live).toMatchObject({ name: 'Route 1', service_status: 'delayed', trip: { running: true, position: place(1) } });
    await fx.ok('POST', `/v1/admin/bus/routes/${fx.routeId}/end-trip`);
    expect((await fx.ok('GET', '/v1/admin/bus/live')).data[0]).toMatchObject({ service_status: 'normal', trip: { running: false } });
    await fx.drive('start', { direction: 'morning' });
    await fx.drive('report', { kind: 'late', minutes: 10 });
    at('12:00');
    expect((await fx.live('Church')).trip).toMatchObject({ running: false, position: null });
    at('20:00');
    expect((await fx.live('Church')).route.service_status).toBe('normal');
  });

  it('tells the families when the office changes their stop, its time or its place', async () => {
    const fx = await setup(env, ['Church', 'Temple']);
    const stopPath = `/v1/admin/bus/routes/${fx.routeId}/stops/${fx.stop.Church}`;
    await fx.ok('PATCH', stopPath, { name: 'Old church', pickup_time: '07:30' });
    expect(fx.alerts()).toEqual([]);
    await fx.ok('PATCH', stopPath, { pickup_time: '07:20' });
    await fx.ok('PUT', `/v1/admin/bus/students/${fx.child.Temple}`, { route_id: fx.routeId, stop_id: fx.stop.Library });
    const text = "Your child's bus stop, or its time or place, has changed. Open the app for details.";
    expect(fx.alerts()).toEqual([`Church: ${text}`, `Temple: ${text}`]);
    expect((await call(env, fx.admin, 'PATCH', stopPath, { location: { lat: 'x', lng: 1 } })).status).toBe(422);
  });
});
