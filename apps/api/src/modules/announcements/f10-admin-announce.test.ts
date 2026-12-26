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
      body: JSON.stringify({ email, display_name: email.split('@')[0], password: PASSWORD }),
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
      body: JSON.stringify({ email, display_name: email.split('@')[0], password: PASSWORD }),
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
};

async function seedClass(env: ReturnType<typeof createEnv>, admissionNo: string): Promise<ClassFixture> {
  const admin = await loginWeb(env, 'admin@classsync.school');
  const parent = await createLinkedContact(admin, env, `parent.${admissionNo}@classsync.school`);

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

  return {
    admin,
    classId: klass.id,
    divisionId: division.id,
    studentId: student.id,
    linkId: student.primary_guardian.link_id,
    parentEmail: parent.email,
  };
}

async function parentSession(env: ReturnType<typeof createEnv>, email: string) {
  const auth = await loginMobile(env, email);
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

async function teacherSession(env: ReturnType<typeof createEnv>, email: string) {
  const auth = await loginMobile(env, email);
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

async function createAdminAnnouncement(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  body: Record<string, unknown>,
) {
  return app.request(
    '/v1/admin/announcements',
    { method: 'POST', headers: jsonHeaders(admin), body: JSON.stringify(body) },
    env,
  );
}

type CreateResult = {
  announcement: {
    id: string;
    title: string;
    body: string;
    audience: string;
    student_id?: string | null;
    in_reply_to?: string | null;
  };
  delivered_count: number;
  skipped_count: number;
};

describe('F10 Admin announcements', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F10-auth: unauthenticated admin announcements → 401', async () => {
    const post = await app.request('/v1/admin/announcements', { method: 'POST' }, env);
    expect(post.status).toBe(401);
    const list = await app.request('/v1/admin/announcements', { method: 'GET' }, env);
    expect(list.status).toBe(401);
  });

  it('F10-AC1: Admin can create announcements with audience: school | class | division | student.', async () => {
    const fx = await seedClass(env, 'ADM-F10-AC1');

    const school = await createAdminAnnouncement(fx.admin, env, {
      title: 'School hols',
      body: 'Closed Monday.',
      audience: 'school',
    });
    expect(school.status).toBe(201);
    const schoolBody = (await school.json()) as CreateResult;
    expect(schoolBody.announcement.audience).toBe('school');
    expect(schoolBody.delivered_count).toBeGreaterThanOrEqual(1);

    const klass = await createAdminAnnouncement(fx.admin, env, {
      title: 'Class trip',
      body: 'Bring water.',
      audience: 'class',
      class_id: fx.classId,
    });
    expect(klass.status).toBe(201);
    expect(((await klass.json()) as CreateResult).announcement.audience).toBe('class');

    const division = await createAdminAnnouncement(fx.admin, env, {
      title: 'Division A',
      body: 'Assembly at 8.',
      audience: 'division',
      class_id: fx.classId,
      division_id: fx.divisionId,
    });
    expect(division.status).toBe(201);
    expect(((await division.json()) as CreateResult).announcement.audience).toBe('division');

    const student = await createAdminAnnouncement(fx.admin, env, {
      title: 'Fee reminder',
      body: 'Due Friday.',
      audience: 'student',
      student_id: fx.studentId,
    });
    expect(student.status).toBe(201);
    const studentBody = (await student.json()) as CreateResult;
    expect(studentBody.announcement.audience).toBe('student');
    expect(studentBody.announcement.student_id).toBe(fx.studentId);

    const list = await app.request('/v1/admin/announcements', { headers: fx.admin }, env);
    expect(list.status).toBe(200);
    const page = (await list.json()) as { data: Array<{ title: string }> };
    expect(page.data.map((a) => a.title)).toEqual(
      expect.arrayContaining(['School hols', 'Class trip', 'Division A', 'Fee reminder']),
    );
  });

  it('F10-AC2: Non-frozen LinkedContacts of targeted students see the announcement.', async () => {
    const targeted = await seedClass(env, 'ADM-F10-AC2A');
    const other = await seedClass(env, 'ADM-F10-AC2B');

    const pub = await createAdminAnnouncement(targeted.admin, env, {
      title: 'Class only',
      body: 'Sports day.',
      audience: 'class',
      class_id: targeted.classId,
    });
    expect(pub.status).toBe(201);

    const inAudience = await parentSession(env, targeted.parentEmail);
    const feedIn = await app.request('/v1/linked-contact/announcements', { headers: inAudience }, env);
    expect(feedIn.status).toBe(200);
    const inBody = (await feedIn.json()) as { data: Array<{ title: string }> };
    expect(inBody.data.some((a) => a.title === 'Class only')).toBe(true);

    const outAudience = await parentSession(env, other.parentEmail);
    const feedOut = await app.request('/v1/linked-contact/announcements', { headers: outAudience }, env);
    expect(feedOut.status).toBe(200);
    const outBody = (await feedOut.json()) as { data: Array<{ title: string }> };
    expect(outBody.data.some((a) => a.title === 'Class only')).toBe(false);
  });

  it('F10-AC3: Frozen contacts are skipped; Admin sees skipped/undeliverable count.', async () => {
    const fx = await seedClass(env, 'ADM-F10-AC3');
    await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: fx.admin },
      env,
    );

    const pub = await createAdminAnnouncement(fx.admin, env, {
      title: 'While frozen',
      body: 'Still published.',
      audience: 'division',
      class_id: fx.classId,
      division_id: fx.divisionId,
    });
    expect(pub.status).toBe(201);
    const result = (await pub.json()) as CreateResult;
    expect(result.skipped_count).toBeGreaterThanOrEqual(1);

    const parent = await parentSession(env, fx.parentEmail);
    const feed = await app.request('/v1/linked-contact/announcements', { headers: parent }, env);
    expect(feed.status).toBe(403);
  });

  it('F10-AC4: Non-Admin receives 403 on create.', async () => {
    const fx = await seedClass(env, 'ADM-F10-AC4');
    const teacher = await createTeacher(fx.admin, env, 'teacher.f10ac4@classsync.school');
    const teacherAuth = await loginMobile(env, teacher.email);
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

    const res = await createAdminAnnouncement(teacherAuth, env, {
      title: 'Nope',
      body: 'Teachers cannot use admin announce.',
      audience: 'school',
    });
    expect(res.status).toBe(403);
  });

  it('F10-AC5: Student-targeted announcement is visible to all active LinkedContacts of that student.', async () => {
    const fx = await seedClass(env, 'ADM-F10-AC5');
    const second = await createLinkedContact(fx.admin, env, 'second.f10ac5@classsync.school');
    const link = await app.request(
      '/v1/admin/roster/student-links',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          student_id: fx.studentId,
          linked_contact_id: second.id,
          is_primary_guardian: false,
        }),
      },
      env,
    );
    expect(link.status).toBe(201);

    const pub = await createAdminAnnouncement(fx.admin, env, {
      title: 'Both guardians',
      body: 'Please sign the form.',
      audience: 'student',
      student_id: fx.studentId,
    });
    expect(pub.status).toBe(201);
    expect(((await pub.json()) as CreateResult).delivered_count).toBeGreaterThanOrEqual(2);

    for (const email of [fx.parentEmail, second.email]) {
      const auth = await parentSession(env, email);
      const feed = await app.request('/v1/linked-contact/announcements', { headers: auth }, env);
      expect(feed.status).toBe(200);
      const body = (await feed.json()) as { data: Array<{ title: string }> };
      expect(body.data.some((a) => a.title === 'Both guardians')).toBe(true);
    }
  });

  it('F10-AC6: Invalid audience reference (unknown class id) returns 422.', async () => {
    const fx = await seedClass(env, 'ADM-F10-AC6');
    const res = await createAdminAnnouncement(fx.admin, env, {
      title: 'Bad class',
      body: 'Should fail.',
      audience: 'class',
      class_id: 'class_does_not_exist',
    });
    expect(res.status).toBe(422);
  });

  it('F10-AC7: v1 edit after send creates a correction/follow-up announcement linked to original (no silent rewrite).', async () => {
    const fx = await seedClass(env, 'ADM-F10-AC7');
    const original = await createAdminAnnouncement(fx.admin, env, {
      title: 'Original time',
      body: 'Starts at 9am.',
      audience: 'school',
    });
    expect(original.status).toBe(201);
    const origBody = (await original.json()) as CreateResult;
    const origId = origBody.announcement.id;

    const correction = await createAdminAnnouncement(fx.admin, env, {
      title: 'Corrected time',
      body: 'Starts at 10am.',
      audience: 'school',
      in_reply_to: origId,
    });
    expect(correction.status).toBe(201);
    const corrBody = (await correction.json()) as CreateResult;
    expect(corrBody.announcement.id).not.toBe(origId);
    expect(corrBody.announcement.in_reply_to).toBe(origId);
    expect(corrBody.announcement.title).toBe('Corrected time');

    const list = await app.request('/v1/admin/announcements', { headers: fx.admin }, env);
    expect(list.status).toBe(200);
    const page = (await list.json()) as {
      data: Array<{ id: string; title: string; body: string; in_reply_to?: string | null }>;
    };
    const listedOrig = page.data.find((a) => a.id === origId);
    expect(listedOrig?.title).toBe('Original time');
    expect(listedOrig?.body).toBe('Starts at 9am.');
    expect(page.data.some((a) => a.id === corrBody.announcement.id && a.in_reply_to === origId)).toBe(
      true,
    );
  });

  it('F10-teacher: Admin can announce to all teachers and a teacher inbox receives it.', async () => {
    const fx = await seedClass(env, 'ADM-F10-TEACH-ALL');
    const teacher = await createTeacher(fx.admin, env, 'teacher.all@classsync.school');
    const teacherAuth = await teacherSession(env, teacher.email);

    const created = await createAdminAnnouncement(fx.admin, env, {
      title: 'Staff meeting',
      body: 'Friday 3pm in the hall.',
      audience: 'all_teachers',
    });
    expect(created.status).toBe(201);
    const body = (await created.json()) as CreateResult;
    expect(body.delivered_count).toBeGreaterThanOrEqual(1);

    const inbox = await app.request('/v1/teacher/announcements/inbox', { headers: teacherAuth }, env);
    expect(inbox.status).toBe(200);
    const page = (await inbox.json()) as { data: Array<{ id: string; title: string }> };
    expect(page.data.some((row) => row.id === body.announcement.id)).toBe(true);
  }, 60_000);

  it('F10-teacher: Admin can announce to one teacher; other teachers do not see it.', async () => {
    const fx = await seedClass(env, 'ADM-F10-TEACH-ONE');
    const teacherA = await createTeacher(fx.admin, env, 'teacher.a@classsync.school');
    const teacherB = await createTeacher(fx.admin, env, 'teacher.b@classsync.school');
    const authA = await teacherSession(env, teacherA.email);
    const authB = await teacherSession(env, teacherB.email);

    const created = await createAdminAnnouncement(fx.admin, env, {
      title: 'Private note',
      body: 'Please see the office.',
      audience: 'teacher',
      teacher_id: teacherA.id,
    });
    expect(created.status).toBe(201);
    const body = (await created.json()) as CreateResult;
    expect(body.delivered_count).toBe(1);

    const inboxA = await app.request('/v1/teacher/announcements/inbox', { headers: authA }, env);
    const inboxB = await app.request('/v1/teacher/announcements/inbox', { headers: authB }, env);
    const pageA = (await inboxA.json()) as { data: Array<{ id: string }> };
    const pageB = (await inboxB.json()) as { data: Array<{ id: string }> };
    expect(pageA.data.some((row) => row.id === body.announcement.id)).toBe(true);
    expect(pageB.data.some((row) => row.id === body.announcement.id)).toBe(false);
  }, 90_000);

  it('F10-teacher: invalid teacher audience reference returns 422.', async () => {
    const fx = await seedClass(env, 'ADM-F10-TEACH-422');
    const res = await createAdminAnnouncement(fx.admin, env, {
      title: 'Bad teacher',
      body: 'Should fail.',
      audience: 'teacher',
      teacher_id: 'teacher_does_not_exist',
    });
    expect(res.status).toBe(422);
  });
});
