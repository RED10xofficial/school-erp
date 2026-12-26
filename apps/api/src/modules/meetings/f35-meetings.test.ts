import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OpBudget } from '../retention/expire';
import { eraseStudentMeetings, purgeMeetings, slotTimes } from './meetings-store';

function createMemoryKv() {
  const store = new Map<string, string>();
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

const ADMIN = '/v1/admin/meetings';
const TEACHER = '/v1/teacher/meetings';
const PARENT = '/v1/linked-contact/meetings';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));

describe('F35 parent–teacher meetings', () => {
  let base: { store: Map<string, string>; metadata: Map<string, unknown> };
  let env: TestEnv;
  let fx: Fixture;
  let anu: { id: string; auth: Auth };
  let biju: { id: string; auth: Auth };
  let otherStudent: string;
  let otherParent: Auth;
  let otherDivision: string;

  const meeting = (extra: object = {}) => ({
    title: 'Term 2 meeting',
    date: '2026-06-20',
    start: '10:00',
    end: '11:00',
    slot_minutes: 15,
    division_ids: [fx.divisionId],
    ...extra,
  });
  const create = async (extra: object = {}) => {
    const res = await call(env, fx.admin, 'POST', ADMIN, meeting(extra));
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.id as string;
  };
  const book = (auth: Auth, id: string, teacherId: string, time: string) =>
    call(env, auth, 'PUT', `${PARENT}/${id}/teachers/${teacherId}`, { time });
  const unbook = (auth: Auth, id: string, teacherId: string) =>
    call(env, auth, 'DELETE', `${PARENT}/${id}/teachers/${teacherId}`);
  const outcome = (auth: Auth, id: string, time: string, body: object) =>
    call(env, auth, 'PUT', `${TEACHER}/${id}/slots/${encodeURIComponent(time)}`, body);
  const seen = async (auth: Auth) => (await call(env, auth, 'GET', PARENT)).body.data;
  const row = async (auth: Auth, teacherId: string) =>
    (await seen(auth))[0].teachers.find((r: { teacher_id: string }) => r.teacher_id === teacherId);
  const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'PTM-1');
    const make = async (path: string, body: object) => {
      const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body);
      expect(res.status, path).toBe(201);
      return res.body.id as string;
    };
    const teacher = async (name: string) => {
      const email = `${name}.ptm@classsync.school`;
      const id = await make('teachers', { email, display_name: name, password: PASSWORD });
      return { id, auth: await login(env, email, 'mobile') };
    };
    anu = await teacher('Anu');
    biju = await teacher('Biju');
    const maths = await make('subjects', { name: 'PTM Maths' });
    const science = await make('subjects', { name: 'PTM Science' });
    otherDivision = await make(`classes/${fx.classId}/divisions`, { name: 'Z' });
    for (const [teacher_id, subject_id] of [[anu.id, maths], [biju.id, science]]) {
      await make('teaching-assignments', {
        teacher_id, class_id: fx.classId, division_id: fx.divisionId, subject_id, starts_on: '2026-01-01',
      });
    }
    // A classmate whose guardian is another family.
    const email = 'other.ptm@classsync.school';
    const contact = await make('linked-contacts', { email, display_name: 'Other parent', password: PASSWORD });
    otherStudent = await make('students', {
      name: 'Rahul Das', admission_no: 'PTM-2', class_id: fx.classId, division_id: fx.divisionId,
      primary_guardian: { linked_contact_id: contact },
    });
    otherParent = await login(env, email, 'mobile');
    await call(env, otherParent, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    await call(env, otherParent, 'PUT', '/v1/me/active-child', { student_id: otherStudent });
    for (const parent of [fx.parentA, fx.parentB]) {
      await call(env, parent, 'PUT', '/v1/me/active-child', { student_id: fx.studentId });
    }
    base = { store: new Map(env.KV.store), metadata: new Map(env.KV.metadata) };
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base.store) kv.store.set(k, v);
    for (const [k, v] of base.metadata) kv.metadata.set(k, v);
    env = createEnv('dev', kv);
    at('2026-06-10T09:00');
  });
  afterEach(() => setFeesClock(null));

  it('makes slots that fit between start and end', () => {
    expect(slotTimes({ start: '10:00', end: '10:50', slot_minutes: 20 })).toEqual(['10:00', '10:20']);
    expect(slotTimes({ start: '10:00', end: '10:10', slot_minutes: 15 })).toEqual([]);
    expect(slotTimes({ start: '23:30', end: '23:59', slot_minutes: 10 })).toEqual(['23:30', '23:40']);
  });

  it('a parent books each teacher; the other guardian, the teacher and the office see it', async () => {
    const id = await create();
    const [view] = await seen(fx.parentA);
    expect(view.teachers.map((r: Record<string, unknown>) => [r.name, r.subjects, r.free])).toEqual([
      ['Anu', ['PTM Maths'], ['10:00', '10:15', '10:30', '10:45']],
      ['Biju', ['PTM Science'], ['10:00', '10:15', '10:30', '10:45']],
    ]);
    expect((await book(fx.parentA, id, anu.id, '10:15')).status).toBe(200);
    expect((await row(fx.parentB, anu.id)).booking).toMatchObject({ time: '10:15', attended: null });
    // The child is busy then, so the other teacher's slot is not offered.
    expect((await row(fx.parentA, biju.id)).free).not.toContain('10:15');

    const list = (await call(env, anu.auth, 'GET', TEACHER)).body.data;
    expect(list).toMatchObject([{ id, slots: 4, booked: 1 }]);
    const slots = (await call(env, anu.auth, 'GET', `${TEACHER}/${id}`)).body.slots;
    expect(slots[0].booking).toBeNull();
    expect(slots[1].booking).toMatchObject({ student_name: 'Anjali Menon', attended: null });

    const office = (await call(env, fx.admin, 'GET', `${ADMIN}/${id}`)).body;
    expect(office).toMatchObject({ students: 2, students_booked: 1, slots_per_teacher: 4 });
    expect(office.teachers[0].bookings).toMatchObject([{ time: '10:15', student_name: 'Anjali Menon', attended: null }]);
    expect((await call(env, fx.admin, 'GET', ADMIN)).body.data).toMatchObject([{ id, booked: 1 }]);
  });

  it('gives a slot to one family, also when two ask at the same moment', async () => {
    const id = await create();
    const both = await Promise.all([book(fx.parentA, id, anu.id, '10:00'), book(otherParent, id, anu.id, '10:00')]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(code(both.find((r) => r.status === 409)!)).toBe('SLOT_TAKEN');
    const loser = both[0]!.status === 409 ? fx.parentA : otherParent;
    expect(await row(loser, anu.id)).toMatchObject({ booking: null, free: ['10:15', '10:30', '10:45'] });
  });

  it('moves and cancels a booking and frees the old slot', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:00');
    expect((await book(fx.parentB, id, anu.id, '10:30')).status).toBe(200);
    expect((await row(otherParent, anu.id)).free).toEqual(['10:00', '10:15', '10:45']);
    expect((await unbook(fx.parentA, id, anu.id)).status).toBe(200);
    expect((await row(otherParent, anu.id)).free).toHaveLength(4);
    expect((await unbook(fx.parentA, id, anu.id)).status).toBe(404);
  });

  it('never puts a parent in two places, also with two children', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:00');
    expect(code(await book(fx.parentA, id, biju.id, '10:00'))).toBe('CLASH');
    // The same parent, now for a second child.
    const contactA = fx.contactIds[0]!;
    await call(env, fx.admin, 'POST', '/v1/admin/roster/student-links', {
      student_id: otherStudent, linked_contact_id: contactA, is_primary_guardian: false,
    });
    expect((await call(env, fx.parentA, 'PUT', '/v1/me/active-child', { student_id: otherStudent })).status).toBe(200);
    expect(code(await book(fx.parentA, id, biju.id, '10:00'))).toBe('CLASH');
    expect((await row(fx.parentA, biju.id)).free).toEqual(['10:15', '10:30', '10:45']);
    // The child's other guardian is free at that time.
    expect((await book(otherParent, id, biju.id, '10:00')).status).toBe(200);
  });

  it('closes a slot when its time comes, by the clock in India', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:15');
    at('2026-06-20T10:15');
    expect(code(await book(fx.parentA, id, anu.id, '10:45'))).toBe('TOO_LATE');
    expect(code(await unbook(fx.parentA, id, anu.id))).toBe('TOO_LATE');
    expect(await row(fx.parentA, anu.id)).toMatchObject({ can_change: false });
    expect((await row(otherParent, anu.id)).free).toEqual(['10:30', '10:45']);
    expect(code(await book(otherParent, id, anu.id, '10:00'))).toBe('TOO_LATE');
  });

  it('the teacher records who came and what was agreed; only the family reads the note', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:00');
    const came = { student_id: fx.studentId, attended: true, note: 'Doing well', actions: 'Read daily' };
    expect(code(await outcome(anu.auth, id, '10:00', came))).toBe('TOO_EARLY');
    at('2026-06-20T10:05');
    expect((await outcome(biju.auth, id, '10:00', came)).status).toBe(404);
    expect((await outcome(anu.auth, id, '10:00', { ...came, student_id: otherStudent })).status).toBe(404);
    expect((await outcome(anu.auth, id, '10:00', { ...came, attended: false })).status).toBe(422);
    expect((await outcome(anu.auth, id, '10:00', came)).status).toBe(200);

    at('2026-06-25T10:00');
    expect((await row(fx.parentB, anu.id)).booking).toMatchObject({ attended: true, note: 'Doing well', actions: 'Read daily' });
    // A family that did not book has nothing to see afterwards.
    expect(await seen(otherParent)).toEqual([]);
    const office = await call(env, fx.admin, 'GET', `${ADMIN}/${id}`);
    expect(office.body.teachers[0].bookings[0].attended).toBe(true);
    expect(JSON.stringify(office.body)).not.toContain('Doing well');
  });

  it('protects bookings when the office changes a meeting', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:00');
    const change = (extra: object) => call(env, fx.admin, 'PUT', `${ADMIN}/${id}`, meeting(extra));
    for (const extra of [{ date: '2026-06-21' }, { end: '12:00' }, { slot_minutes: 10 }, { division_ids: [otherDivision] }]) {
      expect(code(await change(extra)), JSON.stringify(extra)).toBe('HAS_BOOKINGS');
    }
    expect((await change({ title: 'New name', division_ids: [fx.divisionId, otherDivision] })).status).toBe(200);
    expect((await seen(fx.parentA))[0].title).toBe('New name');
  });

  it('cancels with bookings, removes without', async () => {
    const id = await create();
    expect((await call(env, fx.admin, 'DELETE', `${ADMIN}/${id}`)).body).toEqual({ removed: true });
    expect(await seen(fx.parentA)).toEqual([]);

    const second = await create();
    await book(fx.parentA, second, anu.id, '10:00');
    expect((await call(env, fx.admin, 'DELETE', `${ADMIN}/${second}`)).body).toEqual({ removed: false });
    expect(await seen(fx.parentA)).toMatchObject([{ status: 'cancelled' }]);
    expect(await seen(otherParent)).toEqual([]);
    expect(code(await book(fx.parentA, second, anu.id, '10:15'))).toBe('CLOSED');
    expect(code(await call(env, fx.admin, 'DELETE', `${ADMIN}/${second}`))).toBe('CLOSED');
    // A cancelled meeting leaves its time free.
    await create();
  });

  it('is over when its end time comes, and what was recorded stays', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:00');
    at('2026-06-20T10:05');
    await outcome(anu.auth, id, '10:00', { student_id: fx.studentId, attended: true, note: 'Doing well', actions: '' });
    expect(await seen(fx.parentA)).toMatchObject([{ over: false }]);
    at('2026-06-20T11:00');
    expect(await seen(fx.parentA)).toMatchObject([{ over: true, status: 'open' }]);
    expect(await seen(otherParent)).toEqual([]);
    expect((await call(env, fx.admin, 'GET', ADMIN)).body.data).toMatchObject([{ over: true }]);
    expect(code(await call(env, fx.admin, 'DELETE', `${ADMIN}/${id}`))).toBe('CLOSED');
    expect(code(await call(env, fx.admin, 'PUT', `${ADMIN}/${id}`, meeting({ title: 'Late' })))).toBe('CLOSED');
    expect((await row(fx.parentA, anu.id)).booking).toMatchObject({ note: 'Doing well' });

    // Cancelled halfway: the note is still sent to the family.
    at('2026-06-20T10:05');
    expect((await call(env, fx.admin, 'DELETE', `${ADMIN}/${id}`)).body).toEqual({ removed: false });
    expect((await row(fx.parentA, anu.id)).booking).toMatchObject({ note: 'Doing well' });
  });

  it('refuses bad meetings', async () => {
    await create();
    for (const [extra, expected] of [
      [{ title: ' ' }, 'VALIDATION_ERROR'],
      [{ date: '2026-02-30' }, 'VALIDATION_ERROR'],
      [{ division_ids: [] }, 'VALIDATION_ERROR'],
      [{ slot_minutes: 0 }, 'VALIDATION_ERROR'],
      [{ division_ids: ['nope'] }, 'BAD_CLASS'],
      [{ end: '10:05' }, 'BAD_TIMES'],
      [{ end: '09:00' }, 'BAD_TIMES'],
      [{ date: '2026-06-09' }, 'BAD_DATE'],
      [{ date: '2027-06-20' }, 'BAD_DATE'],
      [{ start: '10:45', end: '12:00' }, 'OVERLAP'],
    ] as const) {
      expect(code(await call(env, fx.admin, 'POST', ADMIN, meeting(extra))), JSON.stringify(extra)).toBe(expected);
    }
    await create({ start: '11:00', end: '12:00' });
  });

  it('after a handover the old booking can only be cancelled', async () => {
    // The roster ends assignments by the real date, so this meeting is in the real future.
    setFeesClock(null);
    const id = await create({ date: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10) });
    await book(fx.parentA, id, anu.id, '10:00');
    const done = await call(env, fx.admin, 'POST', `/v1/admin/roster/teachers/${anu.id}/handover`, { to_teacher_id: biju.id });
    expect(done.status).toBe(200);
    expect(await row(fx.parentA, anu.id)).toMatchObject({ available: false, free: [], can_change: true });
    expect((await book(fx.parentA, id, anu.id, '10:15')).status).toBe(404);
    expect((await unbook(fx.parentA, id, anu.id)).status).toBe(200);
    expect((await seen(fx.parentA))[0].teachers).toHaveLength(1);
  });

  it('is closed to other classes, other roles and paused families', async () => {
    const id = await create({ division_ids: [otherDivision] });
    expect(await seen(fx.parentA)).toEqual([]);
    expect((await book(fx.parentA, id, anu.id, '10:00')).status).toBe(404);
    expect((await call(env, anu.auth, 'GET', TEACHER)).body.data).toEqual([]);
    expect((await call(env, anu.auth, 'POST', ADMIN, meeting())).status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', `${ADMIN}/${id}`)).status).toBe(403);
    expect((await call(env, fx.parentA, 'GET', TEACHER)).status).toBe(403);
    await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    expect((await call(env, fx.parentB, 'GET', PARENT)).status).toBe(403);
    expect((await book(fx.parentB, id, anu.id, '10:00')).status).toBe(403);
  });

  it('erases one child, and cleans up old meetings, in small steps', async () => {
    const id = await create();
    await book(fx.parentA, id, anu.id, '10:00');
    await book(fx.parentA, id, biju.id, '10:15');
    await book(otherParent, id, anu.id, '10:30');
    const kv = env.KV as unknown as KVNamespace;
    expect(await eraseStudentMeetings(kv, fx.studentId, new OpBudget(5))).toEqual({ deleted: 1, complete: false });
    expect(await eraseStudentMeetings(kv, fx.studentId, new OpBudget(50))).toEqual({ deleted: 1, complete: true });
    const left = () => [...env.KV.store.keys()].filter((k) => k.startsWith('meetings:'));
    expect(left().filter((k) => k.includes(fx.studentId))).toEqual([]);
    expect(left().filter((k) => k.startsWith('meetings:slot:'))).toHaveLength(1);

    expect((await purgeMeetings(kv, '2026-06-20T00:00:00Z', new OpBudget(50))).deleted).toBe(0);
    expect((await purgeMeetings(kv, '2026-06-21T00:00:00Z', new OpBudget(5))).complete).toBe(false);
    expect(await purgeMeetings(kv, '2026-06-21T00:00:00Z', new OpBudget(50))).toEqual({ deleted: 1, complete: true });
    expect(left()).toEqual(['meetings:all']);
  });
});
