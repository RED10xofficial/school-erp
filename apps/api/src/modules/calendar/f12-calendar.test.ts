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
  const cookie = res.headers.get('Set-Cookie') ?? '';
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

type CalendarFixture = {
  admin: Record<string, string>;
  parentAuth: Record<string, string>;
  teacherAuth: Record<string, string>;
  classId: string;
  divisionId: string;
};

async function seedCalendarFixture(env: ReturnType<typeof createEnv>, tag: string): Promise<CalendarFixture> {
  const admin = await loginWeb(env, 'admin@classsync.school');

  const parentRes = await app.request(
    '/v1/admin/roster/linked-contacts',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        email: `parent.${tag}@classsync.school`,
        display_name: 'Parent',
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(parentRes.status).toBe(201);
  const parent = (await parentRes.json()) as { id: string; email: string };

  const teacherRes = await app.request(
    '/v1/admin/roster/teachers',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        email: `teacher.${tag}@classsync.school`,
        display_name: 'Teacher',
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(teacherRes.status).toBe(201);
  const teacher = (await teacherRes.json()) as { id: string; email: string };

  const createClass = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Class ${tag}`, grade: '5' }),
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
        name: `Student ${tag}`,
        admission_no: tag,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: parent.id },
      }),
    },
    env,
  );
  expect(createStudent.status).toBe(201);
  const student = (await createStudent.json()) as { id: string };

  const ct = await app.request(
    '/v1/admin/roster/class-teachers',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        teacher_id: teacher.id,
        class_id: klass.id,
        division_id: division.id,
      }),
    },
    env,
  );
  expect(ct.status).toBe(201);

  const parentAuth = await loginMobile(env, parent.email);
  await app.request(
    '/v1/mode',
    {
      method: 'POST',
      headers: jsonHeaders(parentAuth),
      body: JSON.stringify({ mode: 'LinkedContact' }),
    },
    env,
  );
  await app.request(
    '/v1/me/active-child',
    {
      method: 'PUT',
      headers: jsonHeaders(parentAuth),
      body: JSON.stringify({ student_id: student.id }),
    },
    env,
  );

  const teacherAuth = await loginMobile(env, teacher.email);
  await app.request(
    '/v1/mode',
    {
      method: 'POST',
      headers: jsonHeaders(teacherAuth),
      body: JSON.stringify({ mode: 'Teacher' }),
    },
    env,
  );

  return {
    admin,
    parentAuth,
    teacherAuth,
    classId: klass.id,
    divisionId: division.id,
  };
}

describe('F12 calendar', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(async () => {
    env = createEnv();
    await app.request('/v1/health', {}, env);
  });

  it('[AC 1–2] admin publishes school event; parent sees it', async () => {
    const fx = await seedCalendarFixture(env, 'cal1');

    const create = await app.request(
      '/v1/admin/calendar/events',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          title: 'Sports day',
          body: 'Bring water bottle',
          start_date: '2026-09-01',
          end_date: '2026-09-01',
          scope: 'school',
          publish: true,
        }),
      },
      env,
    );
    expect(create.status).toBe(201);

    const parentFeed = await app.request(
      '/v1/linked-contact/calendar/events',
      { headers: fx.parentAuth },
      env,
    );
    expect(parentFeed.status).toBe(200);
    const parentBody = (await parentFeed.json()) as { data: Array<{ title: string }> };
    expect(parentBody.data.some((row) => row.title === 'Sports day')).toBe(true);
  }, 120_000);

  it('[AC 3–5] teacher private note is not visible to parent', async () => {
    const fx = await seedCalendarFixture(env, 'cal2');

    const note = await app.request(
      '/v1/teacher/calendar/notes',
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ date: '2026-09-02', note: 'Prepare worksheets' }),
      },
      env,
    );
    expect(note.status).toBe(201);

    const parentNotes = await app.request('/v1/teacher/calendar/notes', { headers: fx.parentAuth }, env);
    expect(parentNotes.status).toBe(403);

    const parentFeed = await app.request(
      '/v1/linked-contact/calendar/events',
      { headers: fx.parentAuth },
      env,
    );
    expect(parentFeed.status).toBe(200);
    const parentBody = (await parentFeed.json()) as { data: Array<{ title?: string; note?: string }> };
    expect(parentBody.data.some((row) => row.note === 'Prepare worksheets')).toBe(false);
  }, 120_000);

  it('[AC 1] official event requires publish=true', async () => {
    const admin = await loginWeb(env, 'admin@classsync.school');
    const res = await app.request(
      '/v1/admin/calendar/events',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          title: 'Draft event',
          body: '',
          start_date: '2026-09-03',
          end_date: '2026-09-03',
          scope: 'school',
          publish: false,
        }),
      },
      env,
    );
    expect(res.status).toBe(422);
  });

  it('[AC 2] division-scoped event visible to parent in that division', async () => {
    const fx = await seedCalendarFixture(env, 'cal3');

    const create = await app.request(
      '/v1/admin/calendar/events',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          title: 'Division picnic',
          body: 'Pack lunch',
          start_date: '2026-09-04',
          end_date: '2026-09-04',
          scope: 'division',
          class_id: fx.classId,
          division_id: fx.divisionId,
          publish: true,
        }),
      },
      env,
    );
    expect(create.status).toBe(201);

    const parentFeed = await app.request(
      '/v1/linked-contact/calendar/events',
      { headers: fx.parentAuth },
      env,
    );
    expect(parentFeed.status).toBe(200);
    const parentBody = (await parentFeed.json()) as { data: Array<{ title: string }> };
    expect(parentBody.data.some((row) => row.title === 'Division picnic')).toBe(true);
  }, 120_000);
});
