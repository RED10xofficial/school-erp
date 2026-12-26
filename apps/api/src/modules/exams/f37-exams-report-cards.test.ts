import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { marksEntryKey } from '../marks/marks-entry-keys';

function createMemoryKv() {
  const store = new Map<string, string>();
  const metadata = new Map<string, unknown>();
  return {
    store,
    metadata,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { metadata?: unknown }) {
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

function createEnv(environment: Env['ENVIRONMENT'] = 'dev', kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv> } {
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
    R2: {} as R2Bucket,
  };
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
  admin: Auth;
  parentA: Auth;
  parentB: Auth;
  studentId: string;
  classId: string;
  divisionId: string;
  contactIds: string[];
  primaryLinkId: string;
};

/** One student with two guardians (A primary, B second), both in parent mode on that child. */
async function seed(env: TestEnv, tag: string, name = 'Anjali Menon'): Promise<Fixture> {
  const admin = await login(env, 'admin@classsync.school', 'web');
  const contacts = [];
  for (const who of ['a', 'b']) {
    const res = await call(env, admin, 'POST', '/v1/admin/roster/linked-contacts', {
      email: `privacy.${who}.${tag}@classsync.school`,
      display_name: `Parent ${who}`,
      password: PASSWORD,
    });
    expect(res.status).toBe(201);
    contacts.push(res.body as { id: string; email: string });
  }
  const klass = (await call(env, admin, 'POST', '/v1/admin/roster/classes', { name: `Class ${tag}`, grade: '4' }))
    .body as { id: string };
  const division = (await call(env, admin, 'POST', `/v1/admin/roster/classes/${klass.id}/divisions`, { name: 'A' }))
    .body as { id: string };
  const student = await call(env, admin, 'POST', '/v1/admin/roster/students', {
    name: name,
    admission_no: tag,
    class_id: klass.id,
    division_id: division.id,
    primary_guardian: { linked_contact_id: contacts[0]!.id },
  });
  expect(student.status).toBe(201);
  const studentId = student.body.id as string;
  const link = await call(env, admin, 'POST', '/v1/admin/roster/student-links', {
    student_id: studentId,
    linked_contact_id: contacts[1]!.id,
    is_primary_guardian: false,
  });
  expect(link.status).toBe(201);

  const parents: Auth[] = [];
  for (const c of contacts) {
    const auth = await login(env, c.email, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    const active = await call(env, auth, 'PUT', '/v1/me/active-child', { student_id: studentId });
    expect(active.status).toBe(200);
    parents.push(auth);
  }
  return {
    admin,
    parentA: parents[0]!,
    parentB: parents[1]!,
    studentId,
    classId: klass.id,
    divisionId: division.id,
    contactIds: contacts.map((c) => c.id),
    primaryLinkId: student.body.primary_guardian.link_id as string,
  };
}

const TODAY = '2026-06-30';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

let base: { store: Map<string, string>; metadata: Map<string, unknown> };
let env: TestEnv;
let fx: Fixture;
let teacher: Auth;
let otherTeacher: Auth;
let otherAdmin: Auth;
let otherAdminUser: string;
let classmate: string;
let maths: string;
let english: string;
let unused: string;
let mathsWork: string;
let englishWork: string;
let otherDivision: string;
let teacherIds: string[];
let exam: string;

beforeAll(async () => {
  env = createEnv();
  fx = await seed(env, 'EX-1', 'Anjali <b> Menon');
  const make = async (path: string, body: object, field = 'id') => {
    const res = await call(env, fx.admin, 'POST', path, body);
    expect(res.status, path).toBeLessThan(300);
    return res.body[field] as string;
  };
  const roster = (path: string, body: object) => make(`/v1/admin/roster/${path}`, body);
  maths = await roster('subjects', { name: 'Maths' });
  english = await roster('subjects', { name: 'English' });
  unused = await roster('subjects', { name: 'Hindi' });
  otherDivision = await roster(`classes/${fx.classId}/divisions`, { name: 'Z' });
  const logins: Auth[] = [];
  teacherIds = [];
  for (const name of ['anu', 'biju']) {
    const email = `${name}.ex@classsync.school`;
    teacherIds.push(await roster('teachers', { email, display_name: name, password: PASSWORD }));
    logins.push(await login(env, email, 'mobile'));
  }
  [teacher, otherTeacher] = logins as [Auth, Auth];
  const work = (teacher_id: string, subject_id: string) =>
    roster('teaching-assignments', { teacher_id, subject_id, class_id: fx.classId, division_id: fx.divisionId, starts_on: '2026-06-01' });
  mathsWork = await work(teacherIds[0]!, maths);
  englishWork = await work(teacherIds[0]!, english);
  await work(teacherIds[0]!, unused);
  classmate = await roster('students', {
    name: 'Rahul Das', admission_no: 'EX-2', class_id: fx.classId, division_id: fx.divisionId,
    primary_guardian: { linked_contact_id: fx.contactIds[1] },
  });
  const email = 'principal.ex@classsync.school';
  otherAdminUser = await make('/v1/admin/roster/admins', { email, display_name: 'Leela Nair', password: PASSWORD }, 'user_id');
  otherAdmin = await login(env, email, 'web');
  exam = await make('/v1/admin/defined-exams', { name: 'Onam exam' });
  base = { store: new Map(env.KV.store), metadata: new Map(env.KV.metadata) };
}, 30_000);

beforeEach(() => {
  const kv = createMemoryKv();
  for (const [k, v] of base.store) kv.store.set(k, v);
  for (const [k, v] of base.metadata) kv.metadata.set(k, v);
  env = createEnv('dev', kv);
  at(`${TODAY}T10:00`);
});
afterEach(() => setFeesClock(null));

describe('F37 exam timetable', () => {
  const url = () => `/v1/admin/exam-timetables/${exam}`;
  const sitting = (subject_id: string, date: string, start = '10:00', end = '12:00', note = '') => ({
    subject_id, date, start, end, note,
  });
  const save = (sittings: object[], auth = fx.admin) => call(env, auth, 'PUT', `${url()}/classes/${fx.classId}`, { sittings });

  it('shows the class its exams in order, and each teacher which are theirs', async () => {
    const saved = await save([sitting(english, '2026-07-03'), sitting(maths, '2026-07-01', '10:00', '12:30', ' Bring a compass ')]);
    expect(saved.status).toBe(200);
    const klass = saved.body.classes.find((k: { id: string }) => k.id === fx.classId);
    expect(klass.subjects.map((s: { name: string }) => s.name)).toEqual(['English', 'Hindi', 'Maths']);

    const child = (await call(env, fx.parentA, 'GET', '/v1/linked-contact/exams')).body;
    expect(child.today).toBe(TODAY);
    expect(child.data).toHaveLength(1);
    expect(child.data[0]).toMatchObject({
      name: 'Onam exam',
      rows: [
        { subject_name: 'Maths', date: '2026-07-01', start: '10:00', end: '12:30', note: 'Bring a compass' },
        { subject_name: 'English', date: '2026-07-03' },
      ],
    });
    const own = (await call(env, teacher, 'GET', '/v1/teacher/exams')).body.data[0].rows;
    expect(own.map((r: { mine: boolean }) => r.mine)).toEqual([true, true]);
    // Teaches no class.
    expect((await call(env, otherTeacher, 'GET', '/v1/teacher/exams')).body.data).toEqual([]);
  });

  it('stays until the last day is over, then goes', async () => {
    await save([sitting(maths, '2026-07-01'), sitting(english, '2026-07-03')]);
    const count = async () => (await call(env, fx.parentA, 'GET', '/v1/linked-contact/exams')).body.data.length;
    at('2026-07-03T23:59');
    expect(await count()).toBe(1);
    at('2026-07-04T00:01');
    expect(await count()).toBe(0);
  });

  it('refuses overlaps, unknown subjects and bad times', async () => {
    expect(code(await save([sitting(maths, '2026-07-01'), sitting(english, '2026-07-01', '11:59', '13:00')]))).toBe('OVERLAP');
    expect((await save([sitting(maths, '2026-07-01'), sitting(english, '2026-07-01', '12:00', '13:00')])).status).toBe(200);
    expect(code(await save([sitting('sub_nope', '2026-07-01')]))).toBe('BAD_SUBJECT');
    for (const bad of [
      sitting(maths, '2026-02-30'),
      sitting(maths, '2026-07-01', '12:00', '12:00'),
      sitting(maths, '2026-07-01', '25:00', '26:00'),
    ]) {
      expect((await save([bad])).status).toBe(422);
    }
    expect((await call(env, fx.admin, 'GET', '/v1/admin/exam-timetables/nope')).status).toBe(404);
    expect((await save([], teacher)).status).toBe(403);
  });

  it('goes when the exam is deleted', async () => {
    await save([sitting(maths, '2026-07-01')]);
    expect((await call(env, fx.admin, 'DELETE', `/v1/admin/defined-exams/${exam}`)).status).toBeLessThan(300);
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('exam-timetable:'))).toEqual([]);
  });
});

describe('F37 report cards', () => {
  const url = () => `/v1/admin/report-cards/${exam}/${fx.divisionId}`;
  const SETTINGS = '/v1/admin/report-cards/settings';
  const mark = (work: string, student_id: string, score: number | null, extra: object = {}) =>
    env.KV.store.set(
      marksEntryKey(work, student_id, exam),
      JSON.stringify({
        student_id, assignment_id: work, score, feedback: null, status: 'published',
        published_at: '2026-06-20T05:00:00Z', updated_at: '2026-06-20T05:00:00Z', defined_exam_id: exam, ...extra,
      }),
    );
  const prepare = () => call(env, fx.admin, 'POST', `${url()}/prepare`);
  const decide = (action: string, prepared_at: string, auth = otherAdmin) =>
    call(env, auth, 'POST', `${url()}/${action}`, { prepared_at });
  const parentCards = async (auth = fx.parentA) =>
    (await call(env, auth, 'GET', '/v1/linked-contact/report-cards')).body.data;
  const parentPrint = (auth = fx.parentA, lang = 'en') =>
    call(env, auth, 'GET', `/v1/linked-contact/report-cards/${exam}/${fx.divisionId}/print?lang=${lang}`);
  const setPrincipal = (auth: Auth, principal_user_id: string | null) =>
    call(env, auth, 'PUT', SETTINGS, { school_name: 'St. Mary & Sons School', address: 'Kochi', principal_user_id });

  /** Anjali has both marks; Rahul has no English mark. */
  function marks() {
    mark(mathsWork, fx.studentId, 87.5, { feedback: 'Good work' });
    mark(englishWork, fx.studentId, 70);
    mark(mathsWork, classmate, 40);
    mark(englishWork, classmate, 55, { status: 'draft', published_at: null });
  }

  it('adds up published marks and attendance, leaving out what is missing', async () => {
    marks();
    ['2026-06-10', '2026-06-11', '2026-06-12'].forEach((date, i) =>
      env.KV.store.set(
        `attendance:mark:${fx.divisionId}:${date}:${fx.studentId}`,
        JSON.stringify({ status: i ? 'present' : 'absent' }),
      ),
    );
    const res = await prepare();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'draft', class_label: 'Class EX-1 A', exam_name: 'Onam exam' });
    const [anjali, rahul] = res.body.cards;
    expect(anjali).toMatchObject({
      student_id: fx.studentId, total: 157.5, out_of: 200, percent: 78.8,
      attendance: { present: 2, marked: 3, percent: 67 },
    });
    // Hindi was not part of this exam.
    expect(anjali.subjects.map((s: { subject_name: string }) => s.subject_name)).toEqual(['English', 'Maths']);
    expect(rahul).toMatchObject({ total: 40, out_of: 100, percent: 40, attendance: null });
    expect(rahul.subjects[0]).toMatchObject({ subject_name: 'English', score: null });
    const list = (await call(env, fx.admin, 'GET', `/v1/admin/report-cards/${exam}`)).body.data;
    expect(list.find((r: { division_id: string }) => r.division_id === fx.divisionId)).toMatchObject({
      status: 'draft', cards: 2, incomplete: 1,
    });
    expect(list.find((r: { division_id: string }) => r.division_id === otherDivision).status).toBe('none');
  });

  it('needs published marks', async () => {
    expect(code(await prepare())).toBe('NO_MARKS');
  });

  it('keeps marks given before a handover', async () => {
    marks();
    const moved = await call(env, fx.admin, 'POST', `/v1/admin/roster/teachers/${teacherIds[0]}/handover`, {
      to_teacher_id: teacherIds[1],
    });
    expect(moved.status).toBe(200);
    expect((await prepare()).body.cards[0].total).toBe(157.5);
  });

  it('parents see a card only after the principal approves, and not after it is withdrawn', async () => {
    marks();
    expect((await setPrincipal(fx.admin, otherAdminUser)).status).toBe(200);
    const { prepared_at } = (await prepare()).body;
    expect(await parentCards()).toEqual([]);
    expect((await parentPrint()).status).toBe(404);
    expect(code(await decide('approve', prepared_at, fx.admin))).toBe('NOT_PRINCIPAL');
    expect((await decide('approve', prepared_at, teacher)).status).toBe(403);

    const approved = await decide('approve', prepared_at);
    expect(approved.body).toMatchObject({ status: 'approved', approved_by_name: 'Leela Nair' });
    const cards = await parentCards();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ exam_id: exam, division_id: fx.divisionId, student_id: fx.studentId, percent: 78.8 });

    // A later correction does not change an approved card.
    mark(mathsWork, fx.studentId, 10);
    expect(code(await prepare())).toBe('APPROVED');
    expect((await parentCards())[0].total).toBe(157.5);

    expect(code(await decide('withdraw', prepared_at, fx.admin))).toBe('NOT_PRINCIPAL');
    expect((await decide('withdraw', prepared_at)).body.status).toBe('draft');
    expect(await parentCards()).toEqual([]);
    expect((await prepare()).body.cards[0].total).toBe(80);
  });

  it('does not approve cards the principal has not seen', async () => {
    marks();
    await setPrincipal(fx.admin, otherAdminUser);
    await prepare();
    expect(code(await decide('approve', '2026-01-01T00:00:00.000Z'))).toBe('CHANGED');
  });

  it('nobody can approve without a principal, and only the principal passes the role on', async () => {
    marks();
    const { prepared_at } = (await prepare()).body;
    expect(code(await decide('approve', prepared_at))).toBe('NOT_PRINCIPAL');
    expect(code(await setPrincipal(fx.admin, 'usr_nobody'))).toBe('BAD_PRINCIPAL');
    expect((await setPrincipal(fx.admin, otherAdminUser)).body.is_principal).toBe(false);
    expect((await call(env, otherAdmin, 'GET', SETTINGS)).body.is_principal).toBe(true);
    expect(code(await setPrincipal(fx.admin, 'usr_seed_admin'))).toBe('NOT_PRINCIPAL');
    expect(code(await setPrincipal(fx.admin, null))).toBe('NOT_PRINCIPAL');
    expect((await setPrincipal(otherAdmin, 'usr_seed_admin')).status).toBe(200);
    expect(code(await decide('approve', prepared_at))).toBe('NOT_PRINCIPAL');
  });

  it('a switched-off principal account frees the role', async () => {
    await setPrincipal(fx.admin, otherAdminUser);
    const { items } = (await call(env, fx.admin, 'GET', '/v1/admin/roster/admins')).body;
    const row = items.find((a: { user_id: string }) => a.user_id === otherAdminUser);
    await call(env, fx.admin, 'POST', `/v1/admin/roster/admins/${row.id}/deactivate`);
    expect((await call(env, fx.admin, 'GET', SETTINGS)).body.principal_user_id).toBeNull();
    expect((await setPrincipal(fx.admin, 'usr_seed_admin')).body.is_principal).toBe(true);
  });

  it('prints the card with escaped names, in both languages, and marks a draft', async () => {
    marks();
    await setPrincipal(fx.admin, otherAdminUser);
    const { prepared_at } = (await prepare()).body;
    const draft = (await call(env, fx.admin, 'GET', `${url()}/print`)).body.html as string;
    expect(draft).toContain('Draft, not approved');
    expect(draft.match(/<article>/g)).toHaveLength(2);
    expect(draft).toContain('Anjali &lt;b&gt; Menon');
    expect(draft).not.toContain('<b>');
    expect(draft).toContain('St. Mary &amp; Sons School');

    await decide('approve', prepared_at);
    const html = (await parentPrint()).body.html as string;
    expect(html).not.toContain('Draft');
    expect(html).not.toContain('Rahul');
    expect(html).toContain('<strong>Leela Nair</strong>');
    expect(html).toContain('Good work');
    expect((await parentPrint(fx.parentA, 'ml')).body.html).toContain('പ്രോഗ്രസ് റിപ്പോർട്ട്');
  });

  it('closes with the child\'s access', async () => {
    marks();
    await setPrincipal(fx.admin, otherAdminUser);
    await decide('approve', (await prepare()).body.prepared_at);
    const key = `roster:student:${fx.studentId}`;
    env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), frozen: true }));
    expect((await call(env, fx.parentA, 'GET', '/v1/linked-contact/report-cards')).status).toBe(403);
    expect((await parentPrint()).status).toBe(403);
  });
});
