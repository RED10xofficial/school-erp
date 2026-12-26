import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';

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

type Fixture = {
  admin: Auth;
  parentA: Auth;
  parentB: Auth;
  studentId: string;
  primaryLinkId: string;
};

/** One student with two guardians (A primary, B second), both in parent mode on that child. */
async function seed(env: TestEnv, tag: string): Promise<Fixture> {
  const admin = await login(env, 'admin@classsync.school', 'web');
  const contacts = [];
  for (const who of ['a', 'b']) {
    const res = await call(env, admin, 'POST', '/v1/admin/roster/linked-contacts', {
      email: `bus.${who}.${tag}@classsync.school`,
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
    name: `Rider ${tag}`,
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
    primaryLinkId: student.body.primary_guardian.link_id as string,
  };
}

/** Two routes; route 1 has stops North and Market, route 2 has Temple. */
async function seedRoutes(env: TestEnv, admin: Auth) {
  const r1 = await call(env, admin, 'POST', '/v1/admin/bus/routes', { name: 'Route 1', description: 'Town loop' });
  expect(r1.status).toBe(201);
  await call(env, admin, 'POST', `/v1/admin/bus/routes/${r1.body.id}/stops`, {
    name: 'North Gate',
    pickup_time: '07:30',
    drop_time: '16:10',
  });
  const route1 = (
    await call(env, admin, 'POST', `/v1/admin/bus/routes/${r1.body.id}/stops`, { name: 'Market', pickup_time: '07:40' })
  ).body;
  const r2 = await call(env, admin, 'POST', '/v1/admin/bus/routes', { name: 'Route 2' });
  const route2 = (await call(env, admin, 'POST', `/v1/admin/bus/routes/${r2.body.id}/stops`, { name: 'Temple' })).body;
  return {
    route1Id: route1.id as string,
    north: route1.stops[0].id as string,
    market: route1.stops[1].id as string,
    route2Id: route2.id as string,
    temple: route2.stops[0].id as string,
  };
}

function hasCoordinates(value: unknown): boolean {
  return /"(lat|lng|lon|latitude|longitude|coordinates|location|gps)"/i.test(JSON.stringify(value));
}

describe('F15 bus roster & requests', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = createEnv();
  });

  it('F15-AC1/AC5: a child not on the bus exposes no route data; route list and change requests 404', async () => {
    const fx = await seed(env, 'ac1');
    const r = await seedRoutes(env, fx.admin);

    const view = await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus');
    expect(view.status).toBe(200);
    expect(view.body).toMatchObject({ student_id: fx.studentId, enrolled: false, enrolment: null, requests: [] });
    expect(JSON.stringify(view.body)).not.toContain('Route 1');

    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus/routes')).status).toBe(404);
    const change = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'change_stop',
      route_id: r.route1Id,
      stop_id: r.market,
    });
    expect(change.status).toBe(404);
  });

  it('F15-AC2: bus family sees route, stop, times and service status', async () => {
    const fx = await seed(env, 'ac2');
    const r = await seedRoutes(env, fx.admin);
    const assign = await call(env, fx.admin, 'PUT', `/v1/admin/bus/students/${fx.studentId}`, {
      route_id: r.route1Id,
      stop_id: r.north,
    });
    expect(assign.status).toBe(200);

    const delayed = await call(env, fx.admin, 'PATCH', `/v1/admin/bus/routes/${r.route1Id}`, {
      service_status: 'delayed',
      status_note: 'Running 15 minutes late',
    });
    expect(delayed.status).toBe(200);

    const view = await call(env, fx.parentB, 'GET', '/v1/linked-contact/bus');
    expect(view.status).toBe(200);
    expect(view.body.enrolled).toBe(true);
    expect(view.body.enrolment).toMatchObject({
      status: 'active',
      route: { id: r.route1Id, name: 'Route 1', service_status: 'delayed', status_note: 'Running 15 minutes late' },
      stop: { id: r.north, name: 'North Gate', pickup_time: '07:30', drop_time: '16:10' },
    });

    const options = await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus/routes');
    expect(options.status).toBe(200);
    expect(options.body.data).toHaveLength(2);
    expect(options.body.data[0]).toMatchObject({ id: r.route1Id, is_current: true });

    const roster = await call(env, fx.admin, 'GET', `/v1/admin/bus/roster?route_id=${r.route1Id}`);
    expect(roster.body.data).toHaveLength(1);
    expect(roster.body.data[0].student.id).toBe(fx.studentId);
    const routes = await call(env, fx.admin, 'GET', '/v1/admin/bus/routes');
    expect(routes.body.data.find((x: { id: string }) => x.id === r.route1Id).rider_count).toBe(1);
  });

  it('F15-AC3: join, change stop, change route and new stop requests; admin approves or rejects', async () => {
    const fx = await seed(env, 'ac3');
    const r = await seedRoutes(env, fx.admin);

    const noPlace = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', { type: 'join' });
    expect(noPlace.status).toBe(422);
    const join = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'join',
      place_text: 'Near North Gate bakery',
    });
    expect(join.status).toBe(201);

    const open = await call(env, fx.admin, 'GET', '/v1/admin/bus/requests');
    expect(open.body.data).toHaveLength(1);
    expect(open.body.data[0]).toMatchObject({ type: 'join', place_text: 'Near North Gate bakery', current: null });

    // A join request has no stop yet: approving needs one.
    const noStop = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${join.body.id}/decision`, {
      decision: 'approve',
    });
    expect(noStop.status).toBe(422);
    const approve = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${join.body.id}/decision`, {
      decision: 'approve',
      route_id: r.route1Id,
      stop_id: r.north,
    });
    expect(approve.status).toBe(200);
    expect(approve.body.status).toBe('approved');
    const again = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${join.body.id}/decision`, {
      decision: 'reject',
    });
    expect(again.status).toBe(409);

    // Change stop must stay on the current route, and must be a different stop.
    const wrongRoute = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'change_stop',
      route_id: r.route2Id,
      stop_id: r.temple,
    });
    expect(wrongRoute.status).toBe(422);
    const sameStop = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'change_stop',
      route_id: r.route1Id,
      stop_id: r.north,
    });
    expect(sameStop.status).toBe(422);

    const changeStop = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'change_stop',
      route_id: r.route1Id,
      stop_id: r.market,
    });
    expect(changeStop.status).toBe(201);
    await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${changeStop.body.id}/decision`, { decision: 'approve' });
    let view = await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus');
    expect(view.body.enrolment.stop.id).toBe(r.market);

    const changeRoute = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'change_route',
      route_id: r.route2Id,
      stop_id: r.temple,
      note: 'Moving house',
    });
    expect(changeRoute.status).toBe(201);
    const reject = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${changeRoute.body.id}/decision`, {
      decision: 'reject',
      note: 'Route 2 is full',
    });
    expect(reject.body.status).toBe('rejected');
    view = await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus');
    expect(view.body.enrolment.route.id).toBe(r.route1Id);
    expect(view.body.requests.find((q: { id: string }) => q.id === changeRoute.body.id)).toMatchObject({
      status: 'rejected',
      decision_note: 'Route 2 is full',
    });

    // New stop: the office adds the stop, then approves onto it.
    const newStop = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'new_stop',
      place_text: 'Church junction',
    });
    expect(newStop.status).toBe(201);
    const added = await call(env, fx.admin, 'POST', `/v1/admin/bus/routes/${r.route1Id}/stops`, {
      name: 'Church Junction',
    });
    const churchId = added.body.stops.find((s: { name: string }) => s.name === 'Church Junction').id;
    const ok = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${newStop.body.id}/decision`, {
      decision: 'approve',
      route_id: r.route1Id,
      stop_id: churchId,
    });
    expect(ok.status).toBe(200);
    view = await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus');
    expect(view.body.enrolment.stop.name).toBe('Church Junction');

    const actions = (await listAuditEvents(env.KV as never)).map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['bus.request_create', 'bus.decide', 'bus.stop_create']));
  });

  it('F15-AC4: no GPS coordinates are stored or returned', async () => {
    const fx = await seed(env, 'ac4');
    const created = await call(env, fx.admin, 'POST', '/v1/admin/bus/routes', {
      name: 'Route GPS',
      latitude: 9.93,
      longitude: 76.26,
    });
    const stop = await call(env, fx.admin, 'POST', `/v1/admin/bus/routes/${created.body.id}/stops`, {
      name: 'Pier',
      lat: 9.9,
      lng: 76.2,
    });
    await call(env, fx.admin, 'PUT', `/v1/admin/bus/students/${fx.studentId}`, {
      route_id: created.body.id,
      stop_id: stop.body.stops[0].id,
    });
    await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'new_stop',
      place_text: 'Boat jetty',
      location: { lat: 1, lng: 2 },
    });

    const responses = [
      await call(env, fx.admin, 'GET', '/v1/admin/bus/routes'),
      await call(env, fx.admin, 'GET', '/v1/admin/bus/roster'),
      await call(env, fx.admin, 'GET', '/v1/admin/bus/requests?status=all'),
      await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus'),
      await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus/routes'),
    ];
    for (const res of responses) expect(hasCoordinates(res.body)).toBe(false);
    const stored = [...env.KV.store.entries()].filter(([k]) => k.startsWith('bus:')).map(([, v]) => v);
    expect(stored.length).toBeGreaterThan(0);
    for (const value of stored) expect(hasCoordinates(JSON.parse(value))).toBe(false);
  });

  it('F15-AC6: a frozen child cannot send bus requests', async () => {
    const fx = await seed(env, 'ac6');
    const freeze = await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    expect(freeze.status).toBe(200);
    const res = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'join',
      place_text: 'Market',
    });
    expect(res.status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus')).status).toBe(403);
  });

  it('F15-AC7: two guardians asking for the same stop share one open request, even at once', async () => {
    const fx = await seed(env, 'ac7');
    const r = await seedRoutes(env, fx.admin);
    await call(env, fx.admin, 'PUT', `/v1/admin/bus/students/${fx.studentId}`, { route_id: r.route1Id, stop_id: r.north });

    const body = { type: 'change_stop', route_id: r.route1Id, stop_id: r.market };
    const [a, b] = await Promise.all([
      call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', body),
      call(env, fx.parentB, 'POST', '/v1/linked-contact/bus/requests', body),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);
    expect([a.body.deduplicated, b.body.deduplicated].sort()).toEqual([false, true]);

    // Same stop text written differently also dedupes.
    const t1 = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'new_stop',
      place_text: 'Church  Junction',
    });
    const t2 = await call(env, fx.parentB, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'new_stop',
      place_text: 'church junction.',
    });
    expect(t2.status).toBe(200);
    expect(t2.body.id).toBe(t1.body.id);

    const open = await call(env, fx.admin, 'GET', '/v1/admin/bus/requests');
    expect(open.body.data).toHaveLength(2);
    expect(open.body.data.every((q: { requested_by_count: number }) => q.requested_by_count === 2)).toBe(true);

    // Approving one change closes the other open change request for the child.
    const decided = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${a.body.id}/decision`, {
      decision: 'approve',
    });
    expect(decided.body.superseded).toEqual([t1.body.id]);
  });

  it('F15-AC8: leaving the bus mid-term ends the place and keeps request history read-only', async () => {
    const fx = await seed(env, 'ac8');
    const r = await seedRoutes(env, fx.admin);
    await call(env, fx.admin, 'PUT', `/v1/admin/bus/students/${fx.studentId}`, { route_id: r.route1Id, stop_id: r.north });
    const change = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'change_stop',
      route_id: r.route1Id,
      stop_id: r.market,
    });
    const leave = await call(env, fx.parentB, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'leave',
      note: 'Moving to Kochi',
    });
    expect(leave.status).toBe(201);
    const approved = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${leave.body.id}/decision`, {
      decision: 'approve',
    });
    expect(approved.status).toBe(200);
    expect(approved.body.superseded).toEqual([change.body.id]);

    const view = await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus');
    expect(view.body.enrolled).toBe(false);
    expect(view.body.enrolment).toBeNull();
    expect(view.body.requests.map((q: { status: string }) => q.status).sort()).toEqual(['approved', 'superseded']);
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/bus/routes')).status).toBe(404);

    // History is read-only: a superseded request cannot be decided.
    const late = await call(env, fx.admin, 'POST', `/v1/admin/bus/requests/${change.body.id}/decision`, {
      decision: 'approve',
    });
    expect(late.status).toBe(409);
    expect((await call(env, fx.admin, 'GET', '/v1/admin/bus/roster')).body.data).toHaveLength(0);
    const profile = await call(env, fx.admin, 'GET', `/v1/admin/bus/students/${fx.studentId}`);
    expect(profile.body.enrolment).toMatchObject({ status: 'ended' });

    // Rejoining later starts a fresh place.
    const rejoin = await call(env, fx.parentA, 'POST', '/v1/linked-contact/bus/requests', {
      type: 'join',
      place_text: 'Market',
    });
    expect(rejoin.status).toBe(201);
  });

  it('F15: office can end a place directly; guards on stops and routes with riders', async () => {
    const fx = await seed(env, 'admin');
    const r = await seedRoutes(env, fx.admin);
    await call(env, fx.admin, 'PUT', `/v1/admin/bus/students/${fx.studentId}`, { route_id: r.route1Id, stop_id: r.north });

    expect((await call(env, fx.admin, 'DELETE', `/v1/admin/bus/routes/${r.route1Id}/stops/${r.north}`)).status).toBe(409);
    expect((await call(env, fx.admin, 'PATCH', `/v1/admin/bus/routes/${r.route1Id}`, { active: false })).status).toBe(409);
    expect((await call(env, fx.admin, 'POST', '/v1/admin/bus/routes', { name: 'route 1' })).status).toBe(409);
    expect(
      (await call(env, fx.admin, 'POST', `/v1/admin/bus/routes/${r.route1Id}/stops`, { name: 'X', pickup_time: '7:5' }))
        .status,
    ).toBe(422);

    const moved = await call(env, fx.admin, 'PATCH', `/v1/admin/bus/routes/${r.route1Id}/stops/${r.market}`, {
      move: 'up',
    });
    expect(moved.body.stops.map((s: { name: string }) => s.name)).toEqual(['Market', 'North Gate']);

    const end = await call(env, fx.admin, 'POST', `/v1/admin/bus/students/${fx.studentId}/end`, { reason: 'Left school' });
    expect(end.status).toBe(200);
    expect(end.body.enrolment).toMatchObject({ status: 'ended' });
    expect((await call(env, fx.admin, 'POST', `/v1/admin/bus/students/${fx.studentId}/end`, {})).status).toBe(404);
    expect((await call(env, fx.admin, 'DELETE', `/v1/admin/bus/routes/${r.route1Id}/stops/${r.north}`)).status).toBe(200);
    expect((await call(env, fx.admin, 'PATCH', `/v1/admin/bus/routes/${r.route1Id}`, { active: false })).status).toBe(200);
  });

  it('F15: parents cannot reach admin bus routes', async () => {
    const fx = await seed(env, 'rbac');
    expect((await call(env, fx.parentA, 'GET', '/v1/admin/bus/roster')).status).toBe(403);
    expect((await call(env, fx.parentA, 'POST', '/v1/admin/bus/routes', { name: 'Mine' })).status).toBe(403);
  });
});
