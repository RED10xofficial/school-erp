import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OpBudget } from '../retention/expire';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { eraseStudentHealth, purgeHealth } from './views';

function createMemoryKv() {
  // F45 — alerts must not wait because the tests run at night or on a Sunday.
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
  const metadata = new Map<string, unknown>();
  return {
    store,
    metadata,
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

const PARENT = '/v1/linked-contact/child-health';
const ADMIN = '/v1/admin/child-health';
const TEACHER = '/v1/teacher/child-health';
const TODAY = '2026-06-30';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

let base: { store: Map<string, string>; metadata: Map<string, unknown> };
let env: TestEnv;
let fx: Fixture;
let teacher: Auth;
let otherTeacher: Auth;

beforeAll(async () => {
  env = createEnv();
  fx = await seed(env, 'CH-1');
  const make = async (path: string, body: object) => {
    const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
    expect(res.status, path).toBeLessThan(300);
    return res.body.id as string;
  };
  const logins: Auth[] = [];
  for (const [name, division_id] of [
    ['anu', fx.divisionId],
    ['biju', await make(`classes/${fx.classId}/divisions`, { name: 'Z' })],
  ]) {
    const email = `${name}.ch@classsync.school`;
    const teacher_id = await make('teachers', { email, display_name: name, password: PASSWORD });
    await make('class-teachers', { teacher_id, class_id: fx.classId, division_id });
    logins.push(await login(env, email, 'mobile'));
  }
  [teacher, otherTeacher] = logins as [Auth, Auth];
  base = { store: new Map(env.KV.store), metadata: new Map(env.KV.metadata) };
}, 30_000);

beforeEach(() => {
  const kv = createMemoryKv();
  for (const [k, v] of base.store) kv.store.set(k, v);
  for (const [k, v] of base.metadata) kv.metadata.set(k, v);
  env = createEnv('dev', kv);
  at(`${TODAY}T10:00`);
});
afterEach(() => setFeesClock(() => Date.now()));

const profile = (over: object = {}) => ({
  contacts: [{ name: 'Radha', relation: 'Grandmother', phone: '+91 98470 12345' }],
  allergies: 'Peanuts',
  conditions: '',
  instructions: 'Call us at once',
  base: null,
  ...over,
});
const medicine = (over: object = {}) => ({
  name: 'Paracetamol syrup', dose: '5 ml', when: 'After lunch', note: '', start: TODAY, end: '2026-07-02', ...over,
});
const visit = (over: object = {}) => ({
  student_id: fx.studentId, date: TODAY, time: '09:30', problem: 'Headache', action: 'Rest and water', outcome: 'resting', ...over,
});
const view = async (auth: Auth) => (await call(env, auth, 'GET', PARENT)).body;
const addMedicine = async (over: object = {}) =>
  (await call(env, fx.parentA, 'POST', `${PARENT}/medicines`, medicine(over))).body.id as string;
const dose = (id: string, over: object = {}) =>
  call(env, fx.admin, 'POST', `${ADMIN}/medicines/${id}/doses`, { time: '09:45', note: '', seen: 0, ...over });
const healthKeys = () => [...env.KV.store.keys()].filter((k) => k.startsWith('child-health:'));

describe('F39 — emergency contacts and medical alerts', () => {
  it('a guardian fills them in; the office and the class teacher read them, other teachers do not', async () => {
    expect((await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile())).status).toBe(200);
    expect((await view(fx.parentB)).profile).toMatchObject({ allergies: 'Peanuts', contacts: [{ name: 'Radha' }] });

    const alerts = await call(env, fx.admin, 'GET', `${ADMIN}/alerts`);
    expect(alerts.body.data).toMatchObject([{ student_id: fx.studentId, allergies: 'Peanuts', class_label: 'Class CH-1 A' }]);
    const mine = await call(env, teacher, 'GET', TEACHER);
    expect(mine.body.data).toMatchObject([{ student_id: fx.studentId, alert: true, contacts: [{ phone: '+91 98470 12345' }] }]);
    expect((await call(env, otherTeacher, 'GET', TEACHER)).body.data).toEqual([]);
  });

  it('a teacher of two classes sees the children of both', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile());
    const teachers = (await call(env, fx.admin, 'GET', '/v1/admin/roster/teachers')).body.items;
    const biju = teachers.find((t: { display_name: string }) => t.display_name === 'biju');
    const added = await call(env, fx.admin, 'POST', '/v1/admin/roster/class-teachers', {
      teacher_id: biju.id, class_id: fx.classId, division_id: fx.divisionId,
    });
    expect(added.status).toBe(201);
    expect((await call(env, otherTeacher, 'GET', TEACHER)).body.data).toMatchObject([{ student_id: fx.studentId }]);
  });

  it('refuses to overwrite what another guardian saved meanwhile', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile());
    const stale = await call(env, fx.parentB, 'PUT', `${PARENT}/profile`, profile({ allergies: '' }));
    expect([stale.status, code(stale)]).toEqual([409, 'STALE']);
    const { updated_at } = (await view(fx.parentB)).profile;
    const res = await call(env, fx.parentB, 'PUT', `${PARENT}/profile`, profile({ allergies: 'Eggs', base: updated_at }));
    expect(res.status).toBe(200);
    expect((await view(fx.parentA)).profile.allergies).toBe('Eggs');
  });

  it('a child with only contacts is not in the alert list', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile({ allergies: '', instructions: '' }));
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/alerts`)).body.data).toEqual([]);
  });

  it('refuses bad phone numbers and more than five people', async () => {
    const person = profile().contacts[0]!;
    for (const contacts of [[{ ...person, phone: '12345' }], [{ ...person, phone: 'call me' }], Array(6).fill(person)]) {
      expect((await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile({ contacts }))).status).toBe(422);
    }
  });
});

describe('F39 — medicine at school', () => {
  it('the office sees it on its days, with allergies, and records a dose the parents see', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile());
    const id = await addMedicine();
    const list = await call(env, fx.admin, 'GET', `${ADMIN}/medicines`);
    expect(list.body.data).toMatchObject([{ id, allowed: true, allergies: 'Peanuts', given_today: [], guardian_name: 'Parent a' }]);
    expect((await dose(id, { note: 'With water' })).status).toBe(201);
    const seen = (await view(fx.parentB)).medicines[0];
    expect(seen).toMatchObject({ state: 'now', can_stop: false, doses: [{ date: TODAY, time: '09:45', note: 'With water' }] });
    expect(JSON.stringify(seen)).not.toContain('recorded_by');
    expect((await call(env, teacher, 'GET', TEACHER)).body.data[0].medicines).toMatchObject([{ id, given_today: ['09:45'] }]);
  });

  it('refuses a second dose when the office has not seen the first', async () => {
    const id = await addMedicine();
    await dose(id);
    expect(code(await dose(id))).toBe('CHANGED');
    expect((await dose(id, { seen: 1 })).status).toBe(201);
  });

  it('refuses a dose in the future, before the first day, after the last day and after stopping', async () => {
    const id = await addMedicine();
    expect(code(await dose(id, { time: '10:30' }))).toBe('BAD_TIME');
    const later = await addMedicine({ start: '2026-07-01' });
    expect(code(await dose(later))).toBe('CLOSED');
    at('2026-07-03T10:00');
    expect(code(await dose(id))).toBe('CLOSED');
    at(`${TODAY}T10:00`);
    expect(code(await call(env, fx.parentB, 'POST', `${PARENT}/medicines/${id}/stop`))).toBe('NOT_FOUND');
    expect((await call(env, fx.parentA, 'POST', `${PARENT}/medicines/${id}/stop`)).status).toBe(200);
    expect(code(await dose(id))).toBe('CLOSED');
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/medicines`)).body.data).toEqual([]);
  });

  it('a permission ends when the guardian who gave it loses access', async () => {
    const res = await call(env, fx.parentB, 'POST', `${PARENT}/medicines`, medicine());
    const profileRes = await call(env, fx.admin, 'GET', `/v1/admin/roster/students/${fx.studentId}/profile`);
    const link = profileRes.body.guardians.find((g: { linked_contact_id: string }) => g.linked_contact_id === fx.contactIds[1]);
    const key = `roster:link:${link.link_id}`;
    const saved = JSON.parse(env.KV.store.get(key)!);
    // Links are frozen, not revoked, when the main guardian is removed or withdraws consent.
    for (const change of [{ status: 'frozen' }, { status: 'revoked' }, { is_restricted: true }]) {
      env.KV.store.set(key, JSON.stringify({ ...saved, ...change }));
      expect(code(await dose(res.body.id)), JSON.stringify(change)).toBe('NOT_ALLOWED');
    }
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/medicines`)).body.data[0].allowed).toBe(false);
    expect((await call(env, fx.parentB, 'GET', PARENT)).status).toBe(403);
  });

  it('checks the days and how many run at once', async () => {
    for (const days of [
      { start: '2026-06-29' },
      { start: '2026-07-31', end: '2026-07-31' },
      { end: '2026-06-29' },
      { end: '2026-09-28' },
      { end: '2026-02-30' },
    ]) {
      expect((await call(env, fx.parentA, 'POST', `${PARENT}/medicines`, medicine(days))).status, JSON.stringify(days)).toBe(422);
    }
    for (let i = 0; i < 10; i++) expect(await addMedicine({ end: '2026-09-27' })).toBeTruthy();
    expect(code(await call(env, fx.parentA, 'POST', `${PARENT}/medicines`, medicine()))).toBe('TOO_MANY');
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/medicines`)).body.data).toHaveLength(10);
  });

  it('a dose recorded by mistake can be taken back the same day only', async () => {
    const id = await addMedicine();
    await dose(id);
    const doseId = (await view(fx.parentA)).medicines[0].doses[0].id;
    at('2026-07-01T10:00');
    expect(code(await call(env, fx.admin, 'DELETE', `${ADMIN}/medicines/${id}/doses/${doseId}`))).toBe('CLOSED');
    at(`${TODAY}T10:00`);
    expect((await call(env, fx.admin, 'DELETE', `${ADMIN}/medicines/${id}/doses/${doseId}`)).status).toBe(200);
    expect((await view(fx.parentA)).medicines[0].doses).toEqual([]);
  });
});

describe('F39 — sick-room visits', () => {
  it('parents and the class teacher see the visit, and how it ended', async () => {
    const { id } = (await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit())).body;
    expect((await view(fx.parentA)).visits).toMatchObject([{ id, problem: 'Headache', outcome: 'resting' }]);
    expect((await call(env, teacher, 'GET', TEACHER)).body.data[0].visits).toMatchObject([{ id }]);
    expect((await call(env, fx.admin, 'PUT', `${ADMIN}/visits/${id}`, visit({ outcome: 'home' }))).status).toBe(200);
    expect((await view(fx.parentB)).visits[0].outcome).toBe('home');
    expect((await call(env, fx.admin, 'DELETE', `${ADMIN}/visits/${id}`)).status).toBe(200);
    expect((await view(fx.parentA)).visits).toEqual([]);
  });

  it('refuses the future, more than a week ago and an unknown child', async () => {
    for (const [over, expected] of [
      [{ time: '10:01' }, 'BAD_TIME'],
      [{ date: '2026-07-01' }, 'BAD_TIME'],
      [{ date: '2026-06-22' }, 'BAD_TIME'],
      [{ student_id: 'nobody' }, 'NOT_FOUND'],
    ] as const) {
      expect(code(await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit(over)))).toBe(expected);
    }
  });

  it('alerts the guardians without saying anything about health', async () => {
    await call(env, fx.parentA, 'PUT', '/v1/linked-contact/notifications/device', { token: 'StandInToken[a1]', language: 'en' });
    await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit({ date: '2026-06-29' }));
    const outbox = () => JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
    expect(outbox()).toHaveLength(0);
    await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit());
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0]).toMatchObject({ data: { screen: 'health' } });
    expect(`${outbox()[0]!.title} ${outbox()[0]!.body}`).not.toMatch(/sick|health|headache|Anjali/i);
  });
});

describe('F39 — who may do what, and clean-up', () => {
  it('keeps each side to its own routes', async () => {
    const id = await addMedicine();
    for (const [auth, method, path] of [
      [fx.parentA, 'GET', `${ADMIN}/alerts`],
      [fx.parentA, 'POST', `${ADMIN}/medicines/${id}/doses`],
      [teacher, 'GET', `${ADMIN}/students/${fx.studentId}`],
      [teacher, 'GET', PARENT],
      [fx.parentA, 'GET', TEACHER],
      [fx.admin, 'PUT', `${PARENT}/profile`],
    ] as const) {
      expect((await call(env, auth, method, path)).status, `${method} ${path}`).toBe(403);
    }
  });

  it('writes no health details to the activity log', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile());
    await dose(await addMedicine());
    await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit());
    const log = [...env.KV.store].filter(([k]) => k.startsWith('audit')).map(([, v]) => v).join(' ');
    expect(log).toContain('child_health.profile');
    expect(log).toContain('child_health.dose_add');
    expect(log).not.toMatch(/Peanuts|Paracetamol|Headache|Radha/);
  });

  it('the nightly clean-up removes old medicines and visits, not the emergency details', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile());
    await addMedicine();
    await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit());
    const kv = env.KV as unknown as KVNamespace;
    expect(await purgeHealth(kv, '2026-06-30T00:00:00Z', new OpBudget(100))).toEqual({ deleted: 0, complete: true });
    expect(await purgeHealth(kv, '2026-07-03T00:00:00Z', new OpBudget(100))).toEqual({ deleted: 2, complete: true });
    expect(await view(fx.parentA)).toMatchObject({ medicines: [], visits: [], profile: { allergies: 'Peanuts' } });
  });

  it('erasing a child removes everything, also in several runs', async () => {
    await call(env, fx.parentA, 'PUT', `${PARENT}/profile`, profile());
    await addMedicine();
    await addMedicine();
    await call(env, fx.admin, 'POST', `${ADMIN}/visits`, visit());
    const kv = env.KV as unknown as KVNamespace;
    let complete = false;
    for (let i = 0; i < 6 && !complete; i++) ({ complete } = await eraseStudentHealth(kv, fx.studentId, new OpBudget(8)));
    expect(complete).toBe(true);
    expect(healthKeys()).toEqual([]);
  });
});
