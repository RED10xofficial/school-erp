import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';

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
  return { Authorization: `Bearer ${body.access_token!}` };
}

function jsonHeaders(auth: Record<string, string>) {
  return { ...auth, 'Content-Type': 'application/json' };
}

async function seedMarksFixture(env: ReturnType<typeof createEnv>, tag: string) {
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

  const klassRes = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Class ${tag}`, grade: '6' }),
    },
    env,
  );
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
  const student = (await studentRes.json()) as { id: string };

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
    teacherAuth,
    parentAuth,
  };
}

describe('F20 Exam catalog & marks compare', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F20-AC1: Admin creates and lists ordered defined exams', async () => {
    const fx = await seedMarksFixture(env, 'F20-AC1');
    const create = await app.request(
      '/v1/admin/defined-exams',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Unit Test 1', sort_order: 0 }),
      },
      env,
    );
    expect(create.status).toBe(201);
    const exam = (await create.json()) as { id: string; name: string };
    expect(exam.name).toBe('Unit Test 1');

    const list = await app.request('/v1/admin/defined-exams', { headers: fx.admin }, env);
    expect(list.status).toBe(200);
    const page = (await list.json()) as { data: Array<{ id: string; name: string }> };
    expect(page.data.some((e) => e.id === exam.id)).toBe(true);
    const audits = await listAuditEvents(env.KV);
    expect(audits.some((row) => row.action === 'defined_exam.create' && row.meta?.exam_id === exam.id)).toBe(
      true,
    );
  });

  it('F20-AC2: Teacher publishes marks for a defined exam', async () => {
    const fx = await seedMarksFixture(env, 'F20-AC2');
    const examRes = await app.request(
      '/v1/admin/defined-exams',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Midterm' }),
      },
      env,
    );
    const exam = (await examRes.json()) as { id: string };

    await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
      {
        method: 'PUT',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ score: 82, defined_exam_id: exam.id }),
      },
      env,
    );

    const pub = await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ defined_exam_id: exam.id }),
      },
      env,
    );
    expect(pub.status).toBe(200);
  });

  it('F20-AC3: LinkedContact views marks per defined exam', async () => {
    const fx = await seedMarksFixture(env, 'F20-AC3');
    const examRes = await app.request(
      '/v1/admin/defined-exams',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Final' }),
      },
      env,
    );
    const exam = (await examRes.json()) as { id: string };

    await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
      {
        method: 'PUT',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ score: 77, defined_exam_id: exam.id }),
      },
      env,
    );
    await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ defined_exam_id: exam.id }),
      },
      env,
    );

    const res = await app.request(
      `/v1/linked-contact/marks/exams?detail_exam_id=${exam.id}`,
      { headers: fx.parentAuth },
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      detail?: { subjects: Array<{ subject_id: string; status: string; score?: number }> };
    };
    const row = body.detail?.subjects.find((s) => s.subject_id === fx.subjectId);
    expect(row?.status).toBe('published');
    expect(row?.score).toBe(77);
  });

  it('F20-AC4: LinkedContact compares up to 3 exams side-by-side', async () => {
    const fx = await seedMarksFixture(env, 'F20-AC4');
    const e1 = (await (
      await app.request(
        '/v1/admin/defined-exams',
        {
          method: 'POST',
          headers: jsonHeaders(fx.admin),
          body: JSON.stringify({ name: 'Exam A', sort_order: 0 }),
        },
        env,
      )
    ).json()) as { id: string };
    const e2 = (await (
      await app.request(
        '/v1/admin/defined-exams',
        {
          method: 'POST',
          headers: jsonHeaders(fx.admin),
          body: JSON.stringify({ name: 'Exam B', sort_order: 1 }),
        },
        env,
      )
    ).json()) as { id: string };

    for (const [exam, score] of [
      [e1.id, 60],
      [e2.id, 72],
    ] as const) {
      await app.request(
        `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
        {
          method: 'PUT',
          headers: jsonHeaders(fx.teacherAuth),
          body: JSON.stringify({ score, defined_exam_id: exam }),
        },
        env,
      );
      await app.request(
        `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
        {
          method: 'POST',
          headers: jsonHeaders(fx.teacherAuth),
          body: JSON.stringify({ defined_exam_id: exam }),
        },
        env,
      );
    }

    const res = await app.request(
      `/v1/linked-contact/marks/exams?exam_ids=${e1.id},${e2.id}`,
      { headers: fx.parentAuth },
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      compare?: { rows: Array<{ subject_id: string; cells: Array<{ score?: number }> }> };
    };
    const row = body.compare?.rows.find((r) => r.subject_id === fx.subjectId);
    expect(row?.cells[0]?.score).toBe(60);
    expect(row?.cells[1]?.score).toBe(72);
  });

  it('F20-AC5: Ad-hoc publish auto-posts Marks-typed announce', async () => {
    const fx = await seedMarksFixture(env, 'F20-AC5');
    await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
      {
        method: 'PUT',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ score: 55, defined_exam_id: null }),
      },
      env,
    );
    const pub = await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ defined_exam_id: null }),
      },
      env,
    );
    expect(pub.status).toBe(200);
    const pubBody = (await pub.json()) as { announce_id?: string };
    expect(pubBody.announce_id).toBeTruthy();

    const inbox = await app.request('/v1/linked-contact/announcements', { headers: fx.parentAuth }, env);
    expect(inbox.status).toBe(200);
    const feed = (await inbox.json()) as {
      data: Array<{ id: string; announcement_type?: string }>;
    };
    expect(feed.data.some((a) => a.announcement_type === 'marks' || a.id === pubBody.announce_id)).toBe(
      true,
    );
  });

  it('F20-AC1: unused defined exam deletes; published exam returns 409', async () => {
    const fx = await seedMarksFixture(env, 'F20-DEL');
    const unused = await app.request(
      '/v1/admin/defined-exams',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Unused' }),
      },
      env,
    );
    const unusedExam = (await unused.json()) as { id: string };
    const removed = await app.request(`/v1/admin/defined-exams/${unusedExam.id}`, {
      method: 'DELETE',
      headers: fx.admin,
    }, env);
    expect(removed.status).toBe(204);

    const used = await app.request(
      '/v1/admin/defined-exams',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Used' }),
      },
      env,
    );
    const usedExam = (await used.json()) as { id: string };
    await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/entries/${fx.studentId}`,
      {
        method: 'PUT',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ score: 70, defined_exam_id: usedExam.id }),
      },
      env,
    );
    const pub = await app.request(
      `/v1/teacher/marks/assignments/${fx.assignmentId}/publish`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ defined_exam_id: usedExam.id }),
      },
      env,
    );
    expect(pub.status).toBe(200);
    const blocked = await app.request(`/v1/admin/defined-exams/${usedExam.id}`, {
      method: 'DELETE',
      headers: fx.admin,
    }, env);
    expect(blocked.status).toBe(409);
    const blockedBody = (await blocked.json()) as { error: { code: string } };
    expect(blockedBody.error.code).toBe('EXAM_IN_USE');
  });

  it('F20-AC1: duplicate names and invalid order are refused', async () => {
    const fx = await seedMarksFixture(env, 'F20-VAL');
    const post = (body: unknown) =>
      app.request(
        '/v1/admin/defined-exams',
        { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify(body) },
        env,
      );
    const first = await post({ name: 'Onam Exam' });
    expect(first.status).toBe(201);
    const firstExam = (await first.json()) as { id: string };

    const dup = await post({ name: '  onam exam ' });
    expect(dup.status).toBe(409);
    expect(((await dup.json()) as { error: { code: string } }).error.code).toBe('DUPLICATE_NAME');

    expect((await post({ name: 'Bad order', sort_order: -1 })).status).toBe(422);
    expect((await post({ name: 'Bad order', sort_order: 1.5 })).status).toBe(422);
    expect((await post({ name: 'Bad order', sort_order: '3' })).status).toBe(422);
    expect((await post({ name: '' })).status).toBe(422);

    const second = await post({ name: 'Christmas Exam' });
    const secondExam = (await second.json()) as { id: string };
    const patch = (id: string, body: unknown) =>
      app.request(
        `/v1/admin/defined-exams/${id}`,
        { method: 'PATCH', headers: jsonHeaders(fx.admin), body: JSON.stringify(body) },
        env,
      );
    expect((await patch(secondExam.id, { name: 'ONAM EXAM' })).status).toBe(409);
    expect((await patch(secondExam.id, { sort_order: -5 })).status).toBe(422);
    // Renaming an exam to its own name (different case) is allowed.
    expect((await patch(firstExam.id, { name: 'ONAM EXAM' })).status).toBe(200);
  });

  it('F20-AC1: reorder via sort_order changes list order', async () => {
    const fx = await seedMarksFixture(env, 'F20-ORD');
    const ids: string[] = [];
    for (const name of ['Term 1', 'Term 2', 'Term 3']) {
      const res = await app.request(
        '/v1/admin/defined-exams',
        { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ name }) },
        env,
      );
      ids.push(((await res.json()) as { id: string }).id);
    }
    // Move Term 3 to the top: renumber 0..2.
    const order = [ids[2]!, ids[0]!, ids[1]!];
    for (const [i, id] of order.entries()) {
      const res = await app.request(
        `/v1/admin/defined-exams/${id}`,
        { method: 'PATCH', headers: jsonHeaders(fx.admin), body: JSON.stringify({ sort_order: i }) },
        env,
      );
      expect(res.status).toBe(200);
    }
    const list = await app.request('/v1/admin/defined-exams', { headers: fx.admin }, env);
    const page = (await list.json()) as { data: Array<{ id: string }> };
    expect(page.data.map((e) => e.id)).toEqual(order);

    const teacherList = await app.request('/v1/teacher/defined-exams', { headers: fx.teacherAuth }, env);
    expect(teacherList.status).toBe(200);
    const tPage = (await teacherList.json()) as { data: Array<{ id: string }> };
    expect(tPage.data.map((e) => e.id)).toEqual(order);
  });
});
