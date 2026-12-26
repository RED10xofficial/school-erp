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
  const cookie = res.headers.get(COOKIE_HEADER) ?? '';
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

type MarksFixture = {
  admin: Record<string, string>;
  studentId: string;
  subjectId: string;
  assignmentId: string;
  linkId: string;
  parentEmail: string;
  teacherAuth: Record<string, string>;
  parentAuth: Record<string, string>;
};

async function seedMarksFixture(env: ReturnType<typeof createEnv>, tag: string): Promise<MarksFixture> {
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
        display_name: 'Subject Teacher',
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(teacherRes.status).toBe(201);
  const teacher = (await teacherRes.json()) as { id: string; email: string };

  const klassRes = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Class ${tag}`, grade: '6' }),
    },
    env,
  );
  expect(klassRes.status).toBe(201);
  const klass = (await klassRes.json()) as { id: string };

  const divRes = await app.request(
    `/v1/admin/roster/classes/${klass.id}/divisions`,
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: 'A' }),
    },
    env,
  );
  expect(divRes.status).toBe(201);
  const division = (await divRes.json()) as { id: string };

  const subRes = await app.request(
    '/v1/admin/roster/subjects',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Subject ${tag}` }),
    },
    env,
  );
  expect(subRes.status).toBe(201);
  const subject = (await subRes.json()) as { id: string };

  const studentRes = await app.request(
    '/v1/admin/roster/students',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        name: `Student ${tag}`,
        admission_no: `ADM-${tag}`,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: parent.id },
      }),
    },
    env,
  );
  expect(studentRes.status).toBe(201);
  const student = (await studentRes.json()) as {
    id: string;
    primary_guardian: { link_id: string };
  };

  const assignRes = await app.request(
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
  expect(assignRes.status).toBe(201);
  const assignment = (await assignRes.json()) as { id: string };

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

  return {
    admin,
    studentId: student.id,
    subjectId: subject.id,
    assignmentId: assignment.id,
    linkId: student.primary_guardian.link_id,
    parentEmail: parent.email,
    teacherAuth,
    parentAuth,
  };
}

async function upsertDraft(
  auth: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  assignmentId: string,
  studentId: string,
  score: number,
) {
  return app.request(
    `/v1/teacher/marks/assignments/${assignmentId}/entries/${studentId}`,
    {
      method: 'PUT',
      headers: jsonHeaders(auth),
      body: JSON.stringify({ score, feedback: 'Good progress' }),
    },
    env,
  );
}

describe('F9 Marks & reports publish', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F9-auth: unauthenticated marks assignments → 401', async () => {
    const res = await app.request('/v1/teacher/marks/assignments', { method: 'GET' }, env);
    expect(res.status).toBe(401);
  });

  it('F9-AC1: TeachingAssignment teacher can save draft mark', async () => {
    const fx = await seedMarksFixture(env, 'F9-AC1');
    const res = await upsertDraft(fx.teacherAuth, env, fx.assignmentId, fx.studentId, 88);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; score: number };
    expect(body.status).toBe('draft');
    expect(body.score).toBe(88);
  });

  it('F9-AC2: LinkedContact cannot read draft marks', async () => {
    const fx = await seedMarksFixture(env, 'F9-AC2');
    const draft = await upsertDraft(fx.teacherAuth, env, fx.assignmentId, fx.studentId, 70);
    expect(draft.status).toBe(200);

    const list = await app.request('/v1/linked-contact/marks', { headers: fx.parentAuth }, env);
    expect(list.status).toBe(200);
    const page = (await list.json()) as {
      subjects: Array<{ subject_id: string; status: string; score?: number }>;
    };
    const row = page.subjects.find((s) => s.subject_id === fx.subjectId);
    expect(row?.status).not.toBe('published');
    expect(row?.score).toBeUndefined();

    const detail = await app.request(
      `/v1/linked-contact/marks/${fx.subjectId}`,
      { headers: fx.parentAuth },
      env,
    );
    expect(detail.status).toBe(403);
  });

  it('F9-AC3: after Publish, LinkedContact reads published mark', async () => {
    const fx = await seedMarksFixture(env, 'F9-AC3');
    await upsertDraft(fx.teacherAuth, env, fx.assignmentId, fx.studentId, 91);

    const pub = await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
      { method: 'POST', headers: jsonHeaders(fx.teacherAuth) },
      env,
    );
    expect(pub.status).toBe(200);

    const detail = await app.request(
      `/v1/linked-contact/marks/${fx.subjectId}`,
      { headers: fx.parentAuth },
      env,
    );
    expect(detail.status).toBe(200);
    const body = (await detail.json()) as { score: number; status: string };
    expect(body.status).toBe('published');
    expect(body.score).toBe(91);
  });

  it('F9-AC7: frozen LinkedContact → 403 on marks feed', async () => {
    const fx = await seedMarksFixture(env, 'F9-AC7');
    await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: fx.admin },
      env,
    );
    await upsertDraft(fx.teacherAuth, env, fx.assignmentId, fx.studentId, 80);
    await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
      { method: 'POST', headers: jsonHeaders(fx.teacherAuth) },
      env,
    );

    const feed = await app.request('/v1/linked-contact/marks', { headers: fx.parentAuth }, env);
    expect(feed.status).toBe(403);
  });

  it('F9-AC8: teacher without TeachingAssignment → 403 on draft write', async () => {
    const fx = await seedMarksFixture(env, 'F9-AC8');
    const otherRes = await app.request(
      '/v1/admin/roster/teachers',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          email: 'other.f9@classsync.school',
          display_name: 'Other',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(otherRes.status).toBe(201);
    const other = (await otherRes.json()) as { email: string };
    const otherAuth = await loginMobile(env, other.email);
    await app.request(
      '/v1/mode',
      {
        method: 'POST',
        headers: jsonHeaders(otherAuth),
        body: JSON.stringify({ mode: 'Teacher' }),
      },
      env,
    );

    const res = await upsertDraft(otherAuth, env, fx.assignmentId, fx.studentId, 50);
    expect(res.status).toBe(403);
  });

  type Entries = {
    subject_name: string;
    entries: Array<{
      student_id: string;
      student_display_name: string;
      score: number | null;
      feedback: string | null;
      status: string;
      updated_at: string | null;
    }>;
  };

  function getEntries(auth: Record<string, string>, assignmentId: string, query = '') {
    return app.request(
      `/v1/teacher/marks/assignments/${assignmentId}/entries${query}`,
      { headers: auth },
      env,
    );
  }

  function getOverview(auth: Record<string, string>) {
    return app.request('/v1/teacher/marks/class-overview', { headers: auth }, env);
  }

  async function adminPost(fx: MarksFixture, path: string, body: unknown) {
    const res = await app.request(
      path,
      { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify(body) },
      env,
    );
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; email: string };
  }

  async function addTeacher(fx: MarksFixture, tag: string) {
    const teacher = await adminPost(fx, '/v1/admin/roster/teachers', {
      email: `${tag}@classsync.school`,
      display_name: tag,
      password: PASSWORD,
    });
    const auth = await loginMobile(env, teacher.email);
    await app.request(
      '/v1/mode',
      { method: 'POST', headers: jsonHeaders(auth), body: JSON.stringify({ mode: 'Teacher' }) },
      env,
    );
    return { id: teacher.id, auth };
  }

  async function placeOf(fx: MarksFixture) {
    const res = await getEntries(fx.teacherAuth, fx.assignmentId);
    const { class_id, division_id } = (await res.json()) as { class_id: string; division_id: string };
    return { class_id, division_id };
  }

  it('roster: the assignment teacher sees every child, saved or not', async () => {
    const fx = await seedMarksFixture(env, 'roster-ok');
    const before = (await (await getEntries(fx.teacherAuth, fx.assignmentId)).json()) as Entries;
    expect(before.subject_name).toBe('Subject roster-ok');
    expect(before.entries).toEqual([
      expect.objectContaining({
        student_id: fx.studentId,
        student_display_name: 'Student roster-ok',
        score: null,
        status: 'draft',
        updated_at: null,
      }),
    ]);

    await upsertDraft(fx.teacherAuth, env, fx.assignmentId, fx.studentId, 64);
    const res = await getEntries(fx.teacherAuth, fx.assignmentId);
    expect(res.status).toBe(200);
    const after = (await res.json()) as Entries;
    expect(after.entries[0]).toMatchObject({ score: 64, feedback: 'Good progress', status: 'draft' });
    expect(after.entries[0]!.updated_at).toEqual(expect.any(String));
  });

  it('roster: marks of an exam, ad-hoc marks and marks without a choice stay apart', async () => {
    const fx = await seedMarksFixture(env, 'roster-scope');
    const exam = await adminPost(fx, '/v1/admin/defined-exams', { name: 'Term 1' });
    for (const [defined_exam_id, score] of [
      [exam.id, 71],
      [null, 42],
    ] as const) {
      const put = await app.request(
        `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
        {
          method: 'PUT',
          headers: jsonHeaders(fx.teacherAuth),
          body: JSON.stringify({ score, defined_exam_id }),
        },
        env,
      );
      expect(put.status).toBe(200);
    }
    const score = async (query: string) =>
      ((await (await getEntries(fx.teacherAuth, fx.assignmentId, query)).json()) as Entries).entries[0]!.score;
    expect(await score(`?defined_exam_id=${exam.id}`)).toBe(71);
    expect(await score('?defined_exam_id=adhoc')).toBe(42);
    expect(await score('')).toBeNull();
    expect((await getEntries(fx.teacherAuth, fx.assignmentId, '?defined_exam_id=nope')).status).toBe(404);
  });

  it('roster: refused to anyone but the teacher of the assignment', async () => {
    const fx = await seedMarksFixture(env, 'roster-no');
    const { class_id, division_id } = await placeOf(fx);
    // Not even the class teacher of the same class.
    const other = await addTeacher(fx, 'roster-other');
    await adminPost(fx, '/v1/admin/roster/class-teachers', { teacher_id: other.id, class_id, division_id });

    expect((await getEntries({}, fx.assignmentId)).status).toBe(401);
    expect((await getEntries(fx.parentAuth, fx.assignmentId)).status).toBe(403);
    expect((await getEntries(other.auth, fx.assignmentId)).status).toBe(403);
    expect((await getEntries(fx.teacherAuth, 'ta_missing')).status).toBe(404);
  });

  it('F9-AC4: class teacher reads all subjects of the own class only', async () => {
    const fx = await seedMarksFixture(env, 'overview-ok');
    const elsewhere = await seedMarksFixture(env, 'overview-elsewhere');
    await upsertDraft(elsewhere.teacherAuth, env, elsewhere.assignmentId, elsewhere.studentId, 11);
    const { class_id, division_id } = await placeOf(fx);
    const lead = await addTeacher(fx, 'overview-lead');
    await adminPost(fx, '/v1/admin/roster/class-teachers', { teacher_id: lead.id, class_id, division_id });

    const child = { student_id: fx.studentId, display_name: 'Student overview-ok' };
    const empty = await getOverview(lead.auth);
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({
      class_id,
      division_id,
      subjects: [{ subject_id: fx.subjectId, subject_name: 'Subject overview-ok' }],
      students: [{ ...child, cells: [] }],
    });

    // Marks saved by the phone always carry an exam choice; they count too.
    const put = await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
      {
        method: 'PUT',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ score: 77, defined_exam_id: null }),
      },
      env,
    );
    expect(put.status).toBe(200);
    const page = (await (await getOverview(lead.auth)).json()) as { students: unknown[] };
    expect(page.students).toEqual([
      { ...child, cells: [{ subject_id: fx.subjectId, status: 'draft', score: 77 }] },
    ]);
  });

  it('F9-AC4: class overview refused without a class of one’s own', async () => {
    const fx = await seedMarksFixture(env, 'overview-no');
    expect((await getOverview({})).status).toBe(401);
    expect((await getOverview(fx.parentAuth)).status).toBe(403);
    expect((await getOverview(fx.teacherAuth)).status).toBe(403);
  });
});
