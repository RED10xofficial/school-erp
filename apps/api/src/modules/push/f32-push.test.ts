import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { ERASURE_WAIT_DAYS, runDueErasures } from '../data-requests/erasure';
import { todayIst } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from './sender';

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

const PUSH = '/v1/linked-contact/notifications';
const REQUESTS = '/v1/admin/privacy/requests';
const TODAY = todayIst();

describe('F32 phone notifications', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  const take = (): PushMessage[] => {
    const sent = JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
    env.KV.store.delete(OUTBOX_KEY);
    return sent;
  };
  const register = (auth: Auth, id: string, language = 'en') =>
    call(env, auth, 'PUT', `${PUSH}/device`, { token: `StandInToken[${id}]`, language });
  const mark = (status: string, date = TODAY, studentId = fx.studentId) =>
    call(env, fx.admin, 'POST', '/v1/admin/attendance/override', {
      student_id: studentId,
      division_id: fx.divisionId,
      date,
      status,
    });
  const to = (messages: PushMessage[]) => messages.map((m) => m.to).sort();

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'PN-1');
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(async () => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    expect((await register(fx.parentA, 'a')).status).toBe(200);
    expect((await register(fx.parentB, 'b', 'ml')).status).toBe(200);
  });

  it('tells both guardians once, in their language, without naming the child', async () => {
    expect((await mark('absent')).status).toBe(200);
    const sent = take();
    expect(to(sent)).toEqual(['StandInToken[a]', 'StandInToken[b]']);
    expect(sent.find((m) => m.to.includes('[a]'))!.body).toContain('marked absent today');
    expect(sent.find((m) => m.to.includes('[b]'))!.body).toMatch(/[\u0D00-\u0D7F]/);
    expect(sent[0]!.data).toEqual({ screen: 'attendance', student_id: fx.studentId });
    expect(JSON.stringify(sent)).not.toMatch(/Anjali|PN-1/);

    await mark('absent');
    expect(take()).toEqual([]);
  });

  it('corrects a wrong absence, and says nothing about present children or other days', async () => {
    await mark('present');
    await mark('absent', '2026-06-02');
    expect(take()).toEqual([]);
    await mark('absent');
    take();
    await mark('present');
    expect(take()[0]!.title).toBe('Attendance corrected');
    await mark('present');
    expect(take()).toEqual([]);
    await mark('absent');
    expect(take()).toHaveLength(2);
  });

  it('alerts when the class teacher saves the register', async () => {
    const teacher = await call(env, fx.admin, 'POST', '/v1/admin/roster/teachers', {
      email: 'teach.pn@classsync.school',
      display_name: 'Teacher',
      password: PASSWORD,
    });
    expect(teacher.status).toBe(201);
    const assigned = await call(env, fx.admin, 'POST', '/v1/admin/roster/class-teachers', {
      teacher_id: teacher.body.id,
      class_id: fx.classId,
      division_id: fx.divisionId,
    });
    expect(assigned.status).toBeLessThan(300);
    const auth = await login(env, 'teach.pn@classsync.school', 'mobile');
    const saved = await call(env, auth, 'PUT', '/v1/teacher/attendance', {
      date: TODAY,
      marks: [{ student_id: fx.studentId, status: 'absent' }],
    });
    expect(saved.status).toBe(200);
    expect(take()).toHaveLength(2);
  });

  it('skips restricted guardians, and everyone while access is paused', async () => {
    const profile = await call(env, fx.admin, 'GET', `/v1/admin/roster/students/${fx.studentId}/profile`);
    const link = profile.body.guardians.find((g: { display_name: string }) => g.display_name === 'Parent b');
    await call(env, fx.admin, 'PATCH', `/v1/admin/roster/student-links/${link.link_id}`, { is_restricted: true });
    await mark('absent');
    expect(to(take())).toEqual(['StandInToken[a]']);

    await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    await mark('present');
    expect(take()).toEqual([]);
  });

  it('stops with the login, and a shared phone follows the last person to sign in', async () => {
    await register(fx.parentB, 'a');
    await mark('absent');
    const sent = take();
    expect(to(sent)).toEqual(['StandInToken[a]']);
    expect(sent[0]!.body).toContain('absent today');

    expect((await call(env, fx.parentB, 'POST', '/v1/auth/logout')).status).toBeLessThan(300);
    await mark('present');
    expect(take()).toEqual([]);
  });

  it('respects each choice', async () => {
    expect((await call(env, fx.parentA, 'GET', PUSH)).body).toMatchObject({
      available: true,
      preferences: { attendance: true, bus: true, requests: true, health: true, events: true, chat: true, homework: true },
    });
    const saved = await call(env, fx.parentA, 'PUT', `${PUSH}/preferences`, { attendance: false });
    expect(saved.body.preferences).toEqual({
      attendance: false,
      bus: true,
      requests: true,
      health: true,
      events: true,
      chat: true,
      homework: true,
    });
    await mark('absent');
    expect(to(take())).toEqual(['StandInToken[b]']);
    expect((await call(env, fx.parentA, 'PUT', `${PUSH}/preferences`, { fees: true })).status).toBe(422);
  });

  it('reports a bus change once per parent, without the note', async () => {
    const route = (await call(env, fx.admin, 'POST', '/v1/admin/bus/routes', { name: 'Route 1' })).body;
    const path = `/v1/admin/bus/routes/${route.id}`;
    const rider = (id: string) =>
      env.KV.store.set(`bus:enrol:${id}`, JSON.stringify({ student_id: id, route_id: route.id, stop_id: 's', status: 'active' }));
    const sibling = await call(env, fx.admin, 'POST', '/v1/admin/roster/students', {
      name: 'Sibling',
      admission_no: 'PN-2',
      class_id: fx.classId,
      division_id: fx.divisionId,
      primary_guardian: { linked_contact_id: fx.contactIds[0] },
    });
    rider(fx.studentId);
    rider(sibling.body.id);
    env.KV.store.set('bus:active-student-ids', JSON.stringify([fx.studentId, sibling.body.id]));

    const patch = (body: object) => call(env, fx.admin, 'PATCH', path, body);
    await patch({ service_status: 'delayed', status_note: 'Flat tyre near Aluva' });
    const sent = take();
    expect(to(sent)).toEqual(['StandInToken[a]', 'StandInToken[b]']);
    expect(JSON.stringify(sent)).not.toMatch(/Aluva|Route 1/);
    await patch({ service_status: 'delayed' });
    await patch({ name: 'Route One' });
    expect(take()).toEqual([]);
    await patch({ status_note: 'Now 40 minutes late' });
    expect(take()).toHaveLength(2);
    await patch({ service_status: 'normal' });
    expect(take()[0]!.body.length).toBeGreaterThan(10);
  });

  it('tells only the sender about a data request, and forgets the phones when they are erased', async () => {
    const asked = await call(env, fx.parentA, 'POST', '/v1/linked-contact/data-requests', {
      student_id: fx.studentId,
      type: 'erasure',
      details: '',
    });
    const path = `${REQUESTS}/${asked.body.id}/erasure`;
    await call(env, fx.admin, 'POST', path, { reply: 'Secret reply' });
    const sent = take();
    expect(to(sent)).toEqual(['StandInToken[a]']);
    expect(JSON.stringify(sent)).not.toContain('Secret');
    await call(env, fx.admin, 'DELETE', path);
    expect(take()).toHaveLength(1);

    await call(env, fx.admin, 'POST', path, { reply: 'ok' });
    await runDueErasures(env, new Date(Date.now() + (ERASURE_WAIT_DAYS * 24 + 1) * 3_600_000));
    expect([...env.KV.store.keys()].filter((k) => /^push:(user|token)/.test(k))).toEqual([]);
  });

  it('is off in production, and refuses bad tokens and other roles', async () => {
    expect((await call(env, fx.parentA, 'PUT', `${PUSH}/device`, { token: 'x', language: 'en' })).status).toBe(422);
    expect((await call(env, fx.admin, 'GET', PUSH)).status).toBe(403);
    const prod = createEnv('production', env.KV);
    expect((await call(prod, fx.parentA, 'GET', PUSH)).body.available).toBe(false);
    expect((await call(prod, fx.parentA, 'PUT', `${PUSH}/device`, { token: 'StandInToken[a]', language: 'en' })).status).toBe(409);
  });
});
