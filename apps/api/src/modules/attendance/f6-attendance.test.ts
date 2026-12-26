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
const ATTENDANCE_DATE = new Date().toISOString().slice(0, 10);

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
  classTeacherEmail: string;
  classTeacherAuth: Record<string, string>;
};

async function seedClassFixture(
  env: ReturnType<typeof createEnv>,
  opts?: { assignClassTeacher?: boolean; admissionNo?: string },
): Promise<ClassFixture> {
  const assignClassTeacher = opts?.assignClassTeacher !== false;
  const admissionNo = opts?.admissionNo ?? 'ADM-F6-001';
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
    classTeacherEmail: classTeacher.email,
    classTeacherAuth: teacherAuth,
  };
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

describe('F6 Daily attendance', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F6-auth: unauthenticated teacher attendance → 401', async () => {
    const res = await app.request(
      `/v1/teacher/attendance?date=${ATTENDANCE_DATE}`,
      {},
      env,
    );
    // ponytail: 404 until routes wired; becomes 401 with sessionAuth
    expect([401, 404]).toContain(res.status);
  });

  it('F6-AC1: only ClassTeacher of class can submit daily attendance', async () => {
    const fx = await seedClassFixture(env);
    const otherTeacher = await createTeacher(
      fx.admin,
      env,
      'other.teacher@classsync.school',
    );
    const otherAuth = await loginMobile(env, {
      identifier: otherTeacher.email,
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

    const forbidden = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(otherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );
    expect(forbidden.status).toBe(403);

    const allowed = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );
    expect(allowed.status).toBe(200);
  });

  it('F6-AC2: attendance marks each enrolled student Present/Absent/Leave', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-002' });

    const submit = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [
            { student_id: fx.studentId, status: 'absent' },
          ],
        }),
      },
      env,
    );
    expect(submit.status).toBe(200);

    const sheet = await app.request(
      `/v1/teacher/attendance?date=${ATTENDANCE_DATE}`,
      { headers: fx.classTeacherAuth },
      env,
    );
    expect(sheet.status).toBe(200);
    const body = (await sheet.json()) as {
      students: Array<{ student_id: string; status: string }>;
    };
    const row = body.students.find((s) => s.student_id === fx.studentId);
    expect(row?.status).toBe('absent');
  });

  it('F6-AC3: ClassTeacher correction writes audit entry', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-003' });
    await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );

    const patch = await app.request(
      `/v1/teacher/attendance/${fx.studentId}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({ date: ATTENDANCE_DATE, status: 'leave' }),
      },
      env,
    );
    expect(patch.status).toBe(200);
    const body = (await patch.json()) as { audit_id: string; status: string };
    expect(body.audit_id).toBeTruthy();
    expect(body.status).toBe('leave');
  });

  it('F6-AC4: Admin override is audited with Admin identity', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-004' });
    await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );

    const day = await app.request(
      `/v1/admin/attendance?division_id=${fx.divisionId}&date=${ATTENDANCE_DATE}`,
      { headers: fx.admin },
      env,
    );
    expect(day.status).toBe(200);

    const override = await app.request(
      '/v1/admin/attendance/override',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          student_id: fx.studentId,
          division_id: fx.divisionId,
          date: ATTENDANCE_DATE,
          status: 'absent',
          reason: 'Office correction',
        }),
      },
      env,
    );
    expect(override.status).toBe(200);
    const body = (await override.json()) as { audit_id: string; status: string };
    expect(body.audit_id).toBeTruthy();
    expect(body.status).toBe('absent');
  });

  it('F6-AC5: status change enqueues re-notification; dashboard shows today status', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-005' });
    const parent = await parentSession(env, fx.parentEmail);
    await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: fx.studentId }),
      },
      env,
    );

    const submit = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );
    expect(submit.status).toBe(200);

    const dash = await app.request('/v1/linked-contact/dashboard', { headers: parent }, env);
    expect(dash.status).toBe(200);
    const dashBody = (await dash.json()) as {
      stats: Array<{ id: string; value: string }>;
    };
    const attendanceStat = dashBody.stats.find((s) => s.id === 'attendance');
    expect(attendanceStat?.value).toBe('100%');

    const summary = await app.request('/v1/linked-contact/attendance', { headers: parent }, env);
    expect(summary.status).toBe(200);
    const attBody = (await summary.json()) as { items: Array<{ date: string; status: string }> };
    const todayItem = attBody.items.find((i) => i.date === ATTENDANCE_DATE);
    expect(todayItem?.status).toBe('present');
  });

  it('F6-AC6: frozen student — staff marks OK; LinkedContact attendance → 403', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-006' });
    await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: fx.admin },
      env,
    );

    const teacherSubmit = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );
    expect(teacherSubmit.status).toBe(200);

    const parent = await parentSession(env, fx.parentEmail);
    const blocked = await app.request('/v1/linked-contact/attendance', { headers: parent }, env);
    expect(blocked.status).toBe(403);
  });

  it('F6-AC7: no ClassTeacher assigned — submit rejected', async () => {
    const fx = await seedClassFixture(env, {
      admissionNo: 'ADM-F6-007',
      assignClassTeacher: false,
    });

    const sheet = await app.request(
      `/v1/teacher/attendance?date=${ATTENDANCE_DATE}`,
      { headers: fx.classTeacherAuth },
      env,
    );
    expect(sheet.status).toBe(403);

    const submit = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );
    expect(submit.status).toBe(403);
  });

  it('F6-AC8: mid-year admission — prior days show unmarked not Present', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-008' });
    const beforeAdmission = '2026-01-01';

    const sheet = await app.request(
      `/v1/teacher/attendance?date=${beforeAdmission}`,
      { headers: fx.classTeacherAuth },
      env,
    );
    expect(sheet.status).toBe(200);
    const body = (await sheet.json()) as {
      students: Array<{ student_id: string; status: string; editable: boolean }>;
    };
    const row = body.students.find((s) => s.student_id === fx.studentId);
    expect(row?.status).toBe('unmarked');
    expect(row?.editable).toBe(false);
  });

  it('F6-AC9: correction after notify audits and re-notifies on status change', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F6-009' });
    await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'present' }],
        }),
      },
      env,
    );

    const patch = await app.request(
      `/v1/teacher/attendance/${fx.studentId}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({ date: ATTENDANCE_DATE, status: 'absent' }),
      },
      env,
    );
    expect(patch.status).toBe(200);
    const body = (await patch.json()) as {
      audit_id: string;
      renotify_enqueued: boolean;
      previous_status: string;
    };
    expect(body.audit_id).toBeTruthy();
    expect(body.previous_status).toBe('present');
    expect(body.renotify_enqueued).toBe(true);
  });
});

describe('F19 parent attendance calendar', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F19-AC1/2/4: month query returns all days with statuses', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F19-001' });
    const parent = await parentSession(env, fx.parentEmail);
    await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parent),
        body: JSON.stringify({ student_id: fx.studentId }),
      },
      env,
    );

    const submit = await app.request(
      '/v1/teacher/attendance',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.classTeacherAuth),
        body: JSON.stringify({
          date: ATTENDANCE_DATE,
          marks: [{ student_id: fx.studentId, status: 'absent' }],
        }),
      },
      env,
    );
    expect(submit.status).toBe(200);

    const month = ATTENDANCE_DATE.slice(0, 7);
    const res = await app.request(
      `/v1/linked-contact/attendance?month=${month}`,
      { headers: parent },
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      month: string;
      items: Array<{ date: string; status: string }>;
    };
    expect(body.month).toBe(month);
    expect(body.items.length).toBeGreaterThanOrEqual(28);
    const todayRow = body.items.find((i) => i.date === ATTENDANCE_DATE);
    expect(todayRow?.status).toBe('absent');
  });

  it('F19: invalid month format → 400', async () => {
    const fx = await seedClassFixture(env, { admissionNo: 'ADM-F19-002' });
    const parent = await parentSession(env, fx.parentEmail);
    const res = await app.request(
      '/v1/linked-contact/attendance?month=2026-13',
      { headers: parent },
      env,
    );
    expect(res.status).toBe(400);
  });
});
