import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';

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

const PASSWORD = 'CorrectHorseBattery1!';
const SESSION_COOKIE = 'Set-Cookie';

async function loginWeb(env: ReturnType<typeof createEnv>, identifier: string) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get(SESSION_COOKIE) ?? '';
  const match = cookie.match(/classsync_session=([^;]+)/);
  expect(match).toBeTruthy();
  return { Cookie: `classsync_session=${match![1]}` };
}

async function loginMobile(env: ReturnType<typeof createEnv>, identifier: string) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as { access_token?: string };
  expect(body.access_token).toBeTruthy();
  return { Authorization: `Bearer ${body.access_token!}` };
}

function jsonHeaders(auth: Record<string, string>) {
  return { ...auth, 'Content-Type': 'application/json' };
}

type TestEnv = ReturnType<typeof createEnv>;
type Auth = Record<string, string>;

async function send(env: TestEnv, auth: Auth, method: string, path: string, body?: unknown) {
  return app.request(
    path,
    { method, headers: jsonHeaders(auth), ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    env,
  );
}

async function created<T = { id: string }>(env: TestEnv, auth: Auth, path: string, body: unknown): Promise<T> {
  const res = await send(env, auth, 'POST', path, body);
  expect(res.status).toBe(201);
  return (await res.json()) as T;
}

/**
 * Two classes, one division each. Asha (5A) has mother + father linked, Binu (6A) has the
 * same mother only, Chithra (6A) has her own guardian. In dev every new student is also linked
 * to the demo parent account, so guardian counts include one more (DEMO_PARENT).
 */
async function seed(env: TestEnv) {
  const admin = await loginWeb(env, 'admin@classsync.school');
  const contact = (name: string) =>
    created<{ id: string; email: string }>(env, admin, '/v1/admin/roster/linked-contacts', {
      email: `${name}@f23.school`,
      display_name: name,
      password: PASSWORD,
    });
  const mother = await contact('mother');
  const father = await contact('father');
  const other = await contact('other');
  const klass = async (name: string) => {
    const c = await created(env, admin, '/v1/admin/roster/classes', { name, grade: '5' });
    const d = await created(env, admin, `/v1/admin/roster/classes/${c.id}/divisions`, { name: 'A' });
    return { classId: c.id, divisionId: d.id };
  };
  const five = await klass('F23 Five');
  const six = await klass('F23 Six');
  const student = (name: string, at: typeof five, guardian: string) =>
    created<{ id: string; primary_guardian: { link_id: string } }>(env, admin, '/v1/admin/roster/students', {
      name,
      admission_no: `F23-${name}`,
      class_id: at.classId,
      division_id: at.divisionId,
      primary_guardian: { linked_contact_id: guardian },
    });
  const asha = await student('Asha', five, mother.id);
  const binu = await student('Binu', six, mother.id);
  const chithra = await student('Chithra', six, other.id);
  await created(env, admin, '/v1/admin/roster/student-links', {
    student_id: asha.id,
    linked_contact_id: father.id,
    is_primary_guardian: false,
  });
  return { admin, mother, father, other, five, six, asha, binu, chithra };
}

const DEMO_PARENT = 1;

const GROUPS = '/v1/admin/announcement-groups';
const ANNOUNCE = '/v1/admin/announcements';

type Group = { id: string; name: string; student_ids: string[] };
type CreateResult = {
  announcement: Record<string, unknown> & { id: string };
  delivered_count: number;
  skipped_count: number;
};

const makeGroup = (env: TestEnv, admin: Auth, name: string, student_ids: string[]) =>
  created<Group>(env, admin, GROUPS, { name, student_ids });

const notice = (group_id: string, extra: Record<string, unknown> = {}) => ({
  title: 'Practice',
  body: 'Bring boots.',
  audience: 'custom_group',
  group_id,
  ...extra,
});

/** Raw inbox of a parent for one child. */
async function inbox(env: TestEnv, email: string, studentId: string) {
  const auth = await loginMobile(env, email);
  await send(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
  await send(env, auth, 'PUT', '/v1/me/active-child', { student_id: studentId });
  const res = await send(env, auth, 'GET', '/v1/linked-contact/announcements');
  expect(res.status).toBe(200);
  const text = await res.text();
  return { text, titles: (JSON.parse(text) as { data: { title: string }[] }).data.map((row) => row.title) };
}

describe('F23 announcement custom groups', () => {
  let env: TestEnv;
  let fx: Awaited<ReturnType<typeof seed>>;

  beforeEach(async () => {
    env = createEnv();
    fx = await seed(env);
  });

  it('creates, lists, edits and deletes a group', async () => {
    const team = await makeGroup(env, fx.admin, '  Football   team ', [fx.asha.id, fx.asha.id, fx.chithra.id]);
    expect(team).toMatchObject({ name: 'Football team', student_ids: [fx.asha.id, fx.chithra.id] });
    await makeGroup(env, fx.admin, 'Choir', [fx.binu.id]);

    const list = async () =>
      ((await (await send(env, fx.admin, 'GET', GROUPS)).json()) as { items: Group[] }).items.map((g) => g.name);
    expect(await list()).toEqual(['Choir', 'Football team']);

    const renamed = await send(env, fx.admin, 'PATCH', `${GROUPS}/${team.id}`, { name: 'Football A' });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({ name: 'Football A', student_ids: [fx.asha.id, fx.chithra.id] });

    expect((await send(env, fx.admin, 'DELETE', `${GROUPS}/${team.id}`)).status).toBe(204);
    expect(await list()).toEqual(['Choir']);
    expect((await send(env, fx.admin, 'DELETE', `${GROUPS}/${team.id}`)).status).toBe(404);
    expect((await send(env, fx.admin, 'PATCH', `${GROUPS}/${team.id}`, { name: 'x' })).status).toBe(404);
  });

  it('refuses bad names, unknown students, empty and oversized groups', async () => {
    const ok = [fx.asha.id];
    for (const body of [
      { name: '  ', student_ids: ok },
      { name: 'x'.repeat(81), student_ids: ok },
      { name: 5, student_ids: ok },
      { name: 'A', student_ids: [] },
      { name: 'A' },
      { name: 'A', student_ids: 'all' },
      { name: 'A', student_ids: [fx.asha.id, 'nope'] },
      { name: 'A', student_ids: Array.from({ length: 501 }, (_, i) => `s${i}`) },
    ]) {
      expect((await send(env, fx.admin, 'POST', GROUPS, body)).status, JSON.stringify(body).slice(0, 80)).toBe(422);
    }
  });

  it('names are unique whatever the case, but a group can keep its own', async () => {
    const team = await makeGroup(env, fx.admin, 'Choir', [fx.asha.id]);
    const other = await makeGroup(env, fx.admin, 'Band', [fx.asha.id]);
    expect((await send(env, fx.admin, 'POST', GROUPS, { name: 'CHOIR', student_ids: [fx.binu.id] })).status).toBe(409);
    expect((await send(env, fx.admin, 'PATCH', `${GROUPS}/${other.id}`, { name: 'choir' })).status).toBe(409);
    expect((await send(env, fx.admin, 'PATCH', `${GROUPS}/${team.id}`, { name: 'choir' })).status).toBe(200);
  });

  it('reaches only the families in the group, and parents never see the group name', async () => {
    const group = await makeGroup(env, fx.admin, 'Remedial maths', [fx.asha.id, fx.chithra.id]);
    const preview = await send(env, fx.admin, 'GET', `${GROUPS}/${group.id}/preview`);
    expect(await preview.json()).toEqual({
      student_count: 2,
      deliverable_count: 3 + DEMO_PARENT,
      skipped_count: 0,
    });

    const result = await created<CreateResult>(env, fx.admin, ANNOUNCE, notice(group.id));
    expect(result).toMatchObject({
      delivered_count: 3 + DEMO_PARENT,
      skipped_count: 0,
      announcement: { audience: 'custom_group', group_id: group.id, group_name: 'Remedial maths', class_id: null },
    });
    expect(JSON.stringify(result)).not.toContain(fx.asha.id);

    const mother = await inbox(env, fx.mother.email, fx.asha.id);
    expect(mother.titles).toEqual(['Practice']);
    expect(mother.text).not.toContain('Remedial');
    expect(mother.text).not.toContain(group.id);
    expect((await inbox(env, fx.other.email, fx.chithra.id)).titles).toEqual(['Practice']);
    // Same mother, other child who is not in the group.
    expect((await inbox(env, fx.mother.email, fx.binu.id)).titles).toEqual([]);
  });

  it('later group changes do not change who has an earlier announcement', async () => {
    const group = await makeGroup(env, fx.admin, 'Trip', [fx.asha.id]);
    await created(env, fx.admin, ANNOUNCE, notice(group.id));
    await send(env, fx.admin, 'PATCH', `${GROUPS}/${group.id}`, { name: 'New', student_ids: [fx.chithra.id] });
    expect((await inbox(env, fx.mother.email, fx.asha.id)).titles).toEqual(['Practice']);
    expect((await inbox(env, fx.other.email, fx.chithra.id)).titles).toEqual([]);

    await send(env, fx.admin, 'DELETE', `${GROUPS}/${group.id}`);
    expect((await inbox(env, fx.mother.email, fx.asha.id)).titles).toEqual(['Practice']);
    const list = (await (await send(env, fx.admin, 'GET', ANNOUNCE)).json()) as { data: unknown[] };
    expect(list.data[0]).toMatchObject({ group_name: 'Trip' });
  });

  it('a correction goes to the original families, even after the group is deleted', async () => {
    const group = await makeGroup(env, fx.admin, 'Trip', [fx.asha.id]);
    const first = await created<CreateResult>(env, fx.admin, ANNOUNCE, notice(group.id));
    const other = await makeGroup(env, fx.admin, 'Other', [fx.chithra.id]);
    await send(env, fx.admin, 'DELETE', `${GROUPS}/${group.id}`);

    const fix = notice(other.id, { title: 'Correction', in_reply_to: first.announcement.id });
    const correction = await created<CreateResult>(env, fx.admin, ANNOUNCE, fix);
    expect(correction.announcement).toMatchObject({ group_id: group.id, group_name: 'Trip' });
    expect((await inbox(env, fx.mother.email, fx.asha.id)).titles.sort()).toEqual(['Correction', 'Practice']);
    expect((await inbox(env, fx.other.email, fx.chithra.id)).titles).toEqual([]);

    expect((await send(env, fx.admin, 'POST', ANNOUNCE, { ...fix, audience: 'school' })).status).toBe(422);
    const school = await created<CreateResult>(env, fx.admin, ANNOUNCE, { ...notice(''), audience: 'school' });
    const widened = notice(other.id, { in_reply_to: school.announcement.id });
    expect((await send(env, fx.admin, 'POST', ANNOUNCE, widened)).status).toBe(422);
  });

  it('needs a group that exists', async () => {
    expect((await send(env, fx.admin, 'POST', ANNOUNCE, notice('grp_nope'))).status).toBe(422);
    expect((await send(env, fx.admin, 'POST', ANNOUNCE, { ...notice(''), group_id: undefined })).status).toBe(422);
    expect((await send(env, fx.admin, 'GET', `${GROUPS}/grp_nope/preview`)).status).toBe(404);
  });

  it('frozen families count as skipped', async () => {
    const group = await makeGroup(env, fx.admin, 'Trip', [fx.asha.id]);
    await send(
      env,
      fx.admin,
      'POST',
      `/v1/admin/roster/student-links/${fx.asha.primary_guardian.link_id}/revoke-primary`,
    );
    const counts = await (await send(env, fx.admin, 'GET', `${GROUPS}/${group.id}/preview`)).json();
    expect(counts).toMatchObject({ student_count: 1, deliverable_count: 0 });
  });

  it('is admin only, and the audit log never holds the group name', async () => {
    const group = await makeGroup(env, fx.admin, 'Remedial maths', [fx.asha.id]);
    const parent = await loginMobile(env, fx.mother.email);
    for (const [method, path, body] of [
      ['GET', GROUPS, undefined],
      ['POST', GROUPS, { name: 'Mine', student_ids: [fx.asha.id] }],
      ['PATCH', `${GROUPS}/${group.id}`, { name: 'Mine' }],
      ['DELETE', `${GROUPS}/${group.id}`, undefined],
      ['GET', `${GROUPS}/${group.id}/preview`, undefined],
    ] as const) {
      expect((await send(env, parent, method, path, body)).status, `${method} ${path}`).toBe(403);
      expect((await send(env, {}, method, path, body)).status, `${method} ${path}`).toBe(401);
    }
    const audit = [...env.KV.store.entries()].filter(([, value]) => value.includes('announcement_group.create'));
    expect(audit.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit)).not.toContain('Remedial');
  });
});
