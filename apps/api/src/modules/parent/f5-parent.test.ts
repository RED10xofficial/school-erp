import { describe, it, expect, beforeEach } from 'vitest';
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

const PASSWORD = 'CorrectHorseBattery1!';
const COOKIE_HEADER = 'Set-Cookie';

async function loginWeb(
  env: ReturnType<typeof createEnv>,
  creds: { identifier: string; password: string },
) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
      body: JSON.stringify(creds),
    },
    env,
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get(COOKIE_HEADER) ?? '';
  const match = cookie.match(/classsync_session=([^;]+)/);
  expect(match).toBeTruthy();
  return { Cookie: `classsync_session=${match![1]}` };
}

async function loginMobile(
  env: ReturnType<typeof createEnv>,
  creds: { identifier: string; password: string },
) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
      body: JSON.stringify(creds),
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

async function createLinkedContact(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  email: string,
) {
  const res = await app.request(
    '/v1/admin/roster/linked-contacts',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        email,
        display_name: email.split('@')[0],
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; email: string };
}

async function seedStudentWithPrimary(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  admissionNo: string,
  linkedContactId: string,
) {
  const createClass = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Class ${admissionNo}`, grade: '5' }),
    },
    env,
  );
  expect(createClass.status).toBe(201);
  const klass = (await createClass.json()) as { id: string };

  const createDivision = await app.request(
    `/v1/admin/roster/classes/${klass.id}/divisions`,
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: 'A' }),
    },
    env,
  );
  expect(createDivision.status).toBe(201);
  const division = (await createDivision.json()) as { id: string };

  const createStudent = await app.request(
    '/v1/admin/roster/students',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        name: `Student ${admissionNo}`,
        admission_no: admissionNo,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: linkedContactId },
      }),
    },
    env,
  );
  expect(createStudent.status).toBe(201);
  const student = (await createStudent.json()) as {
    id: string;
    primary_guardian: { link_id: string };
  };
  return { studentId: student.id, linkId: student.primary_guardian.link_id };
}


async function parentSession(
  env: ReturnType<typeof createEnv>,
  email: string,
) {
  const auth = await loginMobile(env, { identifier: email, password: PASSWORD });
  const mode = await app.request(
    '/v1/mode',
    {
      method: 'POST',
      headers: jsonHeaders(auth),
      body: JSON.stringify({ mode: 'LinkedContact' }),
    },
    env,
  );
  expect(mode.status).toBe(200);
  return auth;
}

describe('F5 LinkedContact child switcher & dashboard', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F5-AC1: single active link — list returns one child; active-child + dashboard succeed', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'single.parent@classsync.school');
    const { studentId } = await seedStudentWithPrimary(
      admin,
      env,
      'ADM-F5-001',
      contact.id,
    );
    const parent = await parentSession(env, contact.email);

    const list = await app.request('/v1/linked-contact/children', { headers: parent }, env);
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      items: { student_id: string }[];
      total_active: number;
    };
    expect(listBody.total_active).toBe(1);
    expect(listBody.items).toHaveLength(1);
    expect(listBody.items[0].student_id).toBe(studentId);

    const setActive = await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: studentId }),
      },
      env,
    );
    expect(setActive.status).toBe(200);

    const dash = await app.request('/v1/linked-contact/dashboard', { headers: parent }, env);
    expect(dash.status).toBe(200);
  });

  it('F5-AC2: multiple active links — list returns all selectable children', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'multi.parent@classsync.school');
    const { studentId: s1 } = await seedStudentWithPrimary(admin, env, 'ADM-F5-M1', contact.id);
    const { studentId: s2 } = await seedStudentWithPrimary(admin, env, 'ADM-F5-M2', contact.id);
    const parent = await parentSession(env, contact.email);

    const list = await app.request('/v1/linked-contact/children', { headers: parent }, env);
    expect(list.status).toBe(200);
    const body = (await list.json()) as {
      items: { student_id: string }[];
      total_active: number;
    };
    expect(body.total_active).toBeGreaterThanOrEqual(2);
    const ids = body.items.map((i) => i.student_id);
    expect(ids).toContain(s1);
    expect(ids).toContain(s2);
  });

  it('F5-AC3: active-child persists on session and appears on GET /v1/me', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'persist.parent@classsync.school');
    const { studentId } = await seedStudentWithPrimary(
      admin,
      env,
      'ADM-F5-P1',
      contact.id,
    );
    const parent = await parentSession(env, contact.email);

    const setActive = await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: studentId }),
      },
      env,
    );
    expect(setActive.status).toBe(200);

    const me = await app.request('/v1/me', { headers: parent }, env);
    expect(me.status).toBe(200);
    const meBody = (await me.json()) as {
      user: { active_student_id?: string | null };
    };
    expect(meBody.user.active_student_id).toBe(studentId);
  });

  it('F5-AC4: search enabled when many children; q filters by display name', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'orphanage.parent@classsync.school');
    for (let i = 0; i < 13; i += 1) {
      await seedStudentWithPrimary(
        admin,
        env,
        `ADM-F5-BULK-${String(i).padStart(2, '0')}`,
        contact.id,
      );
    }
    const parent = await parentSession(env, contact.email);

    const list = await app.request('/v1/linked-contact/children', { headers: parent }, env);
    expect(list.status).toBe(200);
    const body = (await list.json()) as { search_enabled: boolean };
    expect(body.search_enabled).toBe(true);

    const filtered = await app.request(
      '/v1/linked-contact/children?q=Student%20ADM-F5-BULK-01',
      { headers: parent },
      env,
    );
    expect(filtered.status).toBe(200);
    const filteredBody = (await filtered.json()) as { items: { display_name: string }[] };
    expect(filteredBody.items.length).toBeGreaterThanOrEqual(1);
    expect(filteredBody.items.every((i) => i.display_name.includes('01'))).toBe(true);
  });

  it('F5-AC5: dashboard shell returns placeholder sections including quick links', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'dash.parent@classsync.school');
    const { studentId } = await seedStudentWithPrimary(
      admin,
      env,
      'ADM-F5-D1',
      contact.id,
    );
    const parent = await parentSession(env, contact.email);
    await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: studentId }),
      },
      env,
    );

    const dash = await app.request('/v1/linked-contact/dashboard', { headers: parent }, env);
    expect(dash.status).toBe(200);
    const body = (await dash.json()) as {
      stats: { id: string }[];
      subject_performance: unknown[];
      recent_tests: unknown[];
      rank: { rank_label: string };
      announcements: unknown[];
    };
    expect(body.stats.map((s) => s.id)).toEqual(['marks', 'attendance', 'study_hours']);
    expect(Array.isArray(body.subject_performance)).toBe(true);
    expect(Array.isArray(body.recent_tests)).toBe(true);
    expect(body.rank.rank_label).toBeDefined();
    expect(Array.isArray(body.announcements)).toBe(true);
  });

  it('F5-AC5b: dashboard returns study hours, rank, and activities when seeded', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'insights.parent@classsync.school');
    const { studentId } = await seedStudentWithPrimary(
      admin,
      env,
      'ADM-F5-INS',
      contact.id,
    );
    const parent = await parentSession(env, contact.email);

    const putInsights = await app.request(
      `/v1/admin/roster/students/${studentId}/insights`,
      {
        method: 'PUT',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          study_hours_today: 2,
          activities: [
            { id: 'a1', title: 'Sports', subtitle: 'Level 4', icon: 'sports' },
            { id: 'a2', title: 'Arts', subtitle: 'Activity completed', icon: 'arts' },
          ],
        }),
      },
      env,
    );
    expect(putInsights.status).toBe(200);

    await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: studentId }),
      },
      env,
    );

    const dash = await app.request('/v1/linked-contact/dashboard', { headers: parent }, env);
    expect(dash.status).toBe(200);
    const body = (await dash.json()) as {
      stats: Array<{ id: string; value: string }>;
      rank: { rank: number | null; rank_label: string; tier: string | null };
      activities: Array<{ title: string }>;
    };
    const study = body.stats.find((s) => s.id === 'study_hours');
    expect(study?.value).toBe('2h');
    expect(body.activities).toHaveLength(2);
    expect(body.activities[0]?.title).toBe('Sports');
    expect(body.rank.rank_label).toBeDefined();
  });

  it('F5-AC6: frozen students omitted; all frozen yields empty list', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'frozen.parent@classsync.school');
    const { linkId } = await seedStudentWithPrimary(admin, env, 'ADM-F5-F1', contact.id);
    const parent = await parentSession(env, contact.email);

    await app.request(
      `/v1/admin/roster/student-links/${linkId}/revoke-primary`,
      { method: 'POST', headers: admin },
      env,
    );

    const list = await app.request('/v1/linked-contact/children', { headers: parent }, env);
    expect(list.status).toBe(200);
    const body = (await list.json()) as { items: unknown[]; total_active: number };
    expect(body.total_active).toBe(0);
    expect(body.items).toHaveLength(0);
  });

  it('F5-AC7: children list paginates with cursor without unbounded fetch', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'page.parent@classsync.school');
    for (let i = 0; i < 25; i += 1) {
      await seedStudentWithPrimary(
        admin,
        env,
        `ADM-F5-PG-${String(i).padStart(2, '0')}`,
        contact.id,
      );
    }
    const parent = await parentSession(env, contact.email);

    const page1 = await app.request(
      '/v1/linked-contact/children?limit=10',
      { headers: parent },
      env,
    );
    expect(page1.status).toBe(200);
    const p1 = (await page1.json()) as {
      items: unknown[];
      next_cursor: string | null;
    };
    expect(p1.items).toHaveLength(10);
    expect(p1.next_cursor).toBeTruthy();

    const page2 = await app.request(
      `/v1/linked-contact/children?limit=10&cursor=${encodeURIComponent(p1.next_cursor!)}`,
      { headers: parent },
      env,
    );
    expect(page2.status).toBe(200);
    const p2 = (await page2.json()) as { items: unknown[] };
    expect(p2.items.length).toBeGreaterThan(0);
  });

  it('F5-AC8: set active child without active StudentLink returns 403', async () => {
    const admin = await loginWeb(env, {
      identifier: 'admin@classsync.school',
      password: PASSWORD,
    });
    const contact = await createLinkedContact(admin, env, 'idor.parent@classsync.school');
    await seedStudentWithPrimary(admin, env, 'ADM-F5-OWN', contact.id);
    const otherStudent = (
      await seedStudentWithPrimary(
        admin,
        env,
        'ADM-F5-OTHER',
        (await createLinkedContact(admin, env, 'other.f5@classsync.school')).id,
      )
    ).studentId;
    const parent = await parentSession(env, contact.email);

    const res = await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: otherStudent }),
      },
      env,
    );
    expect(res.status).toBe(403);
  });
});
