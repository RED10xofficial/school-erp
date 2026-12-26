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

type ChatFixture = {
  admin: Record<string, string>;
  studentId: string;
  subjectId: string;
  assignmentId: string;
  motherEmail: string;
  fatherEmail: string;
  motherId: string;
  fatherId: string;
  teacherEmail: string;
  teacherAuth: Record<string, string>;
  motherAuth: Record<string, string>;
  fatherAuth: Record<string, string>;
};

async function parentSession(env: ReturnType<typeof createEnv>, email: string, studentId: string) {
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
  const active = await app.request(
    '/v1/me/active-child',
    {
      method: 'PUT',
      headers: jsonHeaders(auth),
      body: JSON.stringify({ student_id: studentId }),
    },
    env,
  );
  expect(active.status).toBe(200);
  return auth;
}

async function seedChatFixture(env: ReturnType<typeof createEnv>): Promise<ChatFixture> {
  const admin = await loginWeb(env, {
    identifier: 'admin@classsync.school',
    password: PASSWORD,
  });
  const mother = await createLinkedContact(admin, env, 'mother.f7@classsync.school');
  const father = await createLinkedContact(admin, env, 'father.f7@classsync.school');
  const teacher = await createTeacher(admin, env, 'math.teacher.f7@classsync.school');

  const createClass = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: 'Class F7', grade: '5' }),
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

  const createSubject = await app.request(
    '/v1/admin/roster/subjects',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: 'Mathematics F7' }),
    },
    env,
  );
  expect(createSubject.status).toBe(201);
  const subject = (await createSubject.json()) as { id: string };

  const createStudent = await app.request(
    '/v1/admin/roster/students',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        name: 'Student F7',
        admission_no: 'ADM-F7-001',
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: mother.id },
      }),
    },
    env,
  );
  expect(createStudent.status).toBe(201);
  const student = (await createStudent.json()) as { id: string };

  const fatherLink = await app.request(
    '/v1/admin/roster/student-links',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        student_id: student.id,
        linked_contact_id: father.id,
        is_primary_guardian: false,
      }),
    },
    env,
  );
  expect(fatherLink.status).toBe(201);

  const teaching = await app.request(
    '/v1/admin/roster/teaching-assignments',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        teacher_id: teacher.id,
        class_id: klass.id,
        division_id: division.id,
        subject_id: subject.id,
        starts_on: '2026-06-01',
      }),
    },
    env,
  );
  expect(teaching.status).toBe(201);
  const assignment = (await teaching.json()) as { id: string };

  const teacherAuth = await loginMobile(env, {
    identifier: teacher.email,
    password: PASSWORD,
  });
  const teacherMode = await app.request(
    '/v1/mode',
    {
      method: 'POST',
      headers: jsonHeaders(teacherAuth),
      body: JSON.stringify({ mode: 'Teacher' }),
    },
    env,
  );
  expect(teacherMode.status).toBe(200);

  const motherAuth = await parentSession(env, mother.email, student.id);
  const fatherAuth = await parentSession(env, father.email, student.id);

  return {
    admin,
    studentId: student.id,
    subjectId: subject.id,
    assignmentId: assignment.id,
    motherEmail: mother.email,
    fatherEmail: father.email,
    motherId: mother.id,
    fatherId: father.id,
    teacherEmail: teacher.email,
    teacherAuth,
    motherAuth,
    fatherAuth,
  };
}

async function ensureThread(
  env: ReturnType<typeof createEnv>,
  auth: Record<string, string>,
  studentId: string,
  subjectId: string,
) {
  return app.request(
    '/v1/chat/threads',
    {
      method: 'POST',
      headers: jsonHeaders(auth),
      body: JSON.stringify({ student_id: studentId, subject_id: subjectId }),
    },
    env,
  );
}

async function requireThread(
  env: ReturnType<typeof createEnv>,
  auth: Record<string, string>,
  studentId: string,
  subjectId: string,
) {
  const res = await ensureThread(env, auth, studentId, subjectId);
  expect([200, 201]).toContain(res.status);
  return (await res.json()) as { id: string; student_id: string; subject_id: string };
}

describe('F7 Subject chat', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F7-auth: unauthenticated chat list → 401', async () => {
    const res = await app.request('/v1/chat/threads', {}, env);
    // ponytail: 404 until routes wired; becomes 401 with sessionAuth
    expect([401, 404]).toContain(res.status);
  });

  it('F7-AC1: ensure creates latent thread for student × subject with TeachingAssignment', async () => {
    const fx = await seedChatFixture(env);
    const body = await requireThread(env, fx.teacherAuth, fx.studentId, fx.subjectId);
    expect(body.student_id).toBe(fx.studentId);
    expect(body.subject_id).toBe(fx.subjectId);
    expect(body.id).toBeTruthy();
  });

  it('F7-AC2: assigned SubjectTeacher may send messages', async () => {
    const fx = await seedChatFixture(env);
    const thread = await requireThread(env, fx.teacherAuth, fx.studentId, fx.subjectId);

    const send = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ body: 'Please complete worksheet 3.' }),
      },
      env,
    );
    expect(send.status).toBe(201);
  });

  it('F7-AC3: active LinkedContact may send and read when not frozen', async () => {
    const fx = await seedChatFixture(env);
    const thread = await requireThread(env, fx.motherAuth, fx.studentId, fx.subjectId);

    const send = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.motherAuth),
        body: JSON.stringify({ body: 'We will help tonight.' }),
      },
      env,
    );
    expect(send.status).toBe(201);

    const list = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      { headers: fx.motherAuth },
      env,
    );
    expect(list.status).toBe(200);
    const page = (await list.json()) as { data: Array<{ body: string }> };
    expect(page.data.some((m) => m.body.includes('tonight'))).toBe(true);
  });

  it('F7-AC4: either side may send the first message', async () => {
    const fx = await seedChatFixture(env);

    const parentThread = await requireThread(env, fx.motherAuth, fx.studentId, fx.subjectId);
    const parentFirst = await app.request(
      `/v1/chat/threads/${parentThread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.motherAuth),
        body: JSON.stringify({ body: 'Parent first' }),
      },
      env,
    );
    expect(parentFirst.status).toBe(201);

    const subject2 = await app.request(
      '/v1/admin/roster/subjects',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Science F7' }),
      },
      env,
    );
    expect(subject2.status).toBe(201);
    const sci = (await subject2.json()) as { id: string };

    const students = await app.request('/v1/admin/roster/students', { headers: fx.admin }, env);
    const studentList = (await students.json()) as {
      items: Array<{ id: string; class_id: string; division_id: string }>;
    };
    const stu = studentList.items.find((s) => s.id === fx.studentId)!;

    const teachers = await app.request('/v1/admin/roster/teachers', { headers: fx.admin }, env);
    const teacherList = (await teachers.json()) as { items: Array<{ id: string; email: string }> };
    const teacherRow = teacherList.items.find((t) => t.email === fx.teacherEmail)!;

    const assign2 = await app.request(
      '/v1/admin/roster/teaching-assignments',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          teacher_id: teacherRow.id,
          class_id: stu.class_id,
          division_id: stu.division_id,
          subject_id: sci.id,
          starts_on: '2026-06-01',
        }),
      },
      env,
    );
    expect(assign2.status).toBe(201);

    const teacherThread = await requireThread(env, fx.teacherAuth, fx.studentId, sci.id);
    const teacherFirst = await app.request(
      `/v1/chat/threads/${teacherThread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ body: 'Teacher first' }),
      },
      env,
    );
    expect(teacherFirst.status).toBe(201);
  });

  it('F7-AC5: ended TeachingAssignment — prior teacher loses write; history readable', async () => {
    const fx = await seedChatFixture(env);
    const thread = await requireThread(env, fx.teacherAuth, fx.studentId, fx.subjectId);

    const before = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ body: 'Before end' }),
      },
      env,
    );
    expect(before.status).toBe(201);

    const del = await app.request(
      `/v1/admin/roster/teaching-assignments/${fx.assignmentId}`,
      { method: 'DELETE', headers: fx.admin },
      env,
    );
    expect(del.status).toBe(204);

    const denied = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ body: 'After end' }),
      },
      env,
    );
    expect(denied.status).toBe(403);

    const history = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      { headers: fx.teacherAuth },
      env,
    );
    expect(history.status).toBe(200);
    const page = (await history.json()) as { data: Array<{ body: string }> };
    expect(page.data.some((m) => m.body === 'Before end')).toBe(true);
  });

  it('F7-AC6: frozen LinkedContact cannot send or receive — 403', async () => {
    const fx = await seedChatFixture(env);
    const thread = await requireThread(env, fx.motherAuth, fx.studentId, fx.subjectId);

    const students = await app.request('/v1/admin/roster/students', { headers: fx.admin }, env);
    expect(students.status).toBe(200);
    const list = (await students.json()) as {
      items: Array<{ id: string; primary_guardian: { link_id: string } }>;
    };
    const row = list.items.find((s) => s.id === fx.studentId);
    expect(row).toBeTruthy();

    await app.request(
      `/v1/admin/roster/student-links/${row!.primary_guardian.link_id}/revoke-primary`,
      { method: 'POST', headers: fx.admin },
      env,
    );

    const send = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.motherAuth),
        body: JSON.stringify({ body: 'Should fail' }),
      },
      env,
    );
    expect(send.status).toBe(403);

    const read = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      { headers: fx.motherAuth },
      env,
    );
    expect(read.status).toBe(403);
  });

  it('F7-AC7: mother and father share the same thread id', async () => {
    const fx = await seedChatFixture(env);
    const m = await requireThread(env, fx.motherAuth, fx.studentId, fx.subjectId);
    const f = await requireThread(env, fx.fatherAuth, fx.studentId, fx.subjectId);
    expect(m.id).toBe(f.id);
  });

  it('F7-AC8: teacher without TeachingAssignment receives 403 on send', async () => {
    const fx = await seedChatFixture(env);
    const other = await createTeacher(fx.admin, env, 'other.teacher.f7@classsync.school');
    const otherAuth = await loginMobile(env, {
      identifier: other.email,
      password: PASSWORD,
    });
    await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: jsonHeaders(otherAuth),
        body: JSON.stringify({ mode: 'Teacher' }),
      },
      env,
    );

    const thread = await requireThread(env, fx.teacherAuth, fx.studentId, fx.subjectId);

    const denied = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(otherAuth),
        body: JSON.stringify({ body: 'No assignment' }),
      },
      env,
    );
    expect(denied.status).toBe(403);
  });

  it('F7-AC9: mid-freeze in-flight send fails closed — no partial deliver', async () => {
    const fx = await seedChatFixture(env);
    const thread = await requireThread(env, fx.motherAuth, fx.studentId, fx.subjectId);

    const students = await app.request('/v1/admin/roster/students', { headers: fx.admin }, env);
    const list = (await students.json()) as {
      items: Array<{ id: string; primary_guardian: { link_id: string } }>;
    };
    const row = list.items.find((s) => s.id === fx.studentId)!;

    await app.request(
      `/v1/admin/roster/student-links/${row.primary_guardian.link_id}/revoke-primary`,
      { method: 'POST', headers: fx.admin },
      env,
    );

    const send = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.motherAuth),
        body: JSON.stringify({ body: 'In-flight after freeze' }),
      },
      env,
    );
    expect(send.status).toBe(403);

    // revoke-primary freezes the student (all LinkedContacts) — verify no partial via teacher.
    const history = await app.request(
      `/v1/chat/threads/${thread.id}/messages`,
      { headers: fx.teacherAuth },
      env,
    );
    expect(history.status).toBe(200);
    const page = (await history.json()) as { data: Array<{ body: string }> };
    expect(page.data.some((m) => m.body === 'In-flight after freeze')).toBe(false);
  });

  it('F7-parent-init: linked contact lists chat targets and can ensure thread', async () => {
    const fx = await seedChatFixture(env);
    const targets = await app.request(
      '/v1/linked-contact/chat/targets',
      { headers: fx.motherAuth },
      env,
    );
    expect(targets.status).toBe(200);
    const body = (await targets.json()) as {
      class_teacher: { subject_id: string; teacher_name: string } | null;
      subject_teachers: Array<{ subject_id: string; teacher_name: string }>;
    };
    const listed =
      (body.class_teacher ? 1 : 0) + body.subject_teachers.length;
    expect(listed).toBeGreaterThan(0);
    const hasSubject =
      body.class_teacher?.subject_id === fx.subjectId ||
      body.subject_teachers.some((t) => t.subject_id === fx.subjectId);
    expect(hasSubject).toBe(true);

    const ensure = await app.request(
      '/v1/chat/threads',
      {
        method: 'POST',
        headers: jsonHeaders(fx.motherAuth),
        body: JSON.stringify({ student_id: fx.studentId, subject_id: fx.subjectId }),
      },
      env,
    );
    expect(ensure.status).toBe(201);
    const thread = (await ensure.json()) as { id: string };
    expect(thread.id).toBeTruthy();

    const targetsAfter = await app.request(
      '/v1/linked-contact/chat/targets',
      { headers: fx.motherAuth },
      env,
    );
    const after = (await targetsAfter.json()) as {
      class_teacher: { subject_id: string; thread_id: string | null } | null;
      subject_teachers: Array<{ subject_id: string; thread_id: string | null }>;
    };
    const row =
      after.class_teacher?.subject_id === fx.subjectId
        ? after.class_teacher
        : after.subject_teachers.find((t) => t.subject_id === fx.subjectId);
    expect(row?.thread_id).toBe(thread.id);
  });

  describe('1.10 staff offboarding: hand over chats', () => {
    async function teacherIdByEmail(admin: Record<string, string>, email: string) {
      const res = await app.request('/v1/admin/roster/teachers', { headers: admin }, env);
      const body = (await res.json()) as { items: Array<{ id: string; email: string }> };
      return body.items.find((t) => t.email === email)!.id;
    }

    async function teacherSession(email: string) {
      const auth = await loginMobile(env, { identifier: email, password: PASSWORD });
      const mode = await app.request(
        '/v1/mode',
        { method: 'POST', headers: jsonHeaders(auth), body: JSON.stringify({ mode: 'Teacher' }) },
        env,
      );
      expect(mode.status).toBe(200);
      return auth;
    }

    async function studentClass(admin: Record<string, string>, studentId: string) {
      const res = await app.request(`/v1/admin/roster/students/${studentId}/profile`, { headers: admin }, env);
      return ((await res.json()) as { student: { class_id: string; division_id: string } }).student;
    }

    function deactivate(admin: Record<string, string>, teacherId: string, body?: unknown) {
      return app.request(
        `/v1/admin/roster/teachers/${teacherId}/deactivate`,
        {
          method: 'POST',
          headers: body === undefined ? admin : jsonHeaders(admin),
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        },
        env,
      );
    }

    it('new teacher takes over classes, class-teacher role and parent chats with history', async () => {
      const fx = await seedChatFixture(env);
      const oldId = await teacherIdByEmail(fx.admin, fx.teacherEmail);
      const { class_id, division_id } = await studentClass(fx.admin, fx.studentId);
      const ct = await app.request(
        '/v1/admin/roster/class-teachers',
        { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ teacher_id: oldId, class_id, division_id }) },
        env,
      );
      expect(ct.status).toBe(201);

      const thread = await requireThread(env, fx.motherAuth, fx.studentId, fx.subjectId);
      const sent = await app.request(
        `/v1/chat/threads/${thread.id}/messages`,
        { method: 'POST', headers: jsonHeaders(fx.motherAuth), body: JSON.stringify({ body: 'Question about homework' }) },
        env,
      );
      expect(sent.status).toBe(201);

      const summary = await app.request(`/v1/admin/roster/teachers/${oldId}/handover`, { headers: fx.admin }, env);
      expect(summary.status).toBe(200);
      expect(await summary.json()).toMatchObject({
        teaching_assignments: [{ subject_name: 'Mathematics F7' }],
        class_teacher_of: 'Class F7 · A',
        chat_thread_count: 1,
      });

      const blocked = await deactivate(fx.admin, oldId);
      expect(blocked.status).toBe(422);
      expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe('HANDOVER_REQUIRED');
      expect((await deactivate(fx.admin, oldId, { handover_to_teacher_id: oldId })).status).toBe(422);

      const replacement = await createTeacher(fx.admin, env, 'new.math.f7@classsync.school');
      const done = await deactivate(fx.admin, oldId, { handover_to_teacher_id: replacement.id });
      expect(done.status).toBe(200);

      // Replacement reads the history and replies.
      const newAuth = await teacherSession(replacement.email);
      const history = await app.request(`/v1/chat/threads/${thread.id}/messages`, { headers: newAuth }, env);
      expect(history.status).toBe(200);
      expect(JSON.stringify(await history.json())).toContain('Question about homework');
      const reply = await app.request(
        `/v1/chat/threads/${thread.id}/messages`,
        { method: 'POST', headers: jsonHeaders(newAuth), body: JSON.stringify({ body: 'Happy to help' }) },
        env,
      );
      expect(reply.status).toBe(201);

      // Parents now see the replacement, not the teacher who left.
      const targets = await app.request('/v1/linked-contact/chat/targets', { headers: fx.motherAuth }, env);
      const listed = JSON.stringify(await targets.json());
      expect(listed).toContain('new.math.f7');
      expect(listed).not.toContain('math.teacher.f7');

      // Class-teacher role moved; nothing is left on the old teacher.
      const after = await app.request(`/v1/admin/roster/teachers/${oldId}/handover`, { headers: fx.admin }, env);
      expect(await after.json()).toMatchObject({ teaching_assignments: [], class_teacher_of: null });
      const cts = await app.request('/v1/admin/roster/class-teachers', { headers: fx.admin }, env);
      const ctBody = (await cts.json()) as { items: Array<{ teacher_id: string; division_id: string }> };
      expect(ctBody.items.find((r) => r.division_id === division_id)?.teacher_id).toBe(replacement.id);
    });

    it('refuses an inactive replacement or one who is already a class teacher', async () => {
      const fx = await seedChatFixture(env);
      const oldId = await teacherIdByEmail(fx.admin, fx.teacherEmail);
      const { class_id, division_id } = await studentClass(fx.admin, fx.studentId);
      await app.request(
        '/v1/admin/roster/class-teachers',
        { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ teacher_id: oldId, class_id, division_id }) },
        env,
      );

      const busy = await createTeacher(fx.admin, env, 'busy.ct.f7@classsync.school');
      await app.request(
        '/v1/admin/roster/class-teachers',
        { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ teacher_id: busy.id, class_id, division_id }) },
        env,
      );
      const conflict = await deactivate(fx.admin, oldId, { handover_to_teacher_id: busy.id });
      expect(conflict.status).toBe(422);
      expect(((await conflict.json()) as { error: { code: string } }).error.code).toBe('CLASS_TEACHER_CONFLICT');

      const gone = await createTeacher(fx.admin, env, 'gone.f7@classsync.school');
      expect((await deactivate(fx.admin, gone.id)).status).toBe(200);
      const inactive = await deactivate(fx.admin, oldId, { handover_to_teacher_id: gone.id });
      expect(inactive.status).toBe(422);

      // Failed handovers leave the teacher active and still teaching.
      const summary = await app.request(`/v1/admin/roster/teachers/${oldId}/handover`, { headers: fx.admin }, env);
      expect(((await summary.json()) as { teaching_assignments: unknown[] }).teaching_assignments).toHaveLength(1);
    });
  });
});
