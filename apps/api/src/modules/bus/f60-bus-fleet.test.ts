import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { eraseStudentBus } from './bus-store';
import { getFleet, tidyFleet } from './fleet-store';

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

const NO_PAPERS = { fitness: null, insurance: null, permit: null, pollution: null, tax: null };

describe('F60 buses, drivers and offers', () => {
  let env: TestEnv;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('07:25');
    env = createEnv();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  type Fx = Awaited<ReturnType<typeof setup>>;
  const office = (fx: Fx, method: string, path: string, body?: unknown) =>
    call(env, fx.admin, method, `/v1/admin/bus/${path}`, body);
  const addDriver = async (fx: Fx, name: string, more: object = {}) => {
    const body = { name, phone: '94470 11111', licence_until: null, route_id: null, ...more };
    const { drivers } = await fx.ok('POST', '/v1/admin/bus/drivers', body);
    return (drivers as { id: string; name: string }[]).find((d) => d.name === name)!.id;
  };
  const queued = (fx: Fx, path: string, body: object, ago: number, trip: string) =>
    app.request(
      `/v1/driver/bus/${path}`,
      {
        method: 'POST',
        headers: { ...json(fx.driver), 'X-Tapped-Ago': String(ago), 'X-Trip': trip },
        body: JSON.stringify(body),
      },
      env,
    );

  it('reminds the office of papers that run out within 30 days', async () => {
    const fx = await setup(env, []);
    const vehicle = { number: 'kl 07 ab 1234', route_id: fx.routeId, papers: { ...NO_PAPERS, fitness: '2026-12-27', insurance: '2027-01-27', permit: '2027-01-28' }, vidya: ['device'] };
    const saved = await fx.ok('POST', '/v1/admin/bus/vehicles', vehicle);
    expect(saved.vehicles[0]).toMatchObject({ number: 'KL 07 AB 1234', vidya: ['device'] });
    await addDriver(fx, 'Suresh Kumar', { licence_until: '2026-12-28', route_id: fx.routeId });
    const { due } = await fx.ok('GET', '/v1/admin/bus/fleet');
    expect(due.map((d: { name: string; paper: string; days: number }) => [d.name, d.paper, d.days])).toEqual([
      ['KL 07 AB 1234', 'fitness', -1],
      ['Suresh Kumar', 'licence', 0],
      ['KL 07 AB 1234', 'insurance', 30],
    ]);
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).fleet).toEqual({ papers: 3, papers_expired: 1, leaves: 0 });

    expect((await office(fx, 'POST', 'vehicles', { ...vehicle, number: 'KL07AB1234', route_id: null })).body.error.code).toBe('SAME_NUMBER');
    expect((await office(fx, 'POST', 'vehicles', { ...vehicle, number: 'KL 1' })).body.error.code).toBe('ROUTE_TAKEN');
    expect((await office(fx, 'POST', 'vehicles', { ...vehicle, papers: { ...NO_PAPERS, tax: '2027-02-31' } })).status).toBe(422);
    const id = saved.vehicles[0].id;
    await fx.ok('PUT', `/v1/admin/bus/vehicles/${id}`, { ...vehicle, papers: NO_PAPERS });
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).fleet.papers).toBe(1);
    expect((await fx.ok('DELETE', `/v1/admin/bus/vehicles/${id}`)).vehicles).toEqual([]);
  });

  it('only the office can open the list, never a parent', async () => {
    const fx = await setup(env, ['Church']);
    expect((await call(env, fx.parent.Church!, 'GET', '/v1/admin/bus/fleet')).status).toBe(403);
    expect((await call(env, fx.parent.Church!, 'POST', `/v1/admin/bus/routes/${fx.routeId}/guardian-phones`)).status).toBe(403);
    expect((await call(env, {}, 'GET', '/v1/admin/bus/fleet')).status).toBe(401);
  });

  it('a relief driver can drive only on the given days, and the usual driver not on them', async () => {
    const fx = await setup(env, ['Church']);
    await addDriver(fx, 'Suresh', { route_id: fx.routeId });
    const relief = await addDriver(fx, 'Biju Thomas');
    const added = await fx.ok('POST', '/v1/admin/bus/relief', { route_id: fx.routeId, driver_id: relief, from: '2026-12-29', to: '2026-12-30' });
    expect(JSON.stringify(added.covers)).not.toContain('hash');
    expect(fx.alerts()).toEqual(['Church: Another driver will drive your child\'s bus for a short time. Open the app to see the days.']);
    const bus = await fx.ok('GET', '/v1/linked-contact/bus', undefined, fx.parent.Church!);
    expect(bus.enrolment.relief).toEqual({ from: '2026-12-29', to: '2026-12-30', driver: 'Biju' });
    expect(JSON.stringify(bus)).not.toMatch(/Thomas|94470/);

    const biju = { 'X-Driver-Key': added.key as string };
    const drive = (auth: Auth, path: string, body: object) => call(env, auth, 'POST', `/v1/driver/bus/${path}`, body);
    expect((await call(env, biju, 'GET', '/v1/driver/bus')).body).toMatchObject({ access: 'not_yet', trip: null, leaves: null });
    expect((await drive(biju, 'start', { direction: 'morning' })).body.error.code).toBe('RESTING');

    vi.setSystemTime(new Date('2026-12-29T07:25:00+05:30'));
    expect((await drive(biju, 'start', { direction: 'morning' })).body.trip.stops[0].children).toHaveLength(1);
    // The children of today are not shown to the driver who is away.
    const away = (await call(env, fx.driver, 'GET', '/v1/driver/bus')).body;
    expect(away).toMatchObject({ access: 'relief_drives', trip: null });
    expect(JSON.stringify(away)).not.toContain('Child Church');
    expect((await drive(fx.driver, 'position', place(0))).status).toBe(409);
    // Nobody takes a driver out of the list while they drive.
    expect((await office(fx, 'DELETE', `drivers/${relief}`)).body.error.code).toBe('TRIP_RUNNING');

    vi.setSystemTime(new Date('2026-12-31T07:25:00+05:30'));
    expect((await call(env, biju, 'GET', '/v1/driver/bus')).status).toBe(401);
    expect((await drive(fx.driver, 'start', { direction: 'morning' })).status).toBe(200);
  });

  it('refuses relief that cannot work', async () => {
    const fx = await setup(env, []);
    const own = await addDriver(fx, 'Own', { route_id: fx.routeId });
    const biju = await addDriver(fx, 'Biju', { licence_until: '2027-01-02' });
    const cover = async (driver_id: string, from: string, to: string) =>
      (await office(fx, 'POST', 'relief', { route_id: fx.routeId, driver_id, from, to })).body.error?.code ?? 'ok';
    expect(await cover(own, '2026-12-29', '2026-12-29')).toBe('OWN_ROUTE');
    expect(await cover(biju, '2026-12-27', '2026-12-29')).toBe('BAD_DAYS');
    expect(await cover(biju, '2026-12-29', '2027-03-29')).toBe('BAD_DAYS');
    expect(await cover(biju, '2027-01-01', '2027-01-03')).toBe('LICENCE');
    expect(await cover(biju, '2026-12-29', '2026-12-30')).toBe('ok');
    expect(await cover(await addDriver(fx, 'Third'), '2026-12-30', '2026-12-31')).toBe('COVERED');
    const [{ id }] = (await fx.ok('GET', '/v1/admin/bus/fleet')).covers;
    expect((await fx.ok('DELETE', `/v1/admin/bus/relief/${id}`)).covers).toEqual([]);
  });

  it('a driver who leaves is deleted with their leave, relief days and link', async () => {
    const fx = await setup(env, []);
    const suresh = await addDriver(fx, 'Suresh', { route_id: fx.routeId });
    await fx.drive('leave', { from: '2026-12-30', to: '2026-12-30' });
    await fx.ok('DELETE', `/v1/admin/bus/drivers/${suresh}`);
    expect((await call(env, fx.driver, 'GET', '/v1/driver/bus')).status).toBe(401);
    expect(JSON.stringify([...env.KV.store].filter(([k]) => k.startsWith('bus:') || k.startsWith('audit')))).not.toContain('Suresh');
    expect((await getFleet(env.KV as unknown as KVNamespace)).leaves).toEqual([]);
  });

  it('a driver asks for leave without a reason, the office answers, and it goes after 90 days', async () => {
    const fx = await setup(env, []);
    await addDriver(fx, 'Suresh', { route_id: fx.routeId });
    const days = { from: '2026-12-30', to: '2026-12-31' };
    await fx.drive('leave', { ...days, reason: 'fever' });
    const view = await fx.drive('leave', days);
    expect(view.leaves).toMatchObject([{ ...days, status: 'open' }]);
    expect(env.KV.store.get('bus:fleet')).not.toContain('fever');
    expect((await fx.ok('GET', '/v1/admin/bus/alerts')).fleet.leaves).toBe(1);
    expect((await call(env, fx.driver, 'POST', '/v1/driver/bus/leave', { from: '2026-12-27', to: '2026-12-27' })).status).toBe(422);

    await fx.ok('POST', `/v1/admin/bus/driver-leave/${view.leaves[0].id}/answer`, { decision: 'approve', note: 'Get well' });
    expect((await fx.ok('GET', '/v1/driver/bus', undefined, fx.driver)).leaves).toMatchObject([{ status: 'approved', note: 'Get well' }]);
    expect((await call(env, fx.driver, 'DELETE', `/v1/driver/bus/leave/${view.leaves[0].id}`)).status).toBe(404);

    vi.setSystemTime(new Date('2027-04-15T02:00:00+05:30'));
    await tidyFleet(env.KV as unknown as KVNamespace);
    expect((await getFleet(env.KV as unknown as KVNamespace)).leaves).toEqual([]);
  });

  it('taps made without internet count at the time of the tap, once, and only for their own trip', async () => {
    const fx = await setup(env, ['Church', 'Temple']);
    const { trip } = await fx.drive('start', { direction: 'morning' });
    fx.alerts();
    at('08:00');
    const reached = { stop_id: fx.stop.Church };
    const list = { place: fx.stop.Church, ticked: [fx.child.Church] };
    expect((await queued(fx, 'reached', reached, 28 * 60, trip.started_at)).status).toBe(200);
    expect((await queued(fx, 'reached', reached, 28 * 60, trip.started_at)).status).toBe(200);
    expect((await queued(fx, 'list', list, 27 * 60, trip.started_at)).status).toBe(200);
    expect((await queued(fx, 'list', list, 27 * 60, trip.started_at)).status).toBe(200);
    // Told once that the child is on the bus, and nothing outdated about how near it is.
    expect(fx.alerts()).toEqual(['Church: Your child is on the school bus.']);
    const { rides } = await fx.live('Church');
    expect(new Date(rides.morning.on_at).toISOString()).toBe(new Date(`${DAY}T07:33:00+05:30`).toISOString());
    // Older than the trip: the trip's start is the earliest it can be.
    expect((await queued(fx, 'list', { ...list, ticked: [] }, 10 * 3600, trip.started_at)).status).toBe(200);
    expect((await fx.live('Church')).rides.morning.missed_at).toBe(trip.started_at);
    expect((await queued(fx, 'reached', { stop_id: fx.stop.Market }, 60, '2026-12-27T02:00:00.000Z')).status).toBe(409);
  });

  const ask = (fx: Fx, body: object) => fx.ok('POST', '/v1/linked-contact/bus/requests', body, fx.parent.Church!);
  const parentBus = (fx: Fx) => fx.ok('GET', '/v1/linked-contact/bus', undefined, fx.parent.Church!);

  it('a place on the map is rough, only for the office, and gone once it is not needed', async () => {
    const fx = await setup(env, ['Church']);
    const { id } = await ask(fx, { type: 'new_stop', place_text: 'Mill road', place: { lat: 10.123456, lng: 76.234567 } });
    const requests = async () => (await fx.ok('GET', '/v1/admin/bus/requests')).data;
    expect((await requests())[0].place).toEqual({ lat: 10.123, lng: 76.235 });
    const mine = await parentBus(fx);
    expect(mine.requests[0].has_place).toBe(true);
    expect(JSON.stringify([...env.KV.store.values()])).not.toContain('10.123456');

    await fx.ok('DELETE', `/v1/linked-contact/bus/requests/${id}/place`, undefined, fx.parent.Church!);
    expect((await requests())[0].place).toBeUndefined();

    await ask(fx, { type: 'new_stop', place_text: 'Mill road', place: { lat: 10.12, lng: 76.23 } });
    expect((await requests())[0].place).toBeDefined();
    await fx.ok('POST', `/v1/admin/bus/requests/${id}/decision`, { decision: 'reject' });
    expect([...env.KV.store.keys()].some((k) => k.startsWith('bus:request-place:'))).toBe(false);

    await ask(fx, { type: 'new_stop', place_text: 'Other road', place: { lat: 10.12, lng: 76.23 } });
    await eraseStudentBus(env.KV as unknown as KVNamespace, fx.child.Church!, new OpBudget(100));
    expect([...env.KV.store.keys()].some((k) => k.startsWith('bus:request'))).toBe(false);
  });

  it('the place changes only when a guardian accepts the stop, times and fee they saw', async () => {
    const fx = await setup(env, ['Church', 'Temple']);
    const { id } = await ask(fx, { type: 'new_stop', place_text: 'Mill road' });
    const decide = (body: object) => office(fx, 'POST', `requests/${id}/decision`, body);
    const offer = { decision: 'offer', route_id: fx.routeId, stop_id: fx.stop.Market, offer: { fee: { amount: 900, per: 'month' }, answer_by: '2027-01-04' } };
    expect((await decide({ ...offer, offer: { ...offer.offer, answer_by: '2027-03-04' } })).status).toBe(422);
    expect((await decide(offer)).body.status).toBe('offered');
    expect(fx.alerts()).toEqual(['Church: The school offers a bus stop for your child. Open the app to see it and answer.']);
    expect((await decide({ ...offer, decision: 'approve' })).status).toBe(409);

    let view = await parentBus(fx);
    expect(view.enrolment.stop.name).toBe('Church');
    expect(view.requests[0]).toMatchObject({ status: 'offered', stop: { name: 'Market', pickup_time: '07:35' }, offer: offer.offer });
    const answer = (auth: Auth, key: string, how = 'accept') =>
      call(env, auth, 'POST', `/v1/linked-contact/bus/requests/${id}/answer`, { answer: how, key });

    await fx.ok('PATCH', `/v1/admin/bus/routes/${fx.routeId}/stops/${fx.stop.Market}`, { pickup_time: '07:20' });
    expect((await answer(fx.parent.Church!, view.requests[0].offer.key)).body.error.code).toBe('OFFER_CHANGED');
    view = await parentBus(fx);
    expect((await answer(fx.parent.Temple!, view.requests[0].offer.key)).status).toBe(404);
    expect((await answer(fx.parent.Church!, view.requests[0].offer.key)).body.status).toBe('approved');
    expect((await parentBus(fx)).enrolment.stop).toMatchObject({ name: 'Market', pickup_time: '07:20' });
    expect((await answer(fx.parent.Church!, view.requests[0].offer.key, 'decline')).status).toBe(409);
  });

  it('an offer can be declined, taken back, or run out', async () => {
    const fx = await setup(env, ['Church']);
    const made = async (place_text: string) => {
      const { id } = await ask(fx, { type: 'new_stop', place_text });
      const offer = { fee: null, answer_by: '2026-12-29' };
      await fx.ok('POST', `/v1/admin/bus/requests/${id}/decision`, { decision: 'offer', route_id: fx.routeId, stop_id: fx.stop.Market, offer });
      return id as string;
    };
    const answer = (id: string, how: string) =>
      call(env, fx.parent.Church!, 'POST', `/v1/linked-contact/bus/requests/${id}/answer`, { answer: how, key: '' });
    expect((await answer(await made('A'), 'decline')).body.status).toBe('declined');
    await fx.ok('POST', `/v1/admin/bus/requests/${await made('B')}/decision`, { decision: 'reject' });
    const last = await made('C');
    vi.setSystemTime(new Date('2026-12-30T09:00:00+05:30'));
    expect((await answer(last, 'accept')).status).toBe(409);
    const view = await parentBus(fx);
    expect(view.requests.map((r: { status: string }) => r.status)).toEqual(['expired', 'rejected', 'declined']);
    expect(view.enrolment.stop.name).toBe('Church');
    expect((await ask(fx, { type: 'new_stop', place_text: 'C' })).deduplicated).toBe(false);
  });

  it('reminds a family on the day before the last day of an offer', async () => {
    const fx = await setup(env, ['Church']);
    const { id } = await ask(fx, { type: 'new_stop', place_text: 'Mill road' });
    const offer = { fee: null, answer_by: '2026-12-29' };
    await fx.ok('POST', `/v1/admin/bus/requests/${id}/decision`, { decision: 'offer', route_id: fx.routeId, stop_id: fx.stop.Market, offer });
    fx.alerts();
    at('16:30');
    for (let i = 0; i < 4; i += 1) await app.scheduled({ cron: '* * * * *' } as ScheduledController, env);
    expect(fx.alerts()).toEqual(['Church: The last day to answer the offer of a bus stop is near. Open the app to answer.']);
  });

  it('gives the office one guardian number for each child, without names of children, and writes it down', async () => {
    const fx = await setup(env, ['Church', 'Temple']);
    const contacts = (await fx.ok('GET', '/v1/admin/roster/linked-contacts')).items as { id: string; display_name: string }[];
    await fx.ok('PATCH', `/v1/admin/roster/linked-contacts/${contacts.find((c) => c.display_name === 'Church')!.id}`, { phone: '9447012345' });
    const res = await fx.ok('POST', `/v1/admin/bus/routes/${fx.routeId}/guardian-phones`);
    expect(res).toEqual({ data: [{ name: 'Church', phone: '9447012345' }], without_phone: ['Temple'] });
    expect(JSON.stringify([...env.KV.store])).toContain('bus.guardian_phones');
  });
});
