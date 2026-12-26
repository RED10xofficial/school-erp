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

type LeaveFixture = {
  admin: Record<string, string>;
  studentId: string;
  linkId: string;
  parentAuth: Record<string, string>;
  teacherAuth: Record<string, string>;
  divisionId: string;
};

async function seedLeaveFixture(env: ReturnType<typeof createEnv>, tag: string): Promise<LeaveFixture> {
  const admin = await loginWeb(env, 'admin@classsync.school');
  const parent = await createLinkedContact(admin, env, `parent.${tag}@classsync.school`);
  const teacher = await createTeacher(admin, env, `teacher.${tag}@classsync.school`);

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
  const student = (await createStudent.json()) as {
    id: string;
    primary_guardian: { link_id: string };
  };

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
    studentId: student.id,
    linkId: student.primary_guardian.link_id,
    parentAuth,
    teacherAuth,
    divisionId: division.id,
  };
}

function futureDate(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function submitLeave(
  parentAuth: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  body: { start_date: string; end_date: string; reason: string },
) {
  return app.request(
    '/v1/linked-contact/leave-applications',
    { method: 'POST', headers: jsonHeaders(parentAuth), body: JSON.stringify(body) },
    env,
  );
}

describe('F11 Leave applications', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F11-auth: unauthenticated leave → 401', async () => {
    const res = await app.request('/v1/linked-contact/leave-applications', { method: 'GET' }, env);
    expect(res.status).toBe(401);
  });

  it('F11-AC1: LinkedContact submits multi-day future leave with reason', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC1');
    const start = futureDate(3);
    const end = futureDate(5);

    const res = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: end,
      reason: 'Family function',
    });
    expect(res.status).toBe(201);
    const appRow = (await res.json()) as { status: string; start_date: string; end_date: string };
    expect(appRow.status).toBe('pending');
    expect(appRow.start_date).toBe(start);
    expect(appRow.end_date).toBe(end);
  });

  it('F11-AC5: frozen student cannot submit leave → 403', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC5');
    const freeze = await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: jsonHeaders(fx.admin) },
      env,
    );
    expect(freeze.status).toBe(200);

    const res = await submitLeave(fx.parentAuth, env, {
      start_date: futureDate(1),
      end_date: futureDate(2),
      reason: 'Should fail',
    });
    expect(res.status).toBe(403);
  });

  it('F11-AC6: overlapping open application rejected → 409', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC6');
    const start = futureDate(2);
    const end = futureDate(4);
    const first = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: end,
      reason: 'First',
    });
    expect(first.status).toBe(201);

    const second = await submitLeave(fx.parentAuth, env, {
      start_date: futureDate(3),
      end_date: futureDate(6),
      reason: 'Overlap',
    });
    expect(second.status).toBe(409);
  });

  it('F11-AC9: pending leave not attendance status until approved (F19 calendar contract)', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC9');
    const start = futureDate(14);
    const end = futureDate(15);

    const create = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: end,
      reason: 'Planned trip',
    });
    expect(create.status).toBe(201);

    const attendance = await app.request(
      '/v1/linked-contact/attendance?limit=30',
      { headers: fx.parentAuth },
      env,
    );
    expect(attendance.status).toBe(200);
    const page = (await attendance.json()) as {
      items: Array<{ date: string; status: string }>;
    };
    for (const d of [start, end]) {
      const row = page.items.find((i) => i.date === d);
      expect(row?.status).not.toBe('leave');
    }
  });

  it('F11-AC2/4: ClassTeacher approve syncs attendance to leave', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC2');
    const start = new Date().toISOString().slice(0, 10);
    const end = start;

    const create = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: end,
      reason: 'Trip',
    });
    expect(create.status).toBe(201);
    const created = (await create.json()) as { id: string };

    const decide = await app.request(
      `/v1/teacher/leave-applications/${created.id}/decision`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ decision: 'approve' }),
      },
      env,
    );
    expect(decide.status).toBe(200);
    const decided = (await decide.json()) as { application: { status: string } };
    expect(decided.application.status).toBe('approved');

    const attendance = await app.request(
      '/v1/linked-contact/attendance?limit=30',
      { headers: fx.parentAuth },
      env,
    );
    expect(attendance.status).toBe(200);
    const page = (await attendance.json()) as {
      items: Array<{ date: string; status: string }>;
    };
    const startRow = page.items.find((i) => i.date === start);
    expect(startRow?.status).toBe('leave');
  });

  it('F11-AC8: reject leaves attendance unchanged', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC8');
    const start = futureDate(7);
    const end = futureDate(7);

    const create = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: end,
      reason: 'Maybe',
    });
    const created = (await create.json()) as { id: string };

    const decide = await app.request(
      `/v1/teacher/leave-applications/${created.id}/decision`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ decision: 'reject' }),
      },
      env,
    );
    expect(decide.status).toBe(200);

    const attendance = await app.request(
      '/v1/linked-contact/attendance?limit=30',
      { headers: fx.parentAuth },
      env,
    );
    const page = (await attendance.json()) as {
      items: Array<{ date: string; status: string }>;
    };
    const row = page.items.find((i) => i.date === start);
    expect(row?.status).not.toBe('leave');
  });

  it('F11-AC3: Admin override approve audited', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC3');
    const start = futureDate(10);
    const end = futureDate(11);

    const create = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: end,
      reason: 'Admin path',
    });
    const created = (await create.json()) as { id: string };

    const decide = await app.request(
      `/v1/admin/leave-applications/${created.id}/decision`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ decision: 'approve' }),
      },
      env,
    );
    expect(decide.status).toBe(200);
    const body = (await decide.json()) as {
      application: { status: string; admin_override: boolean };
    };
    expect(body.application.status).toBe('approved');
    expect(body.application.admin_override).toBe(true);
  });

  it('F11-AC7: approve after Present marked corrects with audit signal', async () => {
    const fx = await seedLeaveFixture(env, 'F11-AC7');
    const date = new Date().toISOString().slice(0, 10);

    await app.request(
      `/v1/teacher/attendance/${fx.studentId}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ date, status: 'present' }),
      },
      env,
    );

    const create = await submitLeave(fx.parentAuth, env, {
      start_date: date,
      end_date: date,
      reason: 'Same day leave',
    });
    const created = (await create.json()) as { id: string };

    const decide = await app.request(
      `/v1/teacher/leave-applications/${created.id}/decision`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ decision: 'approve' }),
      },
      env,
    );
    expect(decide.status).toBe(200);
    const result = (await decide.json()) as {
      attendance_corrections: Array<{ previous_status: string; status: string }>;
    };
    expect(result.attendance_corrections.length).toBeGreaterThanOrEqual(1);
    expect(result.attendance_corrections[0]?.previous_status).toBe('present');
    expect(result.attendance_corrections[0]?.status).toBe('leave');
  });

  it('F11: parent updates pending leave application', async () => {
    const fx = await seedLeaveFixture(env, 'F11-update');
    const create = await submitLeave(fx.parentAuth, env, {
      start_date: futureDate(4),
      end_date: futureDate(5),
      reason: 'Original',
    });
    expect(create.status).toBe(201);
    const created = (await create.json()) as { id: string };

    const patch = await app.request(
      `/v1/linked-contact/leave-applications/${created.id}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(fx.parentAuth),
        body: JSON.stringify({
          start_date: futureDate(6),
          end_date: futureDate(8),
          reason: 'Updated reason',
        }),
      },
      env,
    );
    expect(patch.status).toBe(200);
    const updated = (await patch.json()) as { reason: string; start_date: string };
    expect(updated.reason).toBe('Updated reason');
    expect(updated.start_date).toBe(futureDate(6));
  });

  it('F11: parent deletes pending leave application', async () => {
    const fx = await seedLeaveFixture(env, 'F11-delete');
    const create = await submitLeave(fx.parentAuth, env, {
      start_date: futureDate(4),
      end_date: futureDate(5),
      reason: 'Cancel me',
    });
    const created = (await create.json()) as { id: string };

    const del = await app.request(
      `/v1/linked-contact/leave-applications/${created.id}`,
      { method: 'DELETE', headers: fx.parentAuth },
      env,
    );
    expect(del.status).toBe(204);

    const list = await app.request('/v1/linked-contact/leave-applications', { headers: fx.parentAuth }, env);
    const page = (await list.json()) as { data: Array<{ id: string }> };
    expect(page.data.some((row) => row.id === created.id)).toBe(false);
  });

  it('F11: cannot update approved leave → 409', async () => {
    const fx = await seedLeaveFixture(env, 'F11-no-edit');
    const start = futureDate(12);
    const create = await submitLeave(fx.parentAuth, env, {
      start_date: start,
      end_date: start,
      reason: 'Locked',
    });
    const created = (await create.json()) as { id: string };

    await app.request(
      `/v1/teacher/leave-applications/${created.id}/decision`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.teacherAuth),
        body: JSON.stringify({ decision: 'approve' }),
      },
      env,
    );

    const patch = await app.request(
      `/v1/linked-contact/leave-applications/${created.id}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(fx.parentAuth),
        body: JSON.stringify({
          start_date: start,
          end_date: start,
          reason: 'Nope',
        }),
      },
      env,
    );
    expect(patch.status).toBe(409);
  });
});
