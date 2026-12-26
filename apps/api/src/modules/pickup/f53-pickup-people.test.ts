import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import worker from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { sweepFiles } from '../files/file-store';
import { eraseStudentPickups } from './pickup-store';
import { dropAllPeople } from './collector-store';

const app = worker;

function createMemoryKv() {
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

function createMemoryR2() {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async put(key: string, value: Uint8Array | ArrayBuffer) {
      objects.set(key, new Uint8Array(value));
    },
    async get(key: string) {
      const bytes = objects.get(key);
      if (!bytes) return null;
      return { body: new Response(bytes).body, arrayBuffer: async () => bytes.slice().buffer };
    },
    async delete(keys: string | string[]) {
      for (const key of [keys].flat()) objects.delete(key);
    },
  };
}

function createEnv(environment: Env['ENVIRONMENT'] = 'dev', kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv>; R2: { objects: Map<string, Uint8Array> } } {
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
    R2: createMemoryR2() as unknown as R2Bucket,
  } as unknown as Env & { KV: ReturnType<typeof createMemoryKv>; R2: { objects: Map<string, Uint8Array> } };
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

const ROSTER = '/v1/admin/roster';
const MINE = '/v1/linked-contact/pickup-people';
const REQUESTS = '/v1/linked-contact/pickups';
const TODAY = '2026-06-30';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const PDF = bytes('%PDF-1.4 worksheet');
const chunk = (name: string, data: string) => [0, 0, 0, data.length, ...bytes(name, data), 1, 2, 3, 4];
const PNG = bytes([0x89], 'PNG', [13, 10, 26, 10], chunk('IHDR', 'size'), chunk('IDAT', 'picture'), chunk('IEND', ''));

type Fixture = {
  office: Auth;
  mother: Auth;
  father: Auth;
  teacher: Auth;
  stranger: Auth;
  motherId: string;
  fatherId: string;
  fatherLink: string;
  studentId: string;
};

async function make(env: TestEnv, auth: Auth, path: string, body: unknown) {
  const res = await call(env, auth, 'POST', path, body);
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body;
}

/** A child whose mother and father may both collect it, and a guardian of another child. */
async function seed(env: TestEnv): Promise<Fixture> {
  const office = await login(env, 'admin@classsync.school', 'web');
  const person = (kind: string, name: string) =>
    make(env, office, `${ROSTER}/${kind}`, { email: `f53.${name}@classsync.school`, display_name: name, password: PASSWORD, phone: '+919800000001' });
  const [mother, father, stranger, teacher] = [
    await person('linked-contacts', 'Mother'),
    await person('linked-contacts', 'Father'),
    await person('linked-contacts', 'Stranger'),
    await person('teachers', 'Teacher'),
  ];
  const klass = await make(env, office, `${ROSTER}/classes`, { name: 'Class 5', grade: '5' });
  const division = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'A' });
  await make(env, office, `${ROSTER}/class-teachers`, { teacher_id: teacher.id, class_id: klass.id, division_id: division.id });
  const child = (name: string, admission_no: string, guardian: string) =>
    make(env, office, `${ROSTER}/students`, {
      name, admission_no, class_id: klass.id, division_id: division.id, primary_guardian: { linked_contact_id: guardian },
    });
  const student = await child('Anjali Menon', 'P1', mother.id);
  const other = await child('Rahul Das', 'P2', stranger.id);
  const link = await make(env, office, `${ROSTER}/student-links`, {
    student_id: student.id, linked_contact_id: father.id, is_primary_guardian: false, can_pickup: true,
  });
  const parent = async (name: string, student_id: string) => {
    const auth = await login(env, `f53.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, auth, 'PUT', '/v1/me/active-child', { student_id })).status).toBe(200);
    return auth;
  };
  const teacherAuth = await login(env, 'f53.teacher@classsync.school', 'mobile');
  await call(env, teacherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  return {
    office,
    mother: await parent('mother', student.id),
    father: await parent('father', student.id),
    stranger: await parent('stranger', other.id),
    teacher: teacherAuth,
    motherId: mother.id,
    fatherId: father.id,
    fatherLink: link.id,
    studentId: student.id,
  };
}

describe('F53 approved pickup people', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  beforeAll(async () => {
    const first = createEnv();
    fx = await seed(first);
    base = first.KV.store;
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) if (!k.startsWith('rl:')) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at(`${TODAY}T10:00`);
  });
  afterEach(() => setFeesClock(null));

  const upload = async (auth: Auth, body = PNG) => {
    const res = await app.request('/v1/files', { method: 'POST', headers: { ...auth, 'X-File-Name': 'face.png' }, body }, env);
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  const open = async (auth: Auth, id: string) => (await app.request(`/v1/files/${id}`, { headers: auth }, env)).status;
  const add = async (auth = fx.mother, change: object = {}) =>
    call(env, auth, 'POST', MINE, { name: 'Ammini Amma', relation: 'Grandmother', phone: '9800000009', photo: await upload(auth), ...change });
  const added = async (auth = fx.mother, change: object = {}) => {
    const res = await add(auth, change);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.id as string;
  };
  const list = async (auth = fx.mother) => (await call(env, auth, 'GET', MINE)).body;
  const desk = `/v1/admin/collectors/`;
  const office = async () => (await call(env, fx.office, 'GET', `${desk}${fx.studentId}`)).body;
  const collect = (kind: string, id: string) => call(env, fx.office, 'POST', `${desk}${fx.studentId}/collected`, { kind, id });
  const block = (name: string, note = 'Court order') =>
    make(env, fx.office, `${desk}${fx.studentId}/blocked`, { name, note });
  const fatherMay = async (can_pickup: boolean) =>
    expect((await call(env, fx.office, 'PATCH', `${ROSTER}/student-links/${fx.fatherLink}`, { can_pickup })).status).toBe(200);
  const phone = async (auth: Auth, id: string) =>
    expect(
      (await call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', { token: `StandInToken[${id}]`, language: 'en' })).status,
    ).toBe(200);
  const take = () => {
    const sent = JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
    env.KV.store.delete(OUTBOX_KEY);
    return sent.map((m) => `${m.to} ${m.body}`).sort();
  };

  it('a guardian adds a person, both guardians and the office see them, and nobody else', async () => {
    const id = await added();
    const [person] = (await list(fx.father)).data;
    expect(person).toMatchObject({ id, name: 'Ammini Amma', relation: 'Grandmother', phone: '9800000009', allowed: true });
    expect(person).not.toHaveProperty('added_by');
    expect((await office()).people).toMatchObject([{ id, allowed: true, blocked: false }]);
    expect((await list(fx.stranger)).data).toEqual([]);

    for (const who of [fx.mother, fx.father, fx.office]) expect(await open(who, person.photo.id)).toBe(200);
    for (const who of [fx.stranger, fx.teacher]) expect(await open(who, person.photo.id)).toBe(404);
  });

  it('a guardian who may not collect the child neither adds nor sees anybody', async () => {
    await added();
    const photo = (await list()).data[0].photo.id;
    await fatherMay(false);
    expect(await list(fx.father)).toMatchObject({ allowed: false, data: [] });
    expect(code(await add(fx.father))).toBe('NOT_ALLOWED');
    expect(await open(fx.father, photo)).toBe(404);
  });

  it('needs a real photo of their own, a phone number and a name, and holds five people', async () => {
    expect(code(await add(fx.mother, { photo: await upload(fx.mother, PDF) }))).toBe('BAD_PHOTO');
    expect(code(await add(fx.mother, { photo: await upload(fx.father) }))).toBe('BAD_PHOTO');
    for (const bad of [{ phone: '12ab' }, { name: ' ' }, { relation: '' }, { photo: null }]) {
      expect((await add(fx.mother, bad)).status).toBe(422);
    }
    for (let n = 0; n < 5; n += 1) await added();
    expect(code(await add())).toBe('TOO_MANY');
  });

  it('removing a person closes the photo at once and deletes it at night', async () => {
    const id = await added();
    const photo = (await list()).data[0].photo.id;
    expect((await call(env, fx.father, 'DELETE', `${MINE}/${id}`)).status).toBe(200);
    expect((await call(env, fx.father, 'DELETE', `${MINE}/${id}`)).status).toBe(404);
    expect(await open(fx.office, photo)).toBe(404);
    expect(code(await collect('person', id))).toBe('NOT_ALLOWED');
    expect(env.R2.objects.size).toBe(1);
    await sweepFiles(env, new Date(Date.now() + 1000), new OpBudget(100));
    expect(env.R2.objects.size).toBe(0);
  });

  it('a person counts only while the guardian who trusts them may collect', async () => {
    const id = await added(fx.father);
    await fatherMay(false);
    expect((await office()).people).toMatchObject([{ id, allowed: false }]);
    expect(code(await collect('person', id))).toBe('NOT_ALLOWED');
    // Taken off the child altogether: the person and the photo go too.
    expect((await call(env, fx.office, 'DELETE', `${ROSTER}/student-links/${fx.fatherLink}`)).status).toBe(204);
    expect((await office()).people).toEqual([]);
  });

  it('records who came, once a day, and tells every guardian without names', async () => {
    const id = await added();
    await phone(fx.mother, 'm');
    await phone(fx.father, 'f');
    await fatherMay(false);
    at(`${TODAY}T15:40`);
    expect((await collect('person', id)).status).toBe(200);
    expect(take()).toEqual(['f', 'm'].map((p) => `StandInToken[${p}] Your child has been collected from school. Open the app for details.`));
    expect((await office()).today).toEqual({ collected: { at: '15:40', by: 'Ammini Amma' }, request: null });
    expect(code(await collect('guardian', fx.motherId))).toBe('ALREADY');

    const seen = async (auth: Auth) => (await call(env, auth, 'GET', REQUESTS)).body.data[0];
    expect(await seen(fx.mother)).toMatchObject({ status: 'collected', walk_in: true, collected_by: 'Ammini Amma', collected_at: '15:40' });
    expect(JSON.stringify(await seen(fx.father))).not.toContain('Ammini');
    const desk = (await call(env, fx.office, 'GET', '/v1/admin/pickups?view=upcoming')).body.data;
    expect(desk).toMatchObject([{ walk_in: true, collected_by: 'Ammini Amma', status: 'collected' }]);
    expect((await call(env, fx.teacher, 'GET', '/v1/teacher/pickups')).body.data).toMatchObject([{ guardian_name: 'Ammini Amma', collected_at: '15:40' }]);
  });

  it('two people at the desk cannot both record the same child', async () => {
    const both = await Promise.all([collect('guardian', fx.motherId), collect('guardian', fx.fatherId)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('a guardian can send a person for an early pickup, and somebody else on the list may still come', async () => {
    const id = await added();
    const ask = (person_id: string) =>
      call(env, fx.mother, 'POST', REQUESTS, { date: TODAY, time: '13:30', reason: 'Dentist', person_id });
    expect(code(await ask('per_other'))).toBe('PERSON_GONE');
    const request = (await ask(id)).body.id;
    const row = async () => (await call(env, fx.office, 'GET', '/v1/admin/pickups?view=upcoming')).body.data[0];
    expect(await row()).toMatchObject({ person_name: 'Ammini Amma', guardian_name: 'Mother', allowed: true });
    expect((await office()).today.request).toEqual({ time: '13:30', status: 'pending', collector_id: id });
    expect((await call(env, fx.office, 'POST', `/v1/admin/pickups/${request}/approve`, {})).status).toBe(200);
    expect((await call(env, fx.teacher, 'GET', '/v1/teacher/pickups')).body.data).toMatchObject([{ guardian_name: 'Ammini Amma' }]);

    expect((await collect('guardian', fx.fatherId)).status).toBe(200);
    expect(await row()).toMatchObject({ id: request, status: 'collected', collected_by: 'Father', walk_in: false });
  });

  it('a request for a person who was taken off the list since cannot be approved', async () => {
    const id = await added();
    const request = (await make(env, fx.mother, REQUESTS, { date: TODAY, time: '13:30', reason: 'Dentist', person_id: id })).id;
    await call(env, fx.mother, 'DELETE', `${MINE}/${id}`);
    expect(code(await call(env, fx.office, 'POST', `/v1/admin/pickups/${request}/approve`, {}))).toBe('NOT_ALLOWED');
  });

  it('the office notes who must not collect the child: refused by name, and never shown to the family', async () => {
    const id = await added(fx.father, { name: 'Raju  K.' });
    await phone(fx.mother, 'm');
    const note = (await block('raju k', 'Court order 12/2026')).id;
    expect(take()).toEqual([]);
    expect(await office()).toMatchObject({ blocked: [{ name: 'raju k', note: 'Court order 12/2026' }], people: [{ blocked: true }] });
    expect(code(await collect('person', id))).toBe('BLOCKED');
    await block('Father');
    expect(code(await collect('guardian', fx.fatherId))).toBe('BLOCKED');

    const asked = await call(env, fx.father, 'POST', REQUESTS, { date: TODAY, time: '13:30', reason: 'Trip', person_id: id });
    expect(asked.status).toBe(201);
    for (const path of [MINE, REQUESTS]) {
      expect(JSON.stringify((await call(env, fx.mother, 'GET', path)).body)).not.toMatch(/Court|block/i);
    }
    expect((await list()).data[0].allowed).toBe(true);
    expect((await call(env, fx.office, 'DELETE', `${desk}${fx.studentId}/blocked/${note}`)).status).toBe(200);
    expect((await collect('person', id)).status).toBe(200);
    // The words of the note are not copied into the log.
    expect([...env.KV.store].filter(([k]) => k.startsWith('audit')).join()).not.toContain('Court order');
  });

  it('tells the other guardians when the list changes', async () => {
    await phone(fx.mother, 'm');
    await phone(fx.father, 'f');
    const id = await added();
    const changed = (p: string) => `StandInToken[${p}] The list of people who may collect your child has changed. Open the app to check it.`;
    expect(take()).toEqual([changed('f')]);
    await call(env, fx.office, 'DELETE', `${desk}${fx.studentId}/people/${id}`);
    expect(take()).toEqual([changed('f'), changed('m')]);
  });

  it('keeps each role to its own routes', async () => {
    for (const who of [fx.mother, fx.teacher]) {
      expect((await call(env, who, 'GET', `${desk}${fx.studentId}`)).status).toBe(403);
      expect((await call(env, who, 'POST', `${desk}${fx.studentId}/collected`, { kind: 'guardian', id: fx.motherId })).status).toBe(403);
    }
    expect((await call(env, fx.teacher, 'GET', MINE)).status).toBe(403);
    expect((await call(env, fx.office, 'GET', `${desk}stu_none`)).status).toBe(404);
    expect(code(await collect('guardian', 'lc_none'))).toBe('NOT_ALLOWED');
  });

  it('photos go when the child leaves, and everything goes with the child', async () => {
    await added();
    await block('Raju');
    await dropAllPeople(env.KV, fx.studentId);
    expect(await office()).toMatchObject({ people: [], blocked: [{ name: 'Raju' }] });
    await added();
    expect(await eraseStudentPickups(env.KV, fx.studentId, new OpBudget(100))).toEqual({ deleted: 2, complete: true });
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('pickup:'))).toEqual([]);
    await sweepFiles(env, new Date(Date.now() + 1000), new OpBudget(100));
    expect(env.R2.objects.size).toBe(0);
  });
});
