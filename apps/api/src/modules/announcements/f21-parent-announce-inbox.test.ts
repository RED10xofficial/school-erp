import { describe, expect, it, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { createMarksAdHocAnnouncement, filterInbox, pageInbox } from './announce-store';

/**
 * F21 — Parent announce inbox.
 * AC 1. Full announce list renders newest-first with pagination/scroll.
 * AC 2. Search by keyword filters announcements.
 * AC 3. Filter chips: All, General, Marks — filters by announcement type.
 * AC 4. Home teaser (via F18) shows latest 3; tapping opens this inbox (mobile wiring; F18 UI test).
 */

function createMemoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list() {
      return { keys: [], list_complete: true, cursor: '' };
    },
  };
}

function createEnv() {
  return {
    ENVIRONMENT: 'dev',
    DB: {} as D1Database,
    KV: createMemoryKv() as unknown as KVNamespace,
    R2: {} as R2Bucket,
  } satisfies Env;
}

const PASSWORD = 'CorrectHorseBattery1!';
type Headers = Record<string, string>;

async function login(env: Env, identifier: string, client: 'web' | 'mobile'): Promise<Headers> {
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

async function post<T>(env: Env, path: string, auth: Headers, body: unknown, status = 201): Promise<T> {
  const res = await app.request(
    path,
    { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    env,
  );
  expect(res.status).toBe(status);
  return (await res.json()) as T;
}

/** One class, one class teacher, one parent with one child. */
async function seedInbox(env: Env) {
  const admin = await login(env, 'admin@classsync.school', 'web');
  const parent = await post<{ id: string }>(env, '/v1/admin/roster/linked-contacts', admin, {
    email: 'f21.parent@school.test',
    display_name: 'F21 Parent',
    password: PASSWORD,
  });
  const teacher = await post<{ id: string; user_id: string }>(env, '/v1/admin/roster/teachers', admin, {
    email: 'f21.teacher@school.test',
    display_name: 'Ms Asha',
    password: PASSWORD,
  });
  const klass = await post<{ id: string }>(env, '/v1/admin/roster/classes', admin, { name: 'Class 6', grade: '6' });
  const division = await post<{ id: string }>(env, `/v1/admin/roster/classes/${klass.id}/divisions`, admin, { name: 'B' });
  const student = await post<{ id: string }>(env, '/v1/admin/roster/students', admin, {
    name: 'F21 Child',
    admission_no: 'ADM-F21',
    class_id: klass.id,
    division_id: division.id,
    primary_guardian: { linked_contact_id: parent.id },
  });
  await post(env, '/v1/admin/roster/class-teachers', admin, {
    teacher_id: teacher.id,
    class_id: klass.id,
    division_id: division.id,
  });

  const teacherAuth = await login(env, 'f21.teacher@school.test', 'mobile');
  await post(env, '/v1/mode', teacherAuth, { mode: 'Teacher' }, 200);
  const parentAuth = await login(env, 'f21.parent@school.test', 'mobile');
  await post(env, '/v1/mode', parentAuth, { mode: 'LinkedContact' }, 200);

  return {
    teacherAuth,
    parentAuth,
    teacherUserId: teacher.user_id,
    classId: klass.id,
    divisionId: division.id,
    studentId: student.id,
  };
}

type InboxPage = {
  data: Array<{ id: string; title: string; announcement_type: 'general' | 'marks'; published_at: string }>;
  total: number;
  next_cursor: string | null;
};

async function inbox(env: Env, auth: Headers, query = '') {
  return app.request(`/v1/linked-contact/announcements${query}`, { headers: auth }, env);
}

describe('F21 — Parent announce inbox', () => {
  let env: ReturnType<typeof createEnv>;
  let fx: Awaited<ReturnType<typeof seedInbox>>;

  beforeEach(async () => {
    env = createEnv();
    fx = await seedInbox(env);
    for (const [title, body] of [
      ['Sports day', 'Wear white uniform on Friday.'],
      ['Holiday notice', 'School closed for Onam.'],
      ['Library week', 'Bring your library card.'],
    ]) {
      await post(env, '/v1/teacher/announcements', fx.teacherAuth, { title, body });
      // Notices in the same millisecond have no defined order; keep them apart so newest-first is testable.
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await createMarksAdHocAnnouncement(env.KV, {
      userId: fx.teacherUserId,
      classId: fx.classId,
      divisionId: fx.divisionId,
      subjectName: 'Mathematics',
    });
  });

  it('AC 1: list is newest-first and pages with a cursor until exhausted', async () => {
    const first = (await (await inbox(env, fx.parentAuth, '?limit=2')).json()) as InboxPage;
    expect(first.total).toBe(4);
    expect(first.data).toHaveLength(2);
    expect(first.data[0]!.title).toBe('Marks published — Mathematics');
    expect(first.next_cursor).toBeTruthy();

    const second = (await (
      await inbox(env, fx.parentAuth, `?limit=2&cursor=${encodeURIComponent(first.next_cursor!)}`)
    ).json()) as InboxPage;
    expect(second.data).toHaveLength(2);
    expect(second.next_cursor).toBeNull();

    const all = [...first.data, ...second.data];
    expect(new Set(all.map((a) => a.id)).size).toBe(4);
    const times = all.map((a) => a.published_at);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('AC 2: keyword search matches title, body and teacher name, case-insensitively', async () => {
    const byBody = (await (await inbox(env, fx.parentAuth, '?q=ONAM')).json()) as InboxPage;
    expect(byBody.data.map((a) => a.title)).toEqual(['Holiday notice']);

    const byTeacher = (await (await inbox(env, fx.parentAuth, '?q=asha')).json()) as InboxPage;
    expect(byTeacher.total).toBe(4);

    const none = (await (await inbox(env, fx.parentAuth, '?q=nothing-like-this')).json()) as InboxPage;
    expect(none.data).toEqual([]);
    expect(none.next_cursor).toBeNull();
  });

  it('AC 3: All / General / Marks filter by announcement type, and combine with search', async () => {
    const marks = (await (await inbox(env, fx.parentAuth, '?type=marks')).json()) as InboxPage;
    expect(marks.data.map((a) => a.announcement_type)).toEqual(['marks']);

    const general = (await (await inbox(env, fx.parentAuth, '?type=general')).json()) as InboxPage;
    expect(general.total).toBe(3);
    expect(general.data.every((a) => a.announcement_type === 'general')).toBe(true);

    const all = (await (await inbox(env, fx.parentAuth, '?type=all')).json()) as InboxPage;
    expect(all.total).toBe(4);

    const combined = (await (await inbox(env, fx.parentAuth, '?type=marks&q=onam')).json()) as InboxPage;
    expect(combined.total).toBe(0);
  });

  it('rejects bad parameters with 400', async () => {
    expect((await inbox(env, fx.parentAuth, '?type=sports')).status).toBe(400);
    expect((await inbox(env, fx.parentAuth, '?limit=0')).status).toBe(400);
    expect((await inbox(env, fx.parentAuth, '?cursor=not-a-cursor')).status).toBe(400);
    expect((await inbox(env, fx.parentAuth, `?q=${'x'.repeat(101)}`)).status).toBe(400);
  });

  it('caps page size at 50', async () => {
    const res = (await (await inbox(env, fx.parentAuth, '?limit=500')).json()) as InboxPage;
    expect(res.data).toHaveLength(4);
  });

  it('AC 4: home teaser shows the latest 3 from the same list as the inbox, school notices included', async () => {
    const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
    await tick();
    // A general notice whose words look like marks must stay "general" on the home card.
    await post(env, '/v1/teacher/announcements', fx.teacherAuth, {
      title: 'Sports day results',
      body: 'Well done to every house.',
    });
    await tick();
    const admin = await login(env, 'admin@classsync.school', 'web');
    await post(env, '/v1/admin/announcements', admin, {
      title: 'School closed Monday',
      body: 'Local election holiday.',
      audience: 'school',
    });

    const list = (await (await inbox(env, fx.parentAuth)).json()) as InboxPage & {
      data: Array<{ body: string }>;
    };
    expect(list.total).toBe(6);
    expect(list.data[0]!.title).toBe('School closed Monday');

    const parentJson = new Headers(fx.parentAuth);
    parentJson.set('Content-Type', 'application/json');
    const setActive = await app.request(
      '/v1/me/active-child',
      { method: 'PUT', headers: parentJson, body: JSON.stringify({ student_id: fx.studentId }) },
      env,
    );
    expect(setActive.status).toBe(200);

    const dash = await app.request('/v1/linked-contact/dashboard', { headers: fx.parentAuth }, env);
    expect(dash.status).toBe(200);
    const home = (await dash.json()) as {
      announcements: Array<{ id: string; type: 'general' | 'marks' }>;
    };
    expect(home.announcements).toHaveLength(3);
    expect(home.announcements.map((a) => a.id)).toEqual(list.data.slice(0, 3).map((a) => a.id));
    expect(home.announcements.map((a) => a.type)).toEqual(
      list.data.slice(0, 3).map((a) => a.announcement_type),
    );
    expect(home.announcements[1]!.type).toBe('general');
  });
});

describe('F21 — inbox helpers', () => {
  const rows = [
    { title: 'A', body: 'x', author_display_name: 'T', published_at: '3', announcement_type: 'general' as const },
    { title: 'B', body: 'Exam result', author_display_name: 'T', published_at: '2', announcement_type: 'marks' as const },
  ];

  it('filterInbox treats a blank query as no search', () => {
    expect(filterInbox(rows, { q: '   ' })).toHaveLength(2);
    expect(filterInbox(rows, { q: 'exam', type: 'marks' })).toHaveLength(1);
  });

  it('pageInbox returns no cursor on the last page', () => {
    expect(pageInbox(rows, 0, 1).next_cursor).toBeTruthy();
    expect(pageInbox(rows, 1, 1).next_cursor).toBeNull();
  });
});
