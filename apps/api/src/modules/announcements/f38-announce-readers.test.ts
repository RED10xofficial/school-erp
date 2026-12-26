import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OpBudget } from '../retention/expire';
import { eraseStudentAnnouncements } from './admin-announce-store';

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

const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

const ADMIN = '/v1/admin/announcements';
const PARENT = '/v1/linked-contact/announcements';
const TEACHER = '/v1/teacher/announcements';

let env: TestEnv;
let fx: Fixture;

const send = (body: Record<string, unknown> = {}) =>
  call(env, fx.admin, 'POST', ADMIN, { title: 'PTA', body: 'Please come.', audience: 'school', ...body });
const titles = async (auth: Auth, path = PARENT) =>
  (await call(env, auth, 'GET', path)).body.data.map((row: { title: string }) => row.title);
const readers = async (id: string) => (await call(env, fx.admin, 'GET', `${ADMIN}/${id}/readers`)).body;

async function addTeacher(tag: string): Promise<{ id: string; auth: Auth }> {
  const email = `teacher.${tag}@classsync.school`;
  const created = await call(env, fx.admin, 'POST', '/v1/admin/roster/teachers', {
    email,
    display_name: `Teacher ${tag}`,
    password: PASSWORD,
  });
  const auth = await login(env, email, 'mobile');
  await call(env, auth, 'POST', '/v1/mode', { mode: 'Teacher' });
  return { id: created.body.id, auth };
}

beforeEach(async () => {
  env = createEnv();
  fx = await seed(env, 'f38');
});
afterEach(() => setFeesClock(null));

describe('F38 — who opened and confirmed', () => {
  it('counts a family once a guardian opens it, and keeps the first time', async () => {
    at('2026-07-01T09:00');
    const id = (await send()).body.announcement.id;
    const before = (await call(env, fx.parentA, 'GET', PARENT)).body.data[0];
    expect(before).toMatchObject({ from_office: true, receipt: { read_at: null, acknowledged_at: null } });
    const mine = (r: { rows: { id: string }[] }) => r.rows.find((row) => row.id === fx.studentId);
    expect(mine(await readers(id))).toMatchObject({ read_at: null, unreachable: false, guardian: 'Parent a', class_label: 'Class f38 A' });

    at('2026-07-01T10:00');
    expect((await call(env, fx.parentB, 'POST', `${PARENT}/${id}/read`)).status).toBe(200);
    at('2026-07-01T11:00');
    await call(env, fx.parentB, 'POST', `${PARENT}/${id}/read`);
    const report = await readers(id);
    expect(report).toMatchObject({ kind: 'families', needs_ack: false, tracked: true });
    expect(mine(report)).toMatchObject({ read_at: '2026-07-01T04:30:00.000Z', read_by: 'Parent b', acknowledged_at: null });
    // The other guardian still sees it as new.
    expect((await call(env, fx.parentA, 'GET', PARENT)).body.data[0].receipt.read_at).toBeNull();
    expect((await call(env, fx.parentB, 'GET', PARENT)).body.data[0].receipt.read_at).toBeTruthy();
  });

  it('confirms only notices that ask for it, and confirming counts as opening', async () => {
    const plain = (await send()).body.announcement.id;
    expect(code(await call(env, fx.parentA, 'POST', `${PARENT}/${plain}/acknowledge`))).toBe('VALIDATION_ERROR');
    const id = (await send({ needs_ack: true })).body.announcement.id;
    expect((await call(env, fx.parentA, 'POST', `${PARENT}/${id}/acknowledge`)).body.receipt.acknowledged_at).toBeTruthy();
    // Opening it again afterwards does not undo the confirmation.
    await call(env, fx.parentA, 'POST', `${PARENT}/${id}/read`);
    const row = (await readers(id)).rows.find((r: { id: string }) => r.id === fx.studentId);
    expect(row).toMatchObject({ acknowledged_by: 'Parent a', read_by: 'Parent a' });
    expect((await send({ needs_ack: 'yes' })).status).toBe(422);
  });

  it('refuses a notice the reader cannot see', async () => {
    const teacher = await addTeacher('t1');
    const staff = (await send({ audience: 'all_teachers' })).body.announcement.id;
    expect((await call(env, fx.parentA, 'POST', `${PARENT}/${staff}/read`)).status).toBe(404);
    const school = (await send()).body.announcement.id;
    expect((await call(env, teacher.auth, 'POST', `${TEACHER}/${school}/read`)).status).toBe(404);
    expect((await call(env, fx.parentA, 'GET', `${ADMIN}/${school}/readers`)).status).toBe(403);
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/ann_none/readers`)).status).toBe(404);
  });

  it('lists teachers for a staff notice', async () => {
    const one = await addTeacher('t1');
    await addTeacher('t2');
    const id = (await send({ audience: 'all_teachers', needs_ack: true })).body.announcement.id;
    expect((await call(env, one.auth, 'GET', `${TEACHER}/inbox`)).body.data[0]).toMatchObject({ needs_ack: true, receipt: { read_at: null } });
    expect((await call(env, one.auth, 'POST', `${TEACHER}/${id}/acknowledge`)).status).toBe(200);
    const report = await readers(id);
    expect(report.kind).toBe('teachers');
    const names = (done: boolean) =>
      report.rows.filter((r: { acknowledged_at: string | null }) => !!r.acknowledged_at === done).map((r: { name: string }) => r.name);
    expect(names(true)).toEqual(['Teacher t1']);
    expect(names(false)).toContain('Teacher t2');
  });

  it('shows a family nobody can reach, and ignores a guardian who lost access', async () => {
    const id = (await send()).body.announcement.id;
    await call(env, fx.parentB, 'POST', `${PARENT}/${id}/read`);
    const links = [...env.KV.store.entries()].filter(([k, v]) => k.startsWith('roster:link:') && v.includes(fx.studentId));
    for (const [key, value] of links) env.KV.store.set(key, JSON.stringify({ ...JSON.parse(value), is_restricted: true }));
    const row = (await readers(id)).rows.find((r: { id: string }) => r.id === fx.studentId);
    expect(row).toMatchObject({ unreachable: true, read_at: null, guardian: null });
  });

  it('stops recording after 180 days', async () => {
    at('2026-01-01T09:00');
    const id = (await send()).body.announcement.id;
    at('2026-07-15T09:00');
    expect((await call(env, fx.parentA, 'GET', PARENT)).body.data[0].receipt).toBeNull();
    expect((await call(env, fx.parentA, 'POST', `${PARENT}/${id}/read`)).status).toBe(404);
    expect(await readers(id)).toMatchObject({ tracked: false, rows: [] });
  });
});

describe('F38 — send later', () => {
  it('stays hidden until its time, then appears for parents and in the history, newest first', async () => {
    at('2026-07-01T09:00');
    await send({ title: 'Now' });
    const later = await send({ title: 'Later', publish_at: '2026-07-01T12:00' });
    expect(later.status).toBe(201);
    expect(later.body).toMatchObject({ scheduled: true, announcement: { published_at: '2026-07-01T06:30:00.000Z' } });
    const id = later.body.announcement.id;
    expect(await titles(fx.parentA)).toEqual(['Now']);
    expect(await titles(fx.admin, ADMIN)).toEqual(['Now']);
    expect(await titles(fx.admin, `${ADMIN}/scheduled`)).toEqual(['Later']);
    expect((await call(env, fx.parentA, 'POST', `${PARENT}/${id}/read`)).status).toBe(404);
    expect((await call(env, fx.admin, 'GET', `${ADMIN}/${id}/readers`)).status).toBe(404);
    expect((await send({ in_reply_to: id })).status).toBe(422);

    at('2026-07-01T11:59');
    await send({ title: 'Between' });
    expect(await titles(fx.parentA)).toEqual(['Between', 'Now']);
    at('2026-07-01T12:00');
    expect(await titles(fx.parentA)).toEqual(['Later', 'Between', 'Now']);
    at('2026-07-01T13:00');
    await send({ title: 'After' });
    expect(await titles(fx.admin, ADMIN)).toEqual(['After', 'Later', 'Between', 'Now']);
    expect(await titles(fx.admin, `${ADMIN}/scheduled`)).toEqual([]);
  });

  it('refuses a past or impossible time, and fee reminders', async () => {
    at('2026-07-01T09:00');
    for (const publish_at of ['2026-07-01T09:00', '2026-06-30T10:00', '2026-02-30T10:00', '2028-01-01T10:00', '2026-07-02', 'x', 5]) {
      expect(code(await send({ publish_at })), String(publish_at)).toBe('BAD_PUBLISH_AT');
    }
    expect((await send({ audience: 'fee_overdue', publish_at: '2026-07-02T10:00' })).status).toBe(422);
    expect(await titles(fx.admin, `${ADMIN}/scheduled`)).toEqual([]);
  });

  it('can be changed, sent now or cancelled, but not once it has gone out', async () => {
    at('2026-07-01T09:00');
    const id = (await send({ publish_at: '2026-07-02T10:00' })).body.announcement.id;
    const path = `${ADMIN}/${id}/schedule`;
    const changed = await call(env, fx.admin, 'PUT', path, {
      title: 'New', body: 'Text', publish_at: '2026-07-03T10:00', needs_ack: true, pinned_until: '2026-07-05',
    });
    expect(changed.body.announcement).toMatchObject({ title: 'New', needs_ack: true, published_at: '2026-07-03T04:30:00.000Z' });
    expect(code(await call(env, fx.admin, 'PUT', path, { title: 'New', body: 'Text' }))).toBe('BAD_PUBLISH_AT');
    expect((await call(env, fx.admin, 'PUT', path, { title: ' ', body: 'Text', publish_at: null })).status).toBe(422);
    expect(await titles(fx.parentA)).toEqual([]);
    expect((await call(env, fx.admin, 'PUT', path, { title: 'Sent', body: 'Text', publish_at: null })).status).toBe(200);
    expect(await titles(fx.parentA)).toEqual(['Sent']);
    expect(await titles(fx.admin, ADMIN)).toEqual(['Sent']);
    expect(code(await call(env, fx.admin, 'DELETE', path))).toBe('ALREADY_SENT');

    const other = (await send({ publish_at: '2026-07-02T10:00' })).body.announcement.id;
    expect((await call(env, fx.admin, 'DELETE', `${ADMIN}/${other}/schedule`)).status).toBe(200);
    at('2026-07-03T10:00');
    expect(await titles(fx.parentA)).toEqual(['Sent']);
    expect([...env.KV.store.values()].some((v) => v.includes(other) && v.startsWith('['))).toBe(false);
  });
});

describe('F38 — pinned', () => {
  it('keeps a notice on top until its last day, also on the home screen', async () => {
    at('2026-07-01T09:00');
    await send({ title: 'Pinned', pinned_until: '2026-07-03' });
    at('2026-07-02T09:00');
    await send({ title: 'Newer' });
    expect(await titles(fx.parentA)).toEqual(['Pinned', 'Newer']);
    expect((await call(env, fx.parentA, 'GET', PARENT)).body.data[0].pinned).toBe(true);
    const home = await call(env, fx.parentA, 'GET', '/v1/linked-contact/dashboard');
    expect(home.body.announcements[0].id).toBe((await call(env, fx.parentA, 'GET', PARENT)).body.data[0].id);
    at('2026-07-03T23:59');
    expect(await titles(fx.parentA)).toEqual(['Pinned', 'Newer']);
    at('2026-07-04T00:00');
    expect(await titles(fx.parentA)).toEqual(['Newer', 'Pinned']);
  });

  it('can be pinned and unpinned later; a day before it goes out is refused', async () => {
    at('2026-07-01T09:00');
    const id = (await send({ title: 'Old' })).body.announcement.id;
    at('2026-07-01T10:00');
    await send({ title: 'Newer' });
    const pin = (pinned_until: unknown) => call(env, fx.admin, 'PUT', `${ADMIN}/${id}/pin`, { pinned_until });
    expect((await pin('2026-07-02')).body.announcement.pinned_until).toBe('2026-07-02');
    expect(await titles(fx.parentA)).toEqual(['Old', 'Newer']);
    expect((await pin(null)).body.announcement.pinned_until).toBeNull();
    expect(await titles(fx.parentA)).toEqual(['Newer', 'Old']);
    expect(code(await pin('2026-06-30'))).toBe('BAD_PINNED_UNTIL');
    expect(code(await pin(undefined))).toBe('BAD_PINNED_UNTIL');
    expect(code(await send({ publish_at: '2026-07-05T10:00', pinned_until: '2026-07-04' }))).toBe('BAD_PINNED_UNTIL');
  });
});

describe('F38 — erasing', () => {
  it("removes the records of a notice sent only to the child's family, and one still waiting", async () => {
    at('2026-07-01T09:00');
    const id = (await send({ audience: 'student', student_id: fx.studentId })).body.announcement.id;
    await send({ audience: 'student', student_id: fx.studentId, publish_at: '2026-07-09T09:00' });
    await call(env, fx.parentA, 'POST', `${PARENT}/${id}/read`);
    expect([...env.KV.store.keys()].some((k) => k.startsWith('announce:receipt:'))).toBe(true);
    const result = await eraseStudentAnnouncements(env.KV as unknown as KVNamespace, fx.studentId, new OpBudget(100));
    expect(result).toEqual({ deleted: 2, complete: true });
    expect([...env.KV.store.keys()].some((k) => k.startsWith('announce:receipt:'))).toBe(false);
    expect(await titles(fx.admin, `${ADMIN}/scheduled`)).toEqual([]);
  });
});
