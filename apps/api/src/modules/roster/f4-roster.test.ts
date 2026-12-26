import { describe, it, expect, beforeEach } from 'vitest';
import { listAuditEvents } from '../auth/audit-store';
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

const USERS = {
  admin: { identifier: 'admin@classsync.school', password: PASSWORD },
  teacher: { identifier: 'teacher@classsync.school', password: PASSWORD },
  parent: { identifier: 'parent@classsync.school', password: PASSWORD },
};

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

describe('F4 Admin roster & linkage', () => {
  let env: ReturnType<typeof createEnv>;

  beforeEach(() => {
    env = createEnv();
  });

  it('F4-AC1: admin can create, update, and deactivate teacher and linked-contact accounts', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const teacher = await loginMobile(env, USERS.teacher);

    const forbidden = await app.request(
      '/v1/admin/roster/teachers',
      {
        method: 'POST',
        headers: jsonHeaders(teacher),
        body: JSON.stringify({
          email: 'new.teacher@classsync.school',
          display_name: 'New Teacher',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(forbidden.status).toBe(403);

    const createTeacher = await app.request(
      '/v1/admin/roster/teachers',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          email: 'roster.teacher@classsync.school',
          display_name: 'Roster Teacher',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(createTeacher.status).toBe(201);
    const teacherBody = (await createTeacher.json()) as { id: string; status: string };
    expect(teacherBody.id).toBeTruthy();

    const updateTeacher = await app.request(
      `/v1/admin/roster/teachers/${teacherBody.id}`,
      {
        method: 'PATCH',
        headers: jsonHeaders(admin),
        body: JSON.stringify({ display_name: 'Roster Teacher Updated' }),
      },
      env,
    );
    expect(updateTeacher.status).toBe(200);

    const deactivateTeacher = await app.request(
      `/v1/admin/roster/teachers/${teacherBody.id}/deactivate`,
      { method: 'POST', headers: admin },
      env,
    );
    expect(deactivateTeacher.status).toBe(200);
    const deactivated = (await deactivateTeacher.json()) as { status: string };
    expect(deactivated.status).toBe('inactive');

    const createContact = await app.request(
      '/v1/admin/roster/linked-contacts',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          email: 'roster.parent@classsync.school',
          display_name: 'Roster Parent',
          phone: '+919876543210',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(createContact.status).toBe(201);
    const contactBody = (await createContact.json()) as { id: string };
    expect(contactBody.id).toBeTruthy();
  });

  it('F4-AC2: student create requires PrimaryGuardian in same transaction', async () => {
    const admin = await loginWeb(env, USERS.admin);

    const createContact = await app.request(
      '/v1/admin/roster/linked-contacts',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          email: 'primary.guardian@classsync.school',
          display_name: 'Primary Guardian',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(createContact.status).toBe(201);
    const contact = (await createContact.json()) as { id: string };

    const createClass = await app.request(
      '/v1/admin/roster/classes',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({ name: 'Class 5', grade: '5' }),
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
          name: 'Ananya Nair',
          admission_no: 'ADM-2026-001',
          class_id: klass.id,
          division_id: division.id,
          primary_guardian: { linked_contact_id: contact.id },
        }),
      },
      env,
    );
    expect(createStudent.status).toBe(201);
    const student = (await createStudent.json()) as {
      id: string;
      primary_guardian: { linked_contact_id: string; link_status: string };
    };
    expect(student.id).toBeTruthy();
    expect(student.primary_guardian.linked_contact_id).toBe(contact.id);
    expect(student.primary_guardian.link_status).toBe('active');
  });

  it('F4-AC3: exactly one PrimaryGuardian; reassignment requires new consent', async () => {
    const admin = await loginWeb(env, USERS.admin);

    const setup = await seedStudentWithPrimary(admin, env);
    const secondContact = await createLinkedContact(admin, env, 'second.guardian@classsync.school');

    const reassign = await app.request(
      `/v1/admin/roster/students/${setup.studentId}/reassign-primary`,
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          linked_contact_id: secondContact.id,
          consent_purpose: 'processing',
        }),
      },
      env,
    );
    expect(reassign.status).toBe(200);
    const body = (await reassign.json()) as {
      primary_guardian: { linked_contact_id: string };
    };
    expect(body.primary_guardian.linked_contact_id).toBe(secondContact.id);

    const list = await app.request('/v1/admin/roster/students', { headers: admin }, env);
    expect(list.status).toBe(200);
    const items = (await list.json()) as {
      items: Array<{ id: string; primary_guardian: { linked_contact_id: string } }>;
    };
    const row = items.items.find((s) => s.id === setup.studentId);
    expect(row?.primary_guardian.linked_contact_id).toBe(secondContact.id);
  });

  it('admin student profile aggregates roster, guardian, leave, and services', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const setup = await seedStudentWithPrimary(admin, env, 'ADM-PROFILE-001');

    const res = await app.request(
      `/v1/admin/roster/students/${setup.studentId}/profile`,
      { headers: admin },
      env,
    );
    expect(res.status).toBe(200);
    const profile = (await res.json()) as {
      student: { id: string; admission_no: string; class_label: string };
      primary_guardian: { email: string; display_name: string };
      leave: { total_applications: number; recent: unknown[] };
      extra_services: { enrolled: unknown[]; waitlisted: unknown[] };
      fees: { available: boolean; dues: unknown[]; totals: { outstanding_paise: number } };
    };
    expect(profile.student.id).toBe(setup.studentId);
    expect(profile.student.admission_no).toBe('ADM-PROFILE-001');
    expect(profile.primary_guardian.email).toMatch(/@classsync\.school/);
    expect(profile.leave.total_applications).toBeGreaterThanOrEqual(0);
    // F14: fees are live; a new student owes nothing.
    expect(profile.fees).toMatchObject({ available: true, dues: [], totals: { outstanding_paise: 0 } });

    const missing = await app.request(
      '/v1/admin/roster/students/nonexistent-id/profile',
      { headers: admin },
      env,
    );
    expect(missing.status).toBe(404);
  });

  it('F4-AC4: admin can manage classes, subjects, ClassTeachers, and TeachingAssignments', async () => {
    const admin = await loginWeb(env, USERS.admin);

    const createClass = await app.request(
      '/v1/admin/roster/classes',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({ name: 'Class 6', grade: '6' }),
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
        body: JSON.stringify({ name: 'B' }),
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
        body: JSON.stringify({ name: 'Mathematics' }),
      },
      env,
    );
    expect(createSubject.status).toBe(201);
    const subject = (await createSubject.json()) as { id: string };

    const createTeacher = await app.request(
      '/v1/admin/roster/teachers',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          email: 'class.teacher@classsync.school',
          display_name: 'Class Teacher',
          password: PASSWORD,
        }),
      },
      env,
    );
    expect(createTeacher.status).toBe(201);
    const teacher = (await createTeacher.json()) as { id: string };

    const classTeacher = await app.request(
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
    expect(classTeacher.status).toBe(201);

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
  });

  it('F4-AC5: multiple LinkedContacts may link to one student and one contact to many students', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const setup = await seedStudentWithPrimary(admin, env);
    const second = await createLinkedContact(admin, env, 'secondary.contact@classsync.school');

    const link = await app.request(
      '/v1/admin/roster/student-links',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          student_id: setup.studentId,
          linked_contact_id: second.id,
          is_primary_guardian: false,
        }),
      },
      env,
    );
    expect(link.status).toBe(201);
    const linkBody = (await link.json()) as { is_primary_guardian: boolean };
    expect(linkBody.is_primary_guardian).toBe(false);

    const setup2 = await seedStudentWithPrimary(admin, env, 'ADM-2026-002', second.id);
    expect(setup2.studentId).toBeTruthy();
  });

  it('F4-AC6: revoking PrimaryGuardian freezes LinkedContact access (403)', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const parent = await loginMobile(env, USERS.parent);
    const setup = await seedStudentWithPrimary(admin, env);

    const revoke = await app.request(
      `/v1/admin/roster/student-links/${setup.linkId}/revoke-primary`,
      { method: 'POST', headers: admin },
      env,
    );
    expect(revoke.status).toBe(200);

    const frozen = await app.request(
      `/v1/linked-contact/students/${setup.studentId}`,
      { headers: parent },
      env,
    );
    expect(frozen.status).toBe(403);
    const err = (await frozen.json()) as { error: { code: string } };
    expect(err.error.code).toMatch(/FROZEN|FORBIDDEN/);
  });

  it('F4-AC7: LinkedContact student view omits other contacts personal details', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const parent = await loginMobile(env, USERS.parent);
    const setup = await seedStudentWithPrimary(admin, env);
    const other = await createLinkedContact(admin, env, 'other.contact@classsync.school');

    await app.request(
      '/v1/admin/roster/student-links',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          student_id: setup.studentId,
          linked_contact_id: other.id,
          is_primary_guardian: false,
        }),
      },
      env,
    );

    const res = await app.request(
      `/v1/linked-contact/students/${setup.studentId}`,
      { headers: parent },
      env,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toMatch(/other\.contact@classsync\.school/);
    expect(serialized).not.toMatch(/\+919876543210/);
    expect(body).not.toHaveProperty('other_contacts');
  });

  it('F4-AC8: wrong-adult link can be revoked immediately', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const setup = await seedStudentWithPrimary(admin, env);
    const wrong = await createLinkedContact(admin, env, 'wrong.adult@classsync.school');

    const link = await app.request(
      '/v1/admin/roster/student-links',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          student_id: setup.studentId,
          linked_contact_id: wrong.id,
          is_primary_guardian: false,
        }),
      },
      env,
    );
    expect(link.status).toBe(201);
    const linkBody = (await link.json()) as { id: string };

    const revoke = await app.request(
      `/v1/admin/roster/student-links/${linkBody.id}`,
      { method: 'DELETE', headers: admin },
      env,
    );
    expect(revoke.status).toBe(204);
  });

  it('F4-AC9: revoking all links for a contact preserves student academic history', async () => {
    const admin = await loginWeb(env, USERS.admin);
    const setup = await seedStudentWithPrimary(admin, env);

    const revoke = await app.request(
      `/v1/admin/roster/student-links/${setup.linkId}`,
      { method: 'DELETE', headers: admin },
      env,
    );
    expect(revoke.status).toBe(204);

    const list = await app.request('/v1/admin/roster/students', { headers: admin }, env);
    expect(list.status).toBe(200);
    const items = (await list.json()) as { items: Array<{ id: string }> };
    expect(items.items.some((s) => s.id === setup.studentId)).toBe(true);
  });

  describe('1.6 guardian flags', () => {
    type Guardian = {
      link_id: string;
      linked_contact_id: string;
      is_primary_guardian: boolean;
      is_fee_payer: boolean;
      can_pickup: boolean;
      is_restricted: boolean;
    };

    async function guardians(admin: Record<string, string>, studentId: string): Promise<Guardian[]> {
      const res = await app.request(`/v1/admin/roster/students/${studentId}/profile`, { headers: admin }, env);
      expect(res.status).toBe(200);
      return ((await res.json()) as { guardians: Guardian[] }).guardians;
    }

    function patchFlags(admin: Record<string, string>, linkId: string, body: Record<string, unknown>) {
      return app.request(
        `/v1/admin/roster/student-links/${linkId}`,
        { method: 'PATCH', headers: jsonHeaders(admin), body: JSON.stringify(body) },
        env,
      );
    }

    it('primary guardian starts as fee payer and pickup; profile lists every guardian', async () => {
      const admin = await loginWeb(env, USERS.admin);
      const setup = await seedStudentWithPrimary(admin, env, 'ADM-FLAGS-1');
      const list = await guardians(admin, setup.studentId);
      expect(list[0]).toMatchObject({
        link_id: setup.linkId,
        is_primary_guardian: true,
        is_fee_payer: true,
        can_pickup: true,
        is_restricted: false,
      });
      // Dev auto-links the demo parent as a second guardian.
      expect(list.length).toBeGreaterThanOrEqual(2);
      expect(list.slice(1).every((g) => !g.is_primary_guardian && !g.is_fee_payer)).toBe(true);
    });

    it('fee payer moves to the new holder; pickup can be set; change is audited', async () => {
      const admin = await loginWeb(env, USERS.admin);
      const setup = await seedStudentWithPrimary(admin, env, 'ADM-FLAGS-2');
      const second = await createLinkedContact(admin, env, 'flags.second@classsync.school');
      const link = await app.request(
        '/v1/admin/roster/student-links',
        {
          method: 'POST',
          headers: jsonHeaders(admin),
          body: JSON.stringify({ student_id: setup.studentId, linked_contact_id: second.id, can_pickup: true }),
        },
        env,
      );
      expect(link.status).toBe(201);
      const linkBody = (await link.json()) as { id: string; can_pickup: boolean };
      expect(linkBody.can_pickup).toBe(true);

      const patched = await patchFlags(admin, linkBody.id, { is_fee_payer: true });
      expect(patched.status).toBe(200);

      const list = await guardians(admin, setup.studentId);
      expect(list.find((g) => g.link_id === linkBody.id)?.is_fee_payer).toBe(true);
      expect(list.find((g) => g.link_id === setup.linkId)?.is_fee_payer).toBe(false);
      expect(list.filter((g) => g.is_fee_payer)).toHaveLength(1);

      const events = await listAuditEvents(env.KV);
      expect(events.some((e) => e.action === 'roster.update_link_flags' && e.meta?.is_fee_payer === 'true')).toBe(true);
    });

    it('rejects bad input, duplicate links and restricting the primary guardian', async () => {
      const admin = await loginWeb(env, USERS.admin);
      const setup = await seedStudentWithPrimary(admin, env, 'ADM-FLAGS-3');

      expect((await patchFlags(admin, setup.linkId, {})).status).toBe(400);
      expect((await patchFlags(admin, setup.linkId, { can_pickup: 'yes' })).status).toBe(400);
      expect((await patchFlags(admin, 'lnk_missing', { can_pickup: true })).status).toBe(404);

      const restrictPrimary = await patchFlags(admin, setup.linkId, { is_restricted: true });
      expect(restrictPrimary.status).toBe(422);
      expect(((await restrictPrimary.json()) as { error: { code: string } }).error.code).toBe('PRIMARY_RESTRICTED');

      const dup = await app.request(
        '/v1/admin/roster/student-links',
        {
          method: 'POST',
          headers: jsonHeaders(admin),
          body: JSON.stringify({ student_id: setup.studentId, linked_contact_id: setup.contactId }),
        },
        env,
      );
      expect(dup.status).toBe(422);
    });

    it('restricted guardian loses all access to the child and cannot pay or pick up', async () => {
      const admin = await loginWeb(env, USERS.admin);
      const parent = await loginMobile(env, USERS.parent);
      const setup = await seedStudentWithPrimary(admin, env, 'ADM-FLAGS-4');

      const before = await app.request(`/v1/linked-contact/students/${setup.studentId}`, { headers: parent }, env);
      expect(before.status).toBe(200);

      const demo = (await guardians(admin, setup.studentId)).find((g) => !g.is_primary_guardian)!;
      await patchFlags(admin, demo.link_id, { can_pickup: true });

      const restricted = await patchFlags(admin, demo.link_id, { is_restricted: true });
      expect(restricted.status).toBe(200);
      expect(await restricted.json()).toMatchObject({ is_restricted: true, can_pickup: false, is_fee_payer: false });

      const blocked = await patchFlags(admin, demo.link_id, { can_pickup: true });
      expect(blocked.status).toBe(422);

      const after = await app.request(`/v1/linked-contact/students/${setup.studentId}`, { headers: parent }, env);
      expect(after.status).toBe(403);

      const children = await app.request('/v1/linked-contact/children', { headers: parent }, env);
      if (children.status === 200) {
        const body = (await children.json()) as { items: Array<{ student_id: string }> };
        expect(body.items.some((c) => c.student_id === setup.studentId)).toBe(false);
      }

      const promote = await app.request(
        `/v1/admin/roster/students/${setup.studentId}/reassign-primary`,
        {
          method: 'POST',
          headers: jsonHeaders(admin),
          body: JSON.stringify({ linked_contact_id: demo.linked_contact_id, consent_purpose: 'processing' }),
        },
        env,
      );
      expect(promote.status).toBe(422);

      const lifted = await patchFlags(admin, demo.link_id, { is_restricted: false });
      expect(lifted.status).toBe(200);
      const restored = await app.request(`/v1/linked-contact/students/${setup.studentId}`, { headers: parent }, env);
      expect(restored.status).toBe(200);
    });
  });

  it('F4-AC10: student create without PrimaryGuardian returns 422 and creates no row', async () => {
    const admin = await loginWeb(env, USERS.admin);

    const createClass = await app.request(
      '/v1/admin/roster/classes',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({ name: 'Class 7', grade: '7' }),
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
        body: JSON.stringify({ name: 'C' }),
      },
      env,
    );
    expect(createDivision.status).toBe(201);
    const division = (await createDivision.json()) as { id: string };

    const before = await app.request('/v1/admin/roster/students', { headers: admin }, env);
    expect(before.status).toBe(200);
    const beforeItems = (await before.json()) as { items: unknown[] };
    const countBefore = beforeItems.items.length;

    const createStudent = await app.request(
      '/v1/admin/roster/students',
      {
        method: 'POST',
        headers: jsonHeaders(admin),
        body: JSON.stringify({
          name: 'No Primary Student',
          admission_no: 'ADM-2026-NO-PRIMARY',
          class_id: klass.id,
          division_id: division.id,
        }),
      },
      env,
    );
    expect(createStudent.status).toBe(422);

    const after = await app.request('/v1/admin/roster/students', { headers: admin }, env);
    expect(after.status).toBe(200);
    const afterItems = (await after.json()) as { items: unknown[] };
    expect(afterItems.items.length).toBe(countBefore);
  });
});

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
  return (await res.json()) as { id: string };
}

async function seedStudentWithPrimary(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  admissionNo = 'ADM-2026-SEED',
  linkedContactId?: string,
) {
  const contact =
    linkedContactId != null
      ? { id: linkedContactId }
      : await createLinkedContact(admin, env, `seed.${admissionNo}@classsync.school`);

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
        primary_guardian: { linked_contact_id: contact.id },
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
    studentId: student.id,
    linkId: student.primary_guardian.link_id,
    contactId: contact.id,
  };
}
