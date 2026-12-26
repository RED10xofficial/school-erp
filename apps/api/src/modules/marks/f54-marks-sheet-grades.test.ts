import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setMovedSchoolYear } from '../../lib/school-year';
import { readXlsx, writeXlsx, type XlsxCell } from '../../lib/xlsx';
import { setFeesClock } from '../fees/fees-store';
import { marksEntryKey } from './marks-entry-keys';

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
let principal: Auth;
let classmate: string;
let work: string;
let exam: string;

beforeAll(async () => {
  at(`${TODAY}T10:00`);
  env = createEnv();
  fx = await seed(env, 'SH-1');
  const make = async (path: string, body: object, field = 'id') => {
    const res = await call(env, fx.admin, 'POST', path, body);
    expect(res.status, path).toBeLessThan(300);
    return res.body[field] as string;
  };
  const roster = (path: string, body: object) => make(`/v1/admin/roster/${path}`, body);
  const maths = await roster('subjects', { name: 'Maths' });
  const teacherIds: string[] = [];
  const logins: Auth[] = [];
  for (const name of ['anu', 'biju']) {
    const email = `${name}.sh@classsync.school`;
    teacherIds.push(await roster('teachers', { email, display_name: name, password: PASSWORD }));
    logins.push(await login(env, email, 'mobile'));
  }
  [teacher, otherTeacher] = logins as [Auth, Auth];
  const place = { class_id: fx.classId, division_id: fx.divisionId };
  work = await roster('teaching-assignments', { teacher_id: teacherIds[0], subject_id: maths, ...place, starts_on: '2026-06-01' });
  await roster('class-teachers', { teacher_id: teacherIds[0], ...place });
  classmate = await roster('students', {
    name: 'Rahul Das', admission_no: 'SH-2', ...place, primary_guardian: { linked_contact_id: fx.contactIds[1] },
  });
  const email = 'principal.sh@classsync.school';
  const user = await make('/v1/admin/roster/admins', { email, display_name: 'Leela Nair', password: PASSWORD }, 'user_id');
  principal = await login(env, email, 'web');
  await call(env, fx.admin, 'PUT', '/v1/admin/report-cards/settings', { school_name: '', address: '', principal_user_id: user });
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

const sheetUrl = (scope = exam) => `/v1/teacher/marks/assignments/${work}/sheet?defined_exam_id=${scope}`;
const TITLE = 'Class SH-1 A · Maths · Onam exam';
const HEADING = ['Admission number', 'Name', 'Marks', 'Remark'];
const file = (rows: XlsxCell[][], heading = HEADING, title = TITLE) =>
  writeXlsx([[title], ['A hint'], heading, ...rows], { widths: [10], boldRows: [] });

async function check(bytes: Uint8Array, auth = teacher, url = sheetUrl()) {
  const res = await app.request(
    url.replace('/sheet?', '/sheet/check?'),
    { method: 'POST', headers: auth, body: bytes as Uint8Array<ArrayBuffer> },
    env,
  );
  return { status: res.status, body: (await res.json()) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
const save = (rows: object[], auth = teacher, url = sheetUrl()) => call(env, auth, 'PUT', url, { rows });
const row = (student_id: string, score: number | null, feedback: string | null = null) => ({ student_id, score, feedback });
const stored = (studentId: string) => JSON.parse(env.KV.store.get(marksEntryKey(work, studentId, exam)) ?? 'null');

/** Made with another program: compressed, with shared strings, a hidden first sheet and columns in another order. */
const FOREIGN = Uint8Array.from(
  atob(
      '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',
  ),
  (c) => c.charCodeAt(0),
);

describe('F54 marks by spreadsheet', () => {
  it('gives the class list with the marks so far', async () => {
    await save([row(fx.studentId, 61.5, '=1+1 "ok" & <b>')]);
    const res = await app.request(`${sheetUrl()}&lang=ml`, { headers: teacher }, env);
    expect(res.status).toBe(200);
    const rows = await readXlsx(new Uint8Array(await res.arrayBuffer()));
    expect(rows!.map((r) => r.row)).toEqual([1, 2, 3, 4, 5]);
    expect(rows![0]!.cells).toEqual([TITLE]);
    expect(rows![2]!.cells[0]).toBe('അഡ്മിഷൻ നമ്പർ');
    expect(rows![3]!.cells).toEqual(['SH-1', 'Anjali Menon', '61.5', '=1+1 "ok" & <b>']);
    expect(rows![4]!.cells).toEqual(['SH-2', 'Rahul Das']);
    // The same file sent back changes nothing.
    const again = await check(new Uint8Array(await (await app.request(`${sheetUrl()}&lang=ml`, { headers: teacher }, env)).arrayBuffer()));
    expect(again.body).toMatchObject({ problems: [], changes: [], unchanged: 2, other_sheet: null, without_mark: ['Rahul Das'] });
  });

  it('reads a file made by another program, and saves nothing before the teacher agrees', async () => {
    const { status, body } = await check(FOREIGN);
    expect(status).toBe(200);
    expect(body).toMatchObject({ problems: [], other_sheet: null, without_mark: [] });
    expect(body.changes).toMatchObject([
      { student_id: fx.studentId, score: 45.1, feedback: 'Good & <neat> work', old_score: null, published: false },
      { student_id: classmate, score: null, score_changed: true },
    ]);
    expect(stored(fx.studentId)).toBeNull();

    expect((await save(body.changes)).body).toEqual({ saved: 2 });
    expect(stored(fx.studentId)).toMatchObject({ score: 45.1, status: 'draft' });
    expect(stored(classmate)).toMatchObject({ score: null, status: 'draft' });
    expect([...env.KV.store.values()].some((v) => v.includes('marks.sheet'))).toBe(true);
  });

  it('names each row that is wrong', async () => {
    const long = 'x'.repeat(501);
    const { body } = await check(
      file([
        ['SH-1', '', '100.5'],
        ['SH-9', 'Somebody Else', 50],
        ['', 'No number', 40],
        ['SH-2', '', 40],
        [' sh-2', '', 41],
      ]),
    );
    expect(body.changes).toEqual([]);
    expect(body.problems).toEqual([
      { row: 4, name: 'Anjali Menon', error: 'BAD_MARK' },
      { row: 5, name: 'Somebody Else', error: 'NOT_IN_CLASS' },
      { row: 6, name: 'No number', error: 'NO_ADMISSION' },
      { row: 7, name: 'Rahul Das', error: 'DUPLICATE' },
      { row: 8, name: 'Rahul Das', error: 'DUPLICATE' },
    ]);
    for (const bad of ['-1', 'forty', '45/50', '12.345', '1e3']) {
      expect((await check(file([['SH-1', '', bad]]))).body.problems, bad).toHaveLength(1);
    }
    expect((await check(file([['SH-1', '', 5, long]]))).body.problems[0].error).toBe('LONG_REMARK');
    expect((await check(file([['SH-1', '', '45,5']]))).body.changes[0].score).toBe(45.5);
  });

  it('an empty cell keeps what is there, and a published mark is pointed out', async () => {
    await save([row(fx.studentId, 70, 'Good')]);
    await call(env, teacher, 'POST', `/v1/teacher/marks/assignments/${work}/publish`, { defined_exam_id: exam });
    const only = (await check(file([['SH-1', '', '', 'Very good']]))).body.changes[0];
    expect(only).toMatchObject({ score: 70, feedback: 'Very good', score_changed: false, published: true });
    const mark = (await check(file([['SH-1', '', 72]]))).body.changes[0];
    expect(mark).toMatchObject({ score: 72, feedback: 'Good', old_score: 70, score_changed: true, published: true });
    await save([mark]);
    expect(stored(fx.studentId)).toMatchObject({ score: 72, status: 'published' });
  });

  it('the list of classes counts exam marks, drafts and published', async () => {
    const counts = async () =>
      (await call(env, teacher, 'GET', '/v1/teacher/marks/assignments')).body.data.find(
        (a: { assignment_id: string }) => a.assignment_id === work,
      );
    expect(await counts()).toMatchObject({ class_label: 'Class SH-1 A', draft_count: 0, published_count: 0 });
    await save([row(fx.studentId, 70, null), row(classmate, 60, null)]);
    expect(await counts()).toMatchObject({ draft_count: 2, published_count: 0 });
    await call(env, teacher, 'POST', `/v1/teacher/marks/assignments/${work}/publish`, { defined_exam_id: exam });
    expect(await counts()).toMatchObject({ draft_count: 0, published_count: 2 });
    // Marks saved before the status was kept on the key.
    env.KV.metadata.clear();
    expect(await counts()).toMatchObject({ draft_count: 0, published_count: 2 });
  });

  it('warns when the file is of another class, subject or exam', async () => {
    const other = 'Class SH-1 A · English · Onam exam';
    expect((await check(file([['SH-1', '', 5]], HEADING, other))).body.other_sheet).toBe(other);
    expect((await check(file([['SH-1', '', 5]]), teacher, sheetUrl('adhoc'))).body.other_sheet).toBe(TITLE);
  });

  it('refuses files it cannot read', async () => {
    const good = file([['SH-1', '', 5]]);
    expect(code(await check(new TextEncoder().encode('Admission number,Marks')))).toBe('BAD_FILE');
    expect(code(await check(good.slice(0, 400)))).toBe('BAD_FILE');
    expect(code(await check(FOREIGN.map((b, i) => (i > 60 && i < 900 ? b ^ 0x55 : b))))).toBe('BAD_FILE');
    expect(code(await check(file([['SH-1', '', 5]], ['Name', 'Marks'])))).toBe('NO_COLUMNS');
    expect(code(await check(file([])))).toBe('EMPTY');
    expect(code(await check(file(Array.from({ length: 201 }, (_, i) => [`N-${i}`, '', 5]))))).toBe('TOO_MANY_ROWS');
    expect((await check(new Uint8Array(2 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it('is only for the teacher of the subject and children of the class', async () => {
    expect((await check(file([['SH-1', '', 5]]), otherTeacher)).status).toBe(403);
    expect((await save([row(fx.studentId, 5)], otherTeacher)).status).toBe(403);
    expect((await app.request(sheetUrl(), { headers: fx.parentA }, env)).status).toBe(403);
    expect((await check(file([['SH-1', '', 5]]), teacher, sheetUrl('nope'))).status).toBe(404);
    // One unknown child: the whole list is refused.
    expect(code(await save([row(fx.studentId, 5), row('stu_other', 5)]))).toBe('NOT_IN_CLASS');
    expect(stored(fx.studentId)).toBeNull();
    for (const bad of [[row(fx.studentId, 101)], [], [row(fx.studentId, 1), row(fx.studentId, 2)]]) {
      expect((await save(bad)).status).toBe(422);
    }
  });
});

describe('F54 grades beyond exams', () => {
  const SETTINGS = '/v1/admin/other-grades/settings';
  const grades = () => `/v1/teacher/other-grades/${exam}`;
  const setAreas = (areas: { id: string | null; name: string }[], scale = 'A-C') =>
    call(env, fx.admin, 'PUT', SETTINGS, { areas, scale });
  const grade = (students: object[], auth = teacher) => call(env, auth, 'PUT', grades(), { students });
  const cards = `/v1/admin/report-cards/`;

  it('the office names the areas and the class teacher grades the class', async () => {
    expect((await call(env, fx.admin, 'GET', SETTINGS)).body).toEqual({ areas: [], scale: 'A-E' });
    const { areas } = (await setAreas([{ id: null, name: ' Art ' }, { id: null, name: 'Sports' }])).body;
    expect(areas.map((a: { name: string }) => a.name)).toEqual(['Art', 'Sports']);
    const [art, sports] = areas.map((a: { id: string }) => a.id);

    const view = (await call(env, teacher, 'GET', grades())).body;
    expect(view).toMatchObject({ class_label: 'Class SH-1 A', letters: ['A', 'B', 'C'], report_status: 'none' });
    expect(view.students.map((s: { name: string }) => s.name)).toEqual(['Anjali Menon', 'Rahul Das']);

    await grade([{ student_id: fx.studentId, grades: { [art]: 'A', [sports]: 'B' } }]);
    const after = await grade([{ student_id: fx.studentId, grades: { [art]: null } }]);
    expect(after.body.students[0].grades).toEqual({ [sports]: 'B' });

    // Renamed: the grade stays. Removed: it is no longer shown.
    await setAreas([{ id: sports, name: 'Games' }]);
    expect((await call(env, teacher, 'GET', grades())).body.students[0].grades).toEqual({ [sports]: 'B' });
    await setAreas([]);
    expect((await call(env, teacher, 'GET', grades())).body.students[0].grades).toEqual({});
  });

  it('refuses wrong settings, letters and people', async () => {
    expect(code(await setAreas([{ id: null, name: 'Art' }, { id: null, name: 'art' }]))).toBe('DUPLICATE_AREA');
    expect(code(await setAreas([{ id: 'area_x', name: 'Art' }]))).toBe('CHANGED');
    expect((await setAreas([{ id: null, name: ' ' }])).status).toBe(422);
    expect((await setAreas([], 'A-Z')).status).toBe(422);
    const art = (await setAreas([{ id: null, name: 'Art' }])).body.areas[0].id;
    const one = (letter: string, student_id = fx.studentId, area = art) => [{ student_id, grades: { [area]: letter } }];
    for (const bad of [one('D'), one('A', 'stu_other'), one('A', fx.studentId, 'area_x')]) {
      expect(code(await grade(bad))).toBe('CHANGED');
    }
    expect(code(await grade(one('A'), otherTeacher))).toBe('NOT_CLASS_TEACHER');
    expect((await grade(one('A'), fx.parentA)).status).toBe(403);
    expect((await call(env, teacher, 'GET', '/v1/teacher/other-grades/nope')).status).toBe(404);
    expect((await call(env, teacher, 'PUT', SETTINGS, { areas: [], scale: 'A-C' })).status).toBe(403);
  });

  it('parents see the grades on the approved report card only', async () => {
    const areas = (await setAreas([{ id: null, name: 'Art <&>' }, { id: null, name: 'Sports' }, { id: null, name: 'Unused' }])).body.areas;
    await grade([
      { student_id: fx.studentId, grades: { [areas[0].id]: 'A' } },
      { student_id: classmate, grades: { [areas[1].id]: 'C' } },
    ]);
    await save([row(fx.studentId, 80), row(classmate, 60)]);
    await call(env, teacher, 'POST', `/v1/teacher/marks/assignments/${work}/publish`, { defined_exam_id: exam });
    const prepared = (await call(env, fx.admin, 'POST', `${cards}${exam}/${fx.divisionId}/prepare`)).body;
    expect(prepared.cards[0].grades).toEqual([
      { area_id: areas[0].id, name: 'Art <&>', grade: 'A' },
      { area_id: areas[1].id, name: 'Sports', grade: null },
    ]);
    const mine = async () => (await call(env, fx.parentA, 'GET', '/v1/linked-contact/report-cards')).body.data;
    expect(await mine()).toEqual([]);
    await call(env, principal, 'POST', `${cards}${exam}/${fx.divisionId}/approve`, { prepared_at: prepared.prepared_at });
    expect((await mine())[0].grades[0].grade).toBe('A');
    expect((await call(env, teacher, 'GET', grades())).body.report_status).toBe('approved');
    const { html } = (await call(env, fx.parentA, 'GET', `/v1/linked-contact/report-cards/${exam}/${fx.divisionId}/print`)).body;
    expect(html).toContain('<td>Art &lt;&amp;&gt;</td><td>A</td>');
    expect(html).toContain('<td>Sports</td><td>–</td>');
  });

  it('a card without grades has no such part, and grades go with the exam', async () => {
    const art = (await setAreas([{ id: null, name: 'Art' }])).body.areas[0].id;
    await save([row(fx.studentId, 80)]);
    await grade([{ student_id: fx.studentId, grades: { [art]: 'A' } }]);
    await call(env, fx.admin, 'DELETE', `/v1/admin/defined-exams/${exam}`);
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('other-grades:exam:'))).toEqual([]);
  });
});

describe('exam marks on the home pages', () => {
  const publish = (id: string | null, day = TODAY, assignment = work) => {
    vi.setSystemTime(new Date(`${day}T10:00:00+05:30`));
    return call(env, teacher, 'POST', `/v1/teacher/marks/assignments/${assignment}/publish`, { defined_exam_id: id });
  };
  const get = async (auth: Auth, path: string) => (await call(env, auth, 'GET', path)).body;
  const home = () => get(fx.parentA, '/v1/linked-contact/dashboard');
  const list = async () => (await get(fx.parentA, '/v1/linked-contact/marks')).subjects;
  const dashboard = () => get(teacher, '/v1/teacher/dashboard');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00+05:30`) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Nothing of the exam may be seen. */
  async function expectNoMarks() {
    const parent = await home();
    expect(parent).toMatchObject({ briefing: { latest_exam: null }, subject_performance: [], recent_tests: [], rank: { tier: null } });
    expect(parent.stats[0]).toMatchObject({ id: 'marks', value: '—' });
    const [subject] = await list();
    expect(subject).toEqual({ subject_id: subject.subject_id, subject_name: 'Maths', status: 'not_published' });
    expect((await call(env, fx.parentA, 'GET', `/v1/linked-contact/marks/${subject.subject_id}`)).status).toBe(403);
    expect(await dashboard()).toMatchObject({ subject_performance: [], recent_assessments: [] });
  }
  const attention = async () =>
    (await dashboard()).students_attention.filter((s: { issue: string }) => s.issue !== 'attendance_concern');

  it('shows a published exam mark to the family and the teacher, and no draft', async () => {
    await save([row(fx.studentId, 80, 'Good'), row(classmate, 60)]);
    await expectNoMarks();
    expect(await attention()).toEqual([]);

    await publish(exam);
    // The second time without what is kept on the key, as for older marks.
    for (const again of [false, true]) {
      if (again) env.KV.metadata.clear();
      const parent = await home();
      expect(parent).toMatchObject({
        briefing: { latest_exam: { total: 80 } },
        subject_performance: [{ label: 'Maths', value: 80 }],
        recent_tests: [{ value: 80 }],
      });
      expect(parent.stats[0].value).toBe('80%');
      const [subject] = await list();
      expect(subject).toMatchObject({ status: 'published', score: 80 });
      expect(await get(fx.parentA, `/v1/linked-contact/marks/${subject.subject_id}`)).toMatchObject({ score: 80, feedback: 'Good' });
      expect(await dashboard()).toMatchObject({
        subject_performance: [{ label: 'Maths', value: 70 }],
        recent_assessments: [{ value: 70 }],
      });
      expect(await attention()).toEqual([
        { student_id: classmate, display_name: 'Rahul Das', subject_name: 'Maths', issue: 'low_performance' },
      ]);
    }
  });

  it('the newest published mark counts, and a later draft does not', async () => {
    await save([row(fx.studentId, 80), row(classmate, 60)]);
    await publish(exam);
    const adhoc = sheetUrl('adhoc');
    await save([row(fx.studentId, 90), row(classmate, 100)], teacher, adhoc);
    expect((await list())[0].score).toBe(80);
    await publish(null, '2026-07-02');
    expect((await list())[0].score).toBe(90);
    expect(await home()).toMatchObject({ briefing: { latest_exam: { total: 90 } }, recent_tests: [{ value: 90 }, { value: 80 }] });
    expect(await dashboard()).toMatchObject({
      subject_performance: [{ value: 95 }],
      recent_assessments: [{ value: 95 }, { value: 70 }],
    });
  });

  it('adds up the subjects of one exam that were published on different days', async () => {
    const teacherId = JSON.parse([...env.KV.store].find(([k]) => k === `roster:teaching:${work}`)?.[1] ?? '{}').teacher_id;
    const post = async (path: string, body: object) => (await call(env, fx.admin, 'POST', `/v1/admin/roster/${path}`, body)).body.id;
    const physics = await post('subjects', { name: 'Physics' });
    const second = await post('teaching-assignments', {
      teacher_id: teacherId, subject_id: physics, class_id: fx.classId, division_id: fx.divisionId, starts_on: '2026-06-01',
    });
    await save([row(fx.studentId, 80)]);
    await save([row(fx.studentId, 50)], teacher, sheetUrl().replace(work, second));
    await publish(exam);
    await publish(exam, '2026-07-02', second);
    expect((await home()).briefing.latest_exam.total).toBe(130);
  });

  it('leaves out an exam of a school year that is over', async () => {
    await save([row(fx.studentId, 80), row(classmate, 60)]);
    await publish(exam);
    await setMovedSchoolYear(env.KV as unknown as KVNamespace, '2027-28');
    await expectNoMarks();
  });
});
