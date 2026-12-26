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
const SESSION_COOKIE = 'Set-Cookie';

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
  const cookie = res.headers.get(SESSION_COOKIE) ?? '';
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

type ServicesFixture = {
  admin: Record<string, string>;
  parentAuth: Record<string, string>;
  parent2Auth: Record<string, string>;
  studentId: string;
  student2Id: string;
  linkId: string;
};

async function seedServicesFixture(env: ReturnType<typeof createEnv>, tag: string): Promise<ServicesFixture> {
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

  const parent2Res = await app.request(
    '/v1/admin/roster/linked-contacts',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        email: `parent2.${tag}@classsync.school`,
        display_name: 'Parent2',
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(parent2Res.status).toBe(201);
  const parent2 = (await parent2Res.json()) as { id: string; email: string };

  const createClass = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Class ${tag}`, grade: '5' }),
    },
    env,
  );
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

  const createStudent2 = await app.request(
    '/v1/admin/roster/students',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        name: `Student2 ${tag}`,
        admission_no: `${tag}-b`,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: parent2.id },
      }),
    },
    env,
  );
  expect(createStudent2.status).toBe(201);
  const student2 = (await createStudent2.json()) as { id: string };

  const link2 = await app.request(
    '/v1/admin/roster/student-links',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        student_id: student.id,
        linked_contact_id: parent2.id,
        is_primary_guardian: false,
      }),
    },
    env,
  );
  expect(link2.status).toBe(201);

  const parentAuth = await loginMobile(env, parent.email);
  await app.request(
    '/v1/mode',
    { method: 'POST', headers: jsonHeaders(parentAuth), body: JSON.stringify({ mode: 'LinkedContact' }) },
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

  const parent2Auth = await loginMobile(env, parent2.email);
  await app.request(
    '/v1/mode',
    { method: 'POST', headers: jsonHeaders(parent2Auth), body: JSON.stringify({ mode: 'LinkedContact' }) },
    env,
  );
  await app.request(
    '/v1/me/active-child',
    {
      method: 'PUT',
      headers: jsonHeaders(parent2Auth),
      body: JSON.stringify({ student_id: student2.id }),
    },
    env,
  );

  return {
    admin,
    parentAuth,
    parent2Auth,
    studentId: student.id,
    student2Id: student2.id,
    linkId: student.primary_guardian.link_id,
  };
}

async function createService(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  body: {
    title: string;
    capacity: number;
    status?: 'open' | 'closed';
    audience?: 'school' | 'classes';
    class_ids?: string[];
  },
) {
  const res = await app.request(
    '/v1/admin/services',
    { method: 'POST', headers: jsonHeaders(admin), body: JSON.stringify(body) },
    env,
  );
  expect(res.status).toBe(201);
  return (await res.json()) as {
    id: string;
    capacity: number;
    enrolled_count: number;
    audience: 'school' | 'classes';
    class_ids: string[];
  };
}

async function optIn(
  auth: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  serviceId: string,
) {
  return app.request(
    `/v1/linked-contact/services/${serviceId}/opt-in`,
    { method: 'POST', headers: auth },
    env,
  );
}

describe('F13 Extra services opt-in', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F13-auth: unauthenticated services list → 401', async () => {
    const res = await app.request('/v1/linked-contact/services', { method: 'GET' }, env);
    expect(res.status).toBe(401);
  });

  it('F13-AC1: Admin creates service with capacity and open status', async () => {
    const admin = await loginWeb(env, 'admin@classsync.school');
    const res = await app.request(
      '/v1/admin/services',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({ title: 'Swimming', capacity: 20, status: 'open' }),
      },
      env,
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { title: string; capacity: number; status: string };
    expect(body.title).toBe('Swimming');
    expect(body.capacity).toBe(20);
    expect(body.status).toBe('open');
    expect(body.audience ?? 'school').toBe('school');

    const audits = await listAuditEvents(env.KV);
    expect(audits.some((row) => row.action === 'services.admin_create')).toBe(true);
  });

  it('F13-AC2: LinkedContact opts in while seats remain', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC2');
    const svc = await createService(fx.admin, env, { title: 'Art club', capacity: 5 });

    const res = await optIn(fx.parentAuth, env, svc.id);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { outcome: string; student_id: string };
    expect(body.outcome).toBe('enrolled');
    expect(body.student_id).toBe(fx.studentId);

    const list = await app.request('/v1/admin/services', { headers: fx.admin }, env);
    const page = (await list.json()) as { data: Array<{ id: string; enrolled_count: number }> };
    expect(page.data.find((r) => r.id === svc.id)?.enrolled_count).toBe(1);
  });

  it('F13-AC3: full capacity joins waitlist in order', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC3');
    const svc = await createService(fx.admin, env, { title: 'Chess', capacity: 1 });

    expect((await optIn(fx.parentAuth, env, svc.id)).status).toBe(201);
    const second = await optIn(fx.parent2Auth, env, svc.id);
    expect(second.status).toBe(201);
    const body = (await second.json()) as { outcome: string; waitlist_position: number };
    expect(body.outcome).toBe('waitlisted');
    expect(body.waitlist_position).toBe(1);
  });

  it('F13-AC5: two LinkedContacts same child → one enrolment', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC5');
    const svc = await createService(fx.admin, env, { title: 'Music', capacity: 10 });

    expect((await optIn(fx.parentAuth, env, svc.id)).status).toBe(201);

    await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(fx.parent2Auth),
        body: JSON.stringify({ student_id: fx.studentId }),
      },
      env,
    );
    const dup = await optIn(fx.parent2Auth, env, svc.id);
    expect(dup.status).toBe(409);
  });

  it('F13-AC6: frozen contact cannot opt in → 403', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC6');
    const svc = await createService(fx.admin, env, { title: 'Drama', capacity: 5 });

    const freeze = await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: jsonHeaders(fx.admin) },
      env,
    );
    expect(freeze.status).toBe(200);

    const res = await optIn(fx.parentAuth, env, svc.id);
    expect(res.status).toBe(403);
  });

  it('F13-AC7: last seat race — second family waitlisted', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC7');
    const svc = await createService(fx.admin, env, { title: 'Camp', capacity: 1 });

    const first = await optIn(fx.parentAuth, env, svc.id);
    expect(first.status).toBe(201);
    const second = await optIn(fx.parent2Auth, env, svc.id);
    expect(second.status).toBe(201);
    expect(((await second.json()) as { outcome: string }).outcome).toBe('waitlisted');
  });

  it('F13-AC8: Admin promotes waitlist when seat frees', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC8');
    const svc = await createService(fx.admin, env, { title: 'Lab', capacity: 1 });
    await optIn(fx.parentAuth, env, svc.id);
    await optIn(fx.parent2Auth, env, svc.id);

    const bump = await app.request(
      `/v1/admin/services/${svc.id}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ capacity: 2 }),
      },
      env,
    );
    expect(bump.status).toBe(200);

    const promote = await app.request(
      `/v1/admin/services/${svc.id}/waitlist/promote`,
      { method: 'POST', headers: jsonHeaders(fx.admin) },
      env,
    );
    expect(promote.status).toBe(200);
    const body = (await promote.json()) as { student_id: string; promoted_from_waitlist: boolean };
    expect(body.promoted_from_waitlist).toBe(true);
    expect(body.student_id).toBe(fx.student2Id);
  });

  it('F13-AC9: class-scoped service — eligible class can opt in; other class gets 403', async () => {
    const fx = await seedServicesFixture(env, 'F13-AC9');
    const listStudents = await app.request('/v1/admin/roster/students', { headers: fx.admin }, env);
    const students = (await listStudents.json()) as {
      items: Array<{ id: string; class_id: string }>;
    };
    const class1Id = students.items.find((row) => row.id === fx.studentId)?.class_id;
    expect(class1Id).toBeTruthy();

    const createClass2 = await app.request(
      '/v1/admin/roster/classes',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'Class 6 AC9', grade: '6' }),
      },
      env,
    );
    expect(createClass2.status).toBe(201);
    const klass2 = (await createClass2.json()) as { id: string };

    const createDivision2 = await app.request(
      `/v1/admin/roster/classes/${klass2.id}/divisions`,
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({ name: 'A' }),
      },
      env,
    );
    expect(createDivision2.status).toBe(201);
    const division2 = (await createDivision2.json()) as { id: string };

    const parentOtherRes = await app.request(
      '/v1/admin/roster/linked-contacts',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          email: 'other.class.parent@classsync.school',
          display_name: 'Other class parent',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(parentOtherRes.status).toBe(201);
    const parentOther = (await parentOtherRes.json()) as { id: string; email: string };

    const createStudentOther = await app.request(
      '/v1/admin/roster/students',
      {
        method: 'POST',
        headers: jsonHeaders(fx.admin),
        body: JSON.stringify({
          name: 'Other class student',
          admission_no: 'F13-AC9-other',
          class_id: klass2.id,
          division_id: division2.id,
          primary_guardian: { linked_contact_id: parentOther.id },
        }),
      },
      env,
    );
    expect(createStudentOther.status).toBe(201);
    const studentOther = (await createStudentOther.json()) as { id: string };

    const parentOtherAuth = await loginMobile(env, parentOther.email);
    await app.request(
      '/v1/mode',
      { method: 'POST', headers: jsonHeaders(parentOtherAuth), body: JSON.stringify({ mode: 'LinkedContact' }) },
      env,
    );
    await app.request(
      '/v1/me/active-child',
      {
        method: 'PUT',
        headers: jsonHeaders(parentOtherAuth),
        body: JSON.stringify({ student_id: studentOther.id }),
      },
      env,
    );

    const svc = await createService(fx.admin, env, {
      title: 'Class 5 only club',
      capacity: 5,
      audience: 'classes',
      class_ids: [class1Id!],
    });
    expect(svc.audience).toBe('classes');

    expect((await optIn(fx.parentAuth, env, svc.id)).status).toBe(201);

    const blocked = await optIn(parentOtherAuth, env, svc.id);
    expect(blocked.status).toBe(403);

    const listEligible = await app.request('/v1/linked-contact/services', { headers: fx.parentAuth }, env);
    const eligiblePage = (await listEligible.json()) as { data: Array<{ id: string }> };
    expect(eligiblePage.data.some((row) => row.id === svc.id)).toBe(true);

    const listHidden = await app.request('/v1/linked-contact/services', { headers: parentOtherAuth }, env);
    const hiddenPage = (await listHidden.json()) as { data: Array<{ id: string }> };
    expect(hiddenPage.data.some((row) => row.id === svc.id)).toBe(false);
  });

  it('F13: non-Admin cannot create service → 403', async () => {
    const fx = await seedServicesFixture(env, 'F13-403');
    const res = await app.request(
      '/v1/admin/services',
      {
        method: 'POST',
        headers: jsonHeaders(fx.parentAuth),
        body: JSON.stringify({ title: 'Nope', capacity: 1 }),
      },
      env,
    );
    expect(res.status).toBe(403);
  });
});
