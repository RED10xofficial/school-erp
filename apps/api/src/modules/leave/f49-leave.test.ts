import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../index';
import type { Env } from '../../env';
import { addDays } from '../../lib/dated-keys';
import { countDivision } from '../attendance/low-attendance';
import { ERASURE_WAIT_DAYS } from '../data-requests/erasure';
import { todayIst } from '../fees/fees-store';

const app = worker;

function createMemoryKv() {
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
  const metadata = new Map<string, unknown>();
  return {
    store,
    metadata,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number; metadata?: unknown }) {
      store.set(key, value);
      metadata.set(key, opts?.metadata);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: metadata.get(name) })), list_complete: true };
    },
  };
}

function createMemoryR2() {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async put(key: string, value: Uint8Array | ArrayBuffer) {
      objects.set(key, new Uint8Array(value));
    },
    async get(key: string) {
      const bytes = objects.get(key);
      if (!bytes) return null;
      return { body: new Response(bytes).body, arrayBuffer: async () => bytes.slice().buffer };
    },
    async delete(keys: string | string[]) {
      for (const key of [keys].flat()) objects.delete(key);
    },
  };
}

function createEnv(environment: Env['ENVIRONMENT'] = 'dev', kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv>; R2: { objects: Map<string, Uint8Array> } } {
  return {
    ENVIRONMENT: environment,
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
    R2: createMemoryR2() as unknown as R2Bucket,
  } as unknown as Env & { KV: ReturnType<typeof createMemoryKv>; R2: { objects: Map<string, Uint8Array> } };
}

type TestEnv = ReturnType<typeof createEnv>;
type Auth = Record<string, string>;

const PASSWORD = 'CorrectHorseBattery1!';

async function login(env: TestEnv, identifier: string, client: 'web' | 'mobile'): Promise<Auth> {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': client },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  if (client === 'web') {
    const match = (res.headers.get('Set-Cookie') ?? '').match(/classsync_session=([^;]+)/);
    return { Cookie: `classsync_session=${match![1]}` };
  }
  const body = (await res.json()) as { access_token: string };
  return { Authorization: `Bearer ${body.access_token}` };
}

function json(auth: Auth) {
  return { ...auth, 'Content-Type': 'application/json' };
}

async function call(env: TestEnv, auth: Auth, method: string, path: string, body?: unknown) {
  const res = await app.request(
    path,
    { method, headers: json(auth), body: body === undefined ? undefined : JSON.stringify(body) },
    env,
  );
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type Fixture = {
  office: Auth;
  principal: Auth;
  mother: Auth;
  father: Auth;
  teacher: Auth;
  motherLink: string;
  fatherLink: string;
  studentId: string;
  divisionId: string;
  threadId: string;
  assignmentId: string;
  /** Another class: its teacher, and a guardian of a child in it. */
  otherTeacher: Auth;
  stranger: Auth;
};

const ROSTER = '/v1/admin/roster';

async function make(env: TestEnv, auth: Auth, path: string, body: unknown) {
  const res = await call(env, auth, 'POST', path, body);
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body;
}

async function seed(env: TestEnv): Promise<Fixture> {
  const office = await login(env, 'admin@classsync.school', 'web');
  const person = (kind: string, name: string) =>
    make(env, office, `${ROSTER}/${kind}`, { email: `f49.${name}@classsync.school`, display_name: name, password: PASSWORD, phone: '+919800000001' });
  const mother = await person('linked-contacts', 'mother');
  const father = await person('linked-contacts', 'father');
  const teacher = await person('teachers', 'teacher');
  await person('admins', 'head');
  const klass = await make(env, office, `${ROSTER}/classes`, { name: 'Class 5', grade: '5' });
  const division = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'A' });
  const subject = await make(env, office, `${ROSTER}/subjects`, { name: 'Maths' });
  const assignment = await make(env, office, `${ROSTER}/teaching-assignments`, {
    teacher_id: teacher.id,
    class_id: klass.id,
    division_id: division.id,
    subject_id: subject.id,
    starts_on: '2026-06-01',
  });
  await make(env, office, `${ROSTER}/class-teachers`, {
    teacher_id: teacher.id,
    class_id: klass.id,
    division_id: division.id,
    starts_on: '2026-06-01',
  });
  const otherTeacher = await person('teachers', 'other');
  const stranger = await person('linked-contacts', 'stranger');
  const divisionB = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'B' });
  await make(env, office, `${ROSTER}/teaching-assignments`, {
    teacher_id: otherTeacher.id,
    class_id: klass.id,
    division_id: divisionB.id,
    subject_id: subject.id,
    starts_on: '2026-06-01',
  });
  await make(env, office, `${ROSTER}/students`, {
    name: 'Rahul Das',
    admission_no: 'S2',
    class_id: klass.id,
    division_id: divisionB.id,
    primary_guardian: { linked_contact_id: stranger.id },
  });
  const student = await make(env, office, `${ROSTER}/students`, {
    name: 'Anjali Menon',
    admission_no: 'S1',
    class_id: klass.id,
    division_id: division.id,
    primary_guardian: { linked_contact_id: mother.id },
  });
  const fatherLink = await make(env, office, `${ROSTER}/student-links`, {
    student_id: student.id,
    linked_contact_id: father.id,
    is_primary_guardian: false,
  });
  const parent = async (name: string) => {
    const auth = await login(env, `f49.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, auth, 'PUT', '/v1/me/active-child', { student_id: student.id })).status).toBe(200);
    return auth;
  };
  const motherAuth = await parent('mother');
  const fatherAuth = await parent('father');
  const teacherAuth = await login(env, 'f49.teacher@classsync.school', 'mobile');
  await call(env, teacherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  const thread = await make(env, teacherAuth, '/v1/chat/threads', { student_id: student.id, subject_id: subject.id });
  const strangerAuth = await login(env, 'f49.stranger@classsync.school', 'mobile');
  await call(env, strangerAuth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
  const otherAuth = await login(env, 'f49.other@classsync.school', 'mobile');
  await call(env, otherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  return {
    office,
    principal: await login(env, 'f49.head@classsync.school', 'web'),
    mother: motherAuth,
    father: fatherAuth,
    teacher: teacherAuth,
    motherLink: student.primary_guardian.link_id,
    fatherLink: fatherLink.id,
    studentId: student.id,
    divisionId: division.id,
    threadId: thread.id,
    assignmentId: assignment.id,
    otherTeacher: otherAuth,
    stranger: strangerAuth,
  };
}

const PDF = new TextEncoder().encode('%PDF-1.4 certificate');
const LEAVE = '/v1/linked-contact/leave-applications';
const today = todayIst();

describe('F49 leave improvements', () => {
  let env: TestEnv;
  let fx: Fixture;
  let base: Map<string, string>;

  beforeAll(async () => {
    const first = createEnv();
    fx = await seed(first);
    base = new Map(first.KV.store);
  });
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [key, value] of base) kv.store.set(key, value);
    env = createEnv('dev', kv);
  });

  async function upload(auth: Auth) {
    const res = await app.request(
      '/v1/files',
      { method: 'POST', headers: { ...auth, 'X-File-Name': 'dengue.pdf' }, body: PDF },
      env,
    );
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  }
  const open = async (auth: Auth, id: string) => (await app.request(`/v1/files/${id}`, { headers: auth }, env)).status;
  const apply = (body: object, auth = fx.mother) =>
    call(env, auth, 'POST', LEAVE, { start_date: today, end_date: today, reason: 'Clinic', ...body });
  const decide = (id: string, decision = 'approve') =>
    call(env, fx.teacher, 'POST', `/v1/teacher/leave-applications/${id}/decision`, { decision });
  const sheetRow = async (date = today) =>
    (await call(env, fx.teacher, 'GET', `/v1/teacher/attendance?date=${date}`)).body.students[0];
  const mark = (status: string, date = today) =>
    call(env, fx.teacher, 'PUT', '/v1/teacher/attendance', { date, marks: [{ student_id: fx.studentId, status }] });
  const applied = async (body: object) => {
    const res = await apply(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body;
  };
  async function on<T>(date: string, run: () => Promise<T>): Promise<T> {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${date}T06:00:00Z`) });
    return run().finally(() => vi.useRealTimers());
  }
  const night = () => worker.scheduled({ cron: '*/10 19-22 * * *' } as ScheduledController, env);

  describe('half a day', () => {
    it('is noted in the register, which the teacher still keeps as usual', async () => {
      const row = await applied({ day_part: 'morning' });
      expect(row.day_part).toBe('morning');
      expect(await sheetRow()).toMatchObject({ status: 'unmarked', half_leave: null });
      const decided = await decide(row.id);
      expect(decided.status).toBe(200);
      expect(decided.body.attendance_corrections).toEqual([]);
      expect(await sheetRow()).toMatchObject({ status: 'unmarked', half_leave: 'morning' });

      expect((await mark('present')).status).toBe(200);
      expect(await sheetRow()).toMatchObject({ status: 'present', half_leave: 'morning' });
      const month = await call(env, fx.mother, 'GET', `/v1/linked-contact/attendance?month=${today.slice(0, 7)}`);
      expect(month.body.items.find((d: { date: string }) => d.date === today)).toMatchObject({ status: 'present', half_leave: 'morning' });
      const home = await call(env, fx.mother, 'GET', '/v1/linked-contact/dashboard');
      expect(home.body.briefing).toMatchObject({ today_attendance: 'present', today_half_leave: 'morning' });
    });

    it('counts as half a day present, and a day not yet marked does not count', async () => {
      await decide((await applied({ day_part: 'afternoon' })).id);
      expect((await countDivision(env.KV, fx.divisionId)).get(fx.studentId)).toBeUndefined();
      await mark('present');
      expect((await countDivision(env.KV, fx.divisionId)).get(fx.studentId)).toEqual({ present: 0.5, marked: 1 });
      // Without the short note on the key, the mark itself is read.
      env.KV.metadata.clear();
      expect((await countDivision(env.KV, fx.divisionId)).get(fx.studentId)).toEqual({ present: 0.5, marked: 1 });
      const home = await call(env, fx.mother, 'GET', '/v1/linked-contact/dashboard');
      expect(home.body.stats.find((s: { id: string }) => s.id === 'attendance').value).toBe('50%');
      await mark('absent');
      expect((await countDivision(env.KV, fx.divisionId)).get(fx.studentId)).toEqual({ present: 0, marked: 1 });
    });

    it('keeps what the register already says, and survives a correction by the office', async () => {
      await mark('present');
      await decide((await applied({ day_part: 'afternoon' })).id);
      expect(await sheetRow()).toMatchObject({ status: 'present', half_leave: 'afternoon' });
      const res = await call(env, fx.office, 'POST', '/v1/admin/attendance/override', {
        student_id: fx.studentId, division_id: fx.divisionId, date: today, status: 'absent',
      });
      expect(res.status).toBe(200);
      expect(await sheetRow()).toMatchObject({ status: 'absent', half_leave: 'afternoon' });
    });

    it('both halves make a whole day of leave, and a whole day stays one', async () => {
      await decide((await applied({ day_part: 'morning' })).id);
      const second = await decide((await applied({ day_part: 'afternoon' })).id);
      expect(second.body.attendance_corrections).toHaveLength(1);
      expect(await sheetRow()).toMatchObject({ status: 'leave', half_leave: null });
      await decide((await applied({ day_part: 'morning' })).id);
      expect(await sheetRow()).toMatchObject({ status: 'leave', half_leave: null });
    });

    it('is for one day only; dates must be real and within a year', async () => {
      const tomorrow = addDays(today, 1);
      expect((await apply({ end_date: tomorrow, day_part: 'morning' })).status).toBe(422);
      expect((await apply({ day_part: 'evening' })).status).toBe(422);
      expect((await apply({ start_date: '2026-02-31', end_date: '2026-02-31' })).status).toBe(422);
      expect((await apply({ end_date: addDays(today, 400) })).status).toBe(422);
    });

    it('an older app still applies for whole days, and can change a half day', async () => {
      expect((await applied({ start_date: addDays(today, 5), end_date: addDays(today, 5) })).day_part).toBe('full');
      const half = await applied({ day_part: 'morning' });
      const same = await call(env, fx.mother, 'PATCH', `${LEAVE}/${half.id}`, { start_date: today, end_date: today, reason: 'Eye clinic' });
      expect(same.body).toMatchObject({ day_part: 'morning', reason: 'Eye clinic' });
      const longer = await call(env, fx.mother, 'PATCH', `${LEAVE}/${half.id}`, { start_date: today, end_date: addDays(today, 1), reason: 'Fever' });
      expect(longer.body.day_part).toBe('full');
    });
  });

  describe('medical certificates', () => {
    const withCertificate = async (body: object = {}) => {
      const id = await upload(fx.mother);
      return { id, row: await applied({ files: [id], ...body }) };
    };
    const change = (rowId: string, files: unknown, auth = fx.mother) =>
      call(env, auth, 'PUT', `${LEAVE}/${rowId}/certificates`, { files });

    it('are opened only by the guardians, the class teacher and the office', async () => {
      const { id, row } = await withCertificate();
      expect(row.certificates).toEqual([{ id, name: 'dengue.pdf', type: 'application/pdf', size: PDF.length }]);
      expect(row.certificates_until).toBe(addDays(today, 30));
      for (const who of ['mother', 'father', 'teacher', 'office'] as const) expect(await open(fx[who], id), who).toBe(200);
      for (const who of ['otherTeacher', 'stranger'] as const) expect(await open(fx[who], id), who).toBe(404);
      // A restricted guardian loses access to the child, and to this.
      expect((await call(env, fx.office, 'DELETE', `/v1/admin/roster/student-links/${fx.fatherLink}`)).status).toBeLessThan(300);
      expect(await open(fx.father, id)).not.toBe(200);
      expect(await open(fx.mother, id)).toBe(200);
    });

    it('leave their name out of the application, and every opening by the school is recorded', async () => {
      const { id, row } = await withCertificate();
      expect(env.KV.store.get(`leave:app:${row.id}`)).not.toContain('dengue');
      await open(fx.mother, id);
      await open(fx.teacher, id);
      const opened = [...env.KV.store].filter(([k, v]) => k.startsWith('audit:') && v.includes('leave.certificate_open'));
      expect(opened).toHaveLength(1);
      expect(opened[0]![1]).toContain(row.id);
    });

    it('can be added after approval, and the class teacher finds them', async () => {
      const row = await applied({});
      await decide(row.id);
      const id = await upload(fx.father);
      expect((await change(row.id, [id], fx.father)).body.certificates).toHaveLength(1);
      expect((await call(env, fx.teacher, 'GET', '/v1/teacher/leave-applications')).body.data).toEqual([]);
      const recent = await call(env, fx.teacher, 'GET', '/v1/teacher/leave-applications?status=recent');
      expect(recent.body.data).toMatchObject([{ id: row.id, status: 'approved', certificates: [{ id }] }]);
      expect((await call(env, fx.otherTeacher, 'GET', '/v1/teacher/leave-applications?status=recent')).status).toBe(403);
    });

    it('accept only files of this guardian, and only while the leave is recent', async () => {
      const row = await applied({});
      expect((await change(row.id, [await upload(fx.stranger)])).status).toBe(422);
      expect((await change(row.id, 'x')).status).toBe(400);
      expect((await apply({ start_date: addDays(today, 3), end_date: addDays(today, 3), files: ['file_none'] })).status).toBe(422);
      expect((await change(row.id, [], fx.stranger)).status).toBeGreaterThanOrEqual(400);
      const raw = JSON.parse(env.KV.store.get(`leave:app:${row.id}`)!);
      env.KV.store.set(`leave:app:${row.id}`, JSON.stringify({ ...raw, end_date: addDays(today, -31) }));
      expect((await change(row.id, [])).status).toBe(409);
      env.KV.store.set(`leave:app:${row.id}`, JSON.stringify({ ...raw, status: 'rejected' }));
      expect((await change(row.id, [])).status).toBe(409);
    });

    it('are deleted 30 days after the leave; the application stays', async () => {
      const { id, row } = await withCertificate();
      await decide(row.id);
      await on(addDays(today, 30), night);
      expect(env.R2.objects.has(`files/${id}`)).toBe(true);
      await on(addDays(today, 31), async () => {
        const raw = [...env.KV.store].filter(([k]) => k.startsWith('file:item:'));
        expect(raw).toHaveLength(1);
        await night();
      });
      expect(env.R2.objects.size).toBe(0);
      expect([...env.KV.store.keys()].filter((k) => k.startsWith('file:item:') || k.startsWith('file:drop:'))).toEqual([]);
      expect([...env.KV.store.values()].join()).not.toContain('dengue');
      expect(env.KV.store.has(`leave:app:${row.id}`)).toBe(true);
      expect((await call(env, fx.office, 'GET', '/v1/admin/leave-applications?status=all')).body.data[0]).toMatchObject({ certificates: [], certificates_until: null });
    });

    it('stay longer when the leave is moved, and nobody can open one that is overdue', async () => {
      const { id, row } = await withCertificate();
      const later = addDays(today, 10);
      const moved = await call(env, fx.mother, 'PATCH', `${LEAVE}/${row.id}`, { start_date: later, end_date: later, reason: 'Operation' });
      expect(moved.body.certificates_until).toBe(addDays(today, 40));
      await on(addDays(today, 31), night);
      expect(env.R2.objects.size).toBe(1);
      const raw = JSON.parse(env.KV.store.get(`leave:app:${row.id}`)!);
      env.KV.store.set(`leave:app:${row.id}`, JSON.stringify({ ...raw, end_date: addDays(today, -40), certificates: [{ id, added: addDays(today, -31) }] }));
      expect(await open(fx.office, id)).toBe(404);
    });

    it('saving again or adding another does not keep an earlier one longer', async () => {
      const { id, row } = await withCertificate();
      await on(addDays(today, 10), async () => {
        const second = await upload(fx.mother);
        const both = await change(row.id, [id, second]);
        expect(both.body).toMatchObject({ certificates: [{ id }, { id: second }], certificates_until: addDays(today, 40) });
      });
      await on(addDays(today, 31), night);
      expect(env.R2.objects.has(`files/${id}`)).toBe(false);
      expect(env.R2.objects.size).toBe(1);
      await on(addDays(today, 41), night);
      expect(env.R2.objects.size).toBe(0);
    });

    it('go at once when removed, or with a deleted application', async () => {
      const { id, row } = await withCertificate();
      const second = await upload(fx.mother);
      expect((await change(row.id, [second])).body.certificates.map((f: { id: string }) => f.id)).toEqual([second]);
      expect(await open(fx.teacher, id)).toBe(404);
      await on(addDays(today, 1), night);
      expect([...env.R2.objects.keys()]).toEqual([`files/${second}`]);
      expect((await call(env, fx.mother, 'DELETE', `${LEAVE}/${row.id}`)).status).toBe(204);
      expect(await open(fx.mother, second)).toBe(404);
      await on(addDays(today, 2), night);
      expect(env.R2.objects.size).toBe(0);
      expect([...env.KV.store.keys()].filter((k) => k.startsWith('file:drop:'))).toEqual([]);
    });

    it('are erased with the child', async () => {
      await withCertificate();
      const request = await call(env, fx.mother, 'POST', '/v1/linked-contact/data-requests', {
        student_id: fx.studentId, type: 'erasure', details: 'We are moving.',
      });
      expect(request.status).toBe(201);
      const accepted = await call(env, fx.office, 'POST', `/v1/admin/privacy/requests/${request.body.id}/erasure`, { reply: 'Agreed.' });
      expect(accepted.status, JSON.stringify(accepted.body)).toBeLessThan(300);
      await on(addDays(today, ERASURE_WAIT_DAYS + 1), night);
      expect(env.R2.objects.size).toBe(0);
      expect([...env.KV.store.values()].join()).not.toContain('dengue');
    });
  });
});
