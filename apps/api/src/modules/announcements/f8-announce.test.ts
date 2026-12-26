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

async function createTeacher(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  email: string,
) {
  const res = await app.request(
    '/v1/admin/roster/teachers',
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

type ClassFixture = {
  admin: Record<string, string>;
  classId: string;
  divisionId: string;
  studentId: string;
  linkId: string;
  parentEmail: string;
  classTeacherAuth: Record<string, string>;
};

async function seedClassFixture(
  env: ReturnType<typeof createEnv>,
  opts?: { assignClassTeacher?: boolean; admissionNo?: string },
): Promise<ClassFixture> {
  const assignClassTeacher = opts?.assignClassTeacher !== false;
  const admissionNo = opts?.admissionNo ?? 'ADM-F8-001';
  const admin = await loginWeb(env, {
    identifier: 'admin@classsync.school',
    password: PASSWORD,
  });
  const parent = await createLinkedContact(
    admin,
    env,
    `parent.${admissionNo}@classsync.school`,
  );
  const classTeacher = await createTeacher(
    admin,
    env,
    `teacher.${admissionNo}@classsync.school`,
  );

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
        primary_guardian: { linked_contact_id: parent.id },
      }),
    },
    env,
  );
  expect(createStudent.status).toBe(201);
  const student = (await createStudent.json()) as {
    id: string;
    primary_guardian: { link_id: string };
  };

  if (assignClassTeacher) {
    const ct = await app.request(
      '/v1/admin/roster/class-teachers',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          teacher_id: classTeacher.id,
          class_id: klass.id,
          division_id: division.id,
        }),
      },
      env,
    );
    expect(ct.status).toBe(201);
  }

  const teacherAuth = await loginMobile(env, {
    identifier: classTeacher.email,
    password: PASSWORD,
  });
  const mode = await app.request(
    '/v1/mode',
    {
      method: 'POST',
      headers: jsonHeaders(teacherAuth),
      body: JSON.stringify({ mode: 'Teacher' }),
    },
    env,
  );
  expect(mode.status).toBe(200);

  return {
    admin,
    classId: klass.id,
    divisionId: division.id,
    studentId: student.id,
    linkId: student.primary_guardian.link_id,
    parentEmail: parent.email,
    classTeacherAuth: teacherAuth,
  };
}

async function teacherSession(env: ReturnType<typeof createEnv>, email: string) {
  const auth = await loginMobile(env, { identifier: email, password: PASSWORD });
  const mode = await app.request(
    '/v1/mode',
    {
      method: 'POST',
      headers: jsonHeaders(auth),
      body: JSON.stringify({ mode: 'Teacher' }),
    },
    env,
  );
  expect(mode.status).toBe(200);
  return auth;
}

async function parentSession(env: ReturnType<typeof createEnv>, email: string) {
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

async function publishAnnouncement(
  teacherAuth: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  title: string,
  body: string,
) {
  return app.request(
    '/v1/teacher/announcements',
    {
      method: 'POST',
      headers: jsonHeaders(teacherAuth),
      body: JSON.stringify({ title, body }),
    },
    env,
  );
}

describe('F8 ClassTeacher class announce', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F8-auth: unauthenticated teacher announcements → 401', async () => {
    const res = await app.request('/v1/teacher/announcements', { method: 'POST' }, env);
    expect(res.status).toBe(401);
  });

  it('F8-AC1: ClassTeacher can publish to their main class/division', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F8-AC1' });
    const res = await publishAnnouncement(
      fx.classTeacherAuth,
      env,
      'PTA tomorrow',
      'Please assemble at 9am.',
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      announcement: { class_id: string; division_id: string; title: string };
      delivered_count: number;
    };
    expect(body.announcement.class_id).toBe(fx.classId);
    expect(body.announcement.division_id).toBe(fx.divisionId);
    expect(body.announcement.title).toBe('PTA tomorrow');
    expect(body.delivered_count).toBeGreaterThanOrEqual(1);
  });

  it('F8-AC2: LinkedContact sees class announcement for active child', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F8-AC2' });
    const pub = await publishAnnouncement(
      fx.classTeacherAuth,
      env,
      'Holiday',
      'School closed Friday.',
    );
    expect(pub.status).toBe(201);

    const parent = await parentSession(env, fx.parentEmail);
    const feed = await app.request('/v1/linked-contact/announcements', { headers: parent }, env);
    expect(feed.status).toBe(200);
    const body = (await feed.json()) as {
      data: Array<{ title: string; body: string }>;
    };
    expect(body.data.some((a) => a.title === 'Holiday' && a.body.includes('Friday'))).toBe(true);
  });

  it('F8-AC3: teacher who is not ClassTeacher receives 403 on create', async () => {
    const fx = await seedClassFixture(env, {
      admissionNo: 'ADM-F8-AC3',
      assignClassTeacher: false,
    });
    const other = await createTeacher(fx.admin, env, 'other.teacher@classsync.school');
    const otherAuth = await teacherSession(env, other.email);
    const res = await publishAnnouncement(otherAuth, env, 'Nope', 'Should fail');
    expect(res.status).toBe(403);
  });

  it('F8-AC4: extra audience fields ignored — scope stays ClassTeacher class', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F8-AC4A' });
    const res = await app.request(
      '/v1/teacher/announcements',
      {
        method: 'POST',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          title: 'Scoped',
          body: 'Only my class',
          class_id: 'fake-other-class',
          division_id: 'fake-division',
        }),
      },
      env,
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { announcement: { class_id: string } };
    expect(body.announcement.class_id).toBe(fx.classId);
    expect(body.announcement.class_id).not.toBe('fake-other-class');
  });

  it('F8-AC5: teacher history list retains published announcements', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F8-AC5' });
    const pub = await publishAnnouncement(fx.classTeacherAuth, env, 'First', 'Body one');
    expect(pub.status).toBe(201);

    const list = await app.request('/v1/teacher/announcements', { headers: fx.classTeacherAuth }, env);
    expect(list.status).toBe(200);
    const body = (await list.json()) as { data: Array<{ title: string }> };
    expect(body.data.some((a) => a.title === 'First')).toBe(true);
  });

  it('F8-AC6: frozen primary link — skipped_count ≥ 0; parent feed 403', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F8-AC6' });
    await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: fx.admin },
      env,
    );

    const pub = await publishAnnouncement(
      fx.classTeacherAuth,
      env,
      'While frozen',
      'Still sent from teacher',
    );
    expect(pub.status).toBe(201);
    const result = (await pub.json()) as { skipped_count: number };
    expect(result.skipped_count).toBeGreaterThanOrEqual(0);

    const parent = await parentSession(env, fx.parentEmail);
    const feed = await app.request('/v1/linked-contact/announcements', { headers: parent }, env);
    expect(feed.status).toBe(403);
  });

  it('F8-AC7: empty title or body returns 422', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F8-AC7' });
    const noTitle = await publishAnnouncement(fx.classTeacherAuth, env, '', 'Body');
    expect(noTitle.status).toBe(422);
    const noBody = await publishAnnouncement(fx.classTeacherAuth, env, 'Title', '');
    expect(noBody.status).toBe(422);
  });
});
