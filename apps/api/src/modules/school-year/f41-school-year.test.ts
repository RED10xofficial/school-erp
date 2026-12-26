import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';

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


const BASE = '/v1/admin/school-year';
/** The last weeks of 2026-27, 11:30 in India. */
const at = (day: string) => setFeesClock(() => Date.parse(`${day}T06:00:00Z`));
const YEAR = '2027-28';

type Person = { id: string; auth: Auth };
type Child = { id: string; parent: Auth; link: string; contact: string };

describe('F41 moving to a new school year', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let admin: Auth;
  const cls: Record<'8' | '9' | '10', { id: string; a: string }> = {} as never;
  /** Class teacher and maths teacher of 8 A. */
  let anu: Person;
  /** Class teacher and maths teacher of 9 A. */
  let biju: Person;
  let chitra: Person;
  let asha: Child; // 8 A
  let babu: Child; // 8 A
  let cini: Child; // 9 A
  let dilu: Child; // 10 A
  let teach8: string;
  let teach9: string;
  let maths: string;

  const make = async (path: string, body: object) => {
    const res = await call(env, admin, 'POST', `/v1/admin/roster/${path}`, body);
    expect(res.status, path).toBe(201);
    return res.body;
  };
  const code = (res: { body: { error?: { code: string } } | null }) => res.body?.error?.code;
  const view = async () => (await call(env, admin, 'GET', BASE)).body;
  const plan = async (over: object = {}) => {
    const { choices } = await view();
    const body = { to_year: YEAR, ...choices, classes: { ...choices.classes, [cls['10'].a]: 'leave' }, ...over };
    return call(env, admin, 'PUT', `${BASE}/plan`, body);
  };
  const preview = async () => (await call(env, admin, 'GET', `${BASE}/preview`)).body;
  const start = async () => {
    const { moving, leaving, staying } = await preview();
    return call(env, admin, 'POST', `${BASE}/start`, { moving, leaving, staying });
  };
  const run = async () => {
    for (let i = 0; i < 20; i += 1) {
      const res = await call(env, admin, 'POST', `${BASE}/continue`);
      expect(res.status).toBe(200);
      if (res.body.status !== 'moving' && res.body.status !== 'undoing') return res.body.status as string;
    }
    throw new Error('does not end');
  };
  const move = async (over: object = {}) => {
    expect((await plan(over)).status).toBe(200);
    expect((await start()).status).toBe(200);
    expect(await run()).toBe('done');
  };
  const student = (id: string) => JSON.parse(env.KV.store.get(`roster:student:${id}`)!);
  const profile = async (id: string) => (await call(env, admin, 'GET', `/v1/admin/roster/students/${id}/profile`)).body.student;
  const mark = (who: Person, date: string, marks: Record<string, string>) =>
    call(env, who.auth, 'PUT', '/v1/teacher/attendance', {
      date,
      marks: Object.entries(marks).map(([student_id, status]) => ({ student_id, status })),
    });
  const month = async (child: Child, value: string) =>
    ((await call(env, child.parent, 'GET', `/v1/linked-contact/attendance?month=${value}`)).body.items ?? []) as { date: string; status: string }[];
  const statusOn = async (child: Child, date: string) => (await month(child, date.slice(0, 7))).find((d) => d.date === date)?.status;
  const exam = async (name: string) => (await call(env, admin, 'POST', '/v1/admin/defined-exams', { name })).body as { id: string; school_year: string };
  const publish = async (who: Person, assignment: string, examId: string, scores: Record<string, number>) => {
    for (const [id, score] of Object.entries(scores)) {
      const res = await call(env, who.auth, 'PUT', `/v1/teacher/marks/assignments/${assignment}/entries/${id}`, { score, defined_exam_id: examId });
      if (res.status !== 200) return res;
    }
    return call(env, who.auth, 'POST', `/v1/teacher/marks/assignments/${assignment}/publish`, { defined_exam_id: examId });
  };
  const examMarks = async (child: Child, examId: string) =>
    (await call(env, child.parent, 'GET', `/v1/linked-contact/marks/exams?detail_exam_id=${examId}`)).body.detail.subjects as { status: string; score?: number }[];

  beforeAll(async () => {
    at('2027-03-10');
    env = createEnv();
    admin = await login(env, 'admin@classsync.school', 'web');
    const teacher = async (name: string): Promise<Person> => {
      const email = `${name}.sy@classsync.school`;
      const { id } = await make('teachers', { email, display_name: name, password: PASSWORD });
      const auth = await login(env, email, 'mobile');
      await call(env, auth, 'POST', '/v1/mode', { mode: 'Teacher' });
      return { id, auth };
    };
    [anu, biju, chitra] = [await teacher('Anu'), await teacher('Biju'), await teacher('Chitra')];
    maths = (await make('subjects', { name: 'SY Maths' })).id;
    for (const grade of ['8', '9', '10'] as const) {
      const { id } = await make('classes', { name: `Class ${grade}`, grade });
      cls[grade] = { id, a: (await make(`classes/${id}/divisions`, { name: 'A' })).id };
    }
    const assign = async (who: Person, grade: '8' | '9') => {
      const place = { teacher_id: who.id, class_id: cls[grade].id, division_id: cls[grade].a };
      await make('class-teachers', place);
      return (await make('teaching-assignments', { ...place, subject_id: maths, starts_on: '2026-06-01' })).id as string;
    };
    teach8 = await assign(anu, '8');
    teach9 = await assign(biju, '9');
    const child = async (name: string, grade: '8' | '9' | '10'): Promise<Child> => {
      const email = `${name}.sy.parent@classsync.school`;
      const contact = await make('linked-contacts', { email, display_name: `Parent of ${name}`, password: PASSWORD });
      const row = await make('students', {
        name, admission_no: `SY-${name}`, class_id: cls[grade].id, division_id: cls[grade].a, primary_guardian: { linked_contact_id: contact.id },
      });
      // Admission is stamped with the real day; these tests look at days before and after it.
      env.KV.store.set(`roster:student:${row.id}`, JSON.stringify({ ...student(row.id), admitted_on: '2026-06-01' }));
      const parent = await login(env, email, 'mobile');
      await call(env, parent, 'POST', '/v1/mode', { mode: 'LinkedContact' });
      expect((await call(env, parent, 'PUT', '/v1/me/active-child', { student_id: row.id })).status).toBe(200);
      return { id: row.id, parent, link: row.primary_guardian.link_id, contact: contact.id };
    };
    [asha, babu] = [await child('Asha', '8'), await child('Babu', '8')];
    [cini, dilu] = [await child('Cini', '9'), await child('Dilu', '10')];
    base = new Map(env.KV.store);
  }, 60_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at('2027-03-31');
  });
  afterEach(() => setFeesClock(null));

  it('suggests the next class, and a plan changes nothing', async () => {
    const before = await view();
    expect(before).toMatchObject({ from_year: '2026-27', to_year: YEAR, status: 'draft', saved: false });
    expect(before.choices.classes).toEqual({ [cls['8'].a]: cls['9'].a, [cls['9'].a]: cls['10'].a });
    // Nothing follows Class 10, so the office has to say what happens.
    expect((await preview()).problems).toEqual([{ code: 'NO_CHOICE', names: expect.arrayContaining(['Class 10 A']) }]);
    expect(code(await start())).toBe('PROBLEMS');

    expect((await plan({ students: { [babu.id]: cls['8'].a } })).status).toBe(200);
    expect(await preview()).toMatchObject({
      moving: 2, staying: 1, leaving: 1, problems: [],
      classes: [
        { label: 'Class 8 A', now: 2, after: 1 },
        { label: 'Class 9 A', now: 1, after: 1 },
        { label: 'Class 10 A', now: 1, after: 1 },
      ],
    });
    expect((await view()).saved).toBe(true);
    expect((await profile(asha.id)).class_label).toBe('Class 8 · A');
    expect(code(await call(env, admin, 'POST', `${BASE}/start`, { moving: 3, leaving: 1, staying: 0 }))).toBe('CHANGED');
    expect(code(await call(env, admin, 'POST', `${BASE}/continue`))).toBe('CLOSED');
    for (const who of [anu.auth, asha.parent]) expect((await call(env, who, 'GET', BASE)).status).toBe(403);
  });

  it('suggests nothing for a class whose name and grade disagree', async () => {
    const { id } = await make('classes', { name: 'Class 9 Extra', grade: '7' });
    const division = (await make(`classes/${id}/divisions`, { name: 'A' })).id;
    const { classes } = (await view()).choices;
    expect(classes[division]).toBeUndefined();
    expect(classes[cls['8'].a]).toBe(cls['9'].a);
  });

  it('refuses a teacher with two classes, a teacher who left and a class that is gone', async () => {
    await plan({ class_teachers: { [cls['8'].a]: biju.id }, students: { [asha.id]: 'div_gone' }, subject_teachers: { [teach8]: 'tch_gone' } });
    const { problems } = await preview();
    expect(problems.map((p: { code: string }) => p.code)).toEqual(['CLASS_GONE', 'TEACHER_GONE', 'TWO_CLASSES']);
    expect(problems[2].names).toEqual(['Biju']);
    expect((await call(env, admin, 'PUT', `${BASE}/plan`, { to_year: YEAR, classes: 'x' })).status).toBe(422);
    expect(code(await plan({ to_year: '2030-31' }))).toBe('CLOSED');
  });

  it('moves, keeps back and ends access, and old records stay with the class of their day', async () => {
    expect((await mark(anu, '2027-03-30', { [asha.id]: 'absent', [babu.id]: 'present' })).status).toBe(200);
    expect((await mark(biju, '2027-03-30', { [cini.id]: 'present' })).status).toBe(200);
    await move({ students: { [babu.id]: cls['8'].a } });
    expect(await view()).toMatchObject({ status: 'done', finished: { moving: 2, leaving: 1, staying: 1, undo_until: '2027-04-07' } });

    expect(await profile(asha.id)).toMatchObject({ class_label: 'Class 9 · A', past_classes: [{ school_year: '2026-27', class_label: 'Class 8 A' }] });
    expect(await profile(babu.id)).toMatchObject({ class_label: 'Class 8 · A', past_classes: [] });
    expect(await profile(dilu.id)).toMatchObject({ status: 'inactive', frozen: true });
    // The family of a child who left sees nothing, but can still ask for its data (F30).
    expect((await call(env, dilu.parent, 'GET', '/v1/linked-contact/timetable')).status).toBe(403);
    const ask = await call(env, dilu.parent, 'POST', '/v1/linked-contact/data-requests', { student_id: dilu.id, type: 'erasure', details: 'Left the school' });
    expect(ask.status).toBe(201);

    // The parent, the office and the new class teacher.
    expect(await statusOn(asha, '2027-03-30')).toBe('absent');
    const day = async (date: string, division: string) =>
      (await call(env, admin, 'GET', `/v1/admin/attendance?division_id=${division}&date=${date}`)).body.students.map((s: { display_name: string }) => s.display_name);
    expect(await day('2027-03-30', cls['8'].a)).toEqual(['Asha', 'Babu']);
    expect(await day('2027-03-30', cls['9'].a)).toEqual(['Cini']);
    expect(await day('2027-03-31', cls['9'].a)).toEqual(['Asha']);
    const sheet = async (who: Person, date: string) =>
      (await call(env, who.auth, 'GET', `/v1/teacher/attendance?date=${date}`)).body.students.map((s: { display_name: string }) => s.display_name);
    expect(await sheet(biju, '2027-03-30')).toEqual(['Cini']);
    expect(await sheet(biju, '2027-03-31')).toEqual(['Asha']);
    // An old day is corrected in the old class, not in the new one.
    const fix = (division_id: string) =>
      call(env, admin, 'POST', '/v1/admin/attendance/override', { student_id: asha.id, division_id, date: '2027-03-30', status: 'present', reason: 'Mistake' });
    expect((await fix(cls['9'].a)).status).toBe(404);
    expect((await fix(cls['8'].a)).status).toBe(200);
    expect(await statusOn(asha, '2027-03-30')).toBe('present');
    // Both the old and the new children over the end of the year.
    const range = (await call(env, admin, 'GET', `/v1/admin/attendance?from=2027-03-30&to=2027-03-31`)).body;
    const nine = range.groups.find((g: { division_id: string }) => g.division_id === cls['9'].a);
    expect(nine.students.map((s: { display_name: string }) => s.display_name).sort()).toEqual(['Asha', 'Cini']);
  });

  it('today stays with the old classes once its attendance is taken', async () => {
    at('2027-03-31');
    await mark(anu, '2027-03-31', { [asha.id]: 'absent', [babu.id]: 'present' });
    await move();
    expect(student(asha.id).past_classes[0].until).toBe('2027-03-31');
    expect(await statusOn(asha, '2027-03-31')).toBe('absent');
  });

  it('leave approved ahead goes to the new class, and back with an undo', async () => {
    const applied = await call(env, asha.parent, 'POST', '/v1/linked-contact/leave-applications', {
      student_id: asha.id, start_date: '2027-04-05', end_date: '2027-04-06', reason: 'Wedding',
    });
    expect(applied.status).toBe(201);
    const ok = await call(env, anu.auth, 'POST', `/v1/teacher/leave-applications/${applied.body.id}/decision`, { decision: 'approve' });
    expect(ok.status).toBe(200);
    await move();
    expect(await statusOn(asha, '2027-04-05')).toBe('leave');
    expect((await call(env, admin, 'POST', `${BASE}/undo`)).status).toBe(200);
    expect(await run()).toBe('draft');
    expect(await statusOn(asha, '2027-04-06')).toBe('leave');
  });

  it('counts low attendance across the move and prepares old report cards for the old children', async () => {
    const term = await exam('Annual');
    expect(term.school_year).toBe('2026-27');
    expect((await publish(anu, teach8, term.id, { [asha.id]: 40, [babu.id]: 50 })).status).toBe(200);
    expect((await publish(biju, teach9, term.id, { [cini.id]: 90 })).status).toBe(200);
    for (let d = 1; d <= 12; d += 1) {
      await mark(anu, `2027-03-${String(d).padStart(2, '0')}`, { [asha.id]: d <= 6 ? 'absent' : 'present', [babu.id]: 'present' });
    }
    await call(env, admin, 'PUT', '/v1/admin/attendance/low', { limit: 75 });
    await move({ subject_teachers: { [teach8]: chitra.id } });

    const low = (await call(env, admin, 'GET', '/v1/admin/attendance/low')).body.students;
    expect(low).toEqual([expect.objectContaining({ student_id: asha.id, class_name: 'Class 9', marked: 12, present: 6 })]);

    // Marks: last year's under last year's class, although that teacher no longer teaches it.
    expect(await examMarks(asha, term.id)).toEqual([expect.objectContaining({ status: 'published', score: 40 })]);
    expect(await examMarks(cini, term.id)).toEqual([expect.objectContaining({ score: 90 })]);
    const cards = async (division: string) => {
      const made = await call(env, admin, 'POST', `/v1/admin/report-cards/${term.id}/${division}/prepare`);
      expect(made.status).toBe(200);
      return (await call(env, admin, 'GET', `/v1/admin/report-cards/${term.id}/${division}`)).body.cards as { student_name: string; class_label: string }[];
    };
    expect((await cards(cls['8'].a)).map((c) => c.student_name)).toEqual(['Asha', 'Babu']);
    expect(await cards(cls['9'].a)).toEqual([expect.objectContaining({ student_name: 'Cini', class_label: 'Class 9 A' })]);

    // The new year has its own exams; the old one is closed for teachers.
    const next = await exam('Annual');
    expect(next.school_year).toBe(YEAR);
    const pick = (await call(env, biju.auth, 'GET', '/v1/teacher/defined-exams')).body.data.map((e: { id: string }) => e.id);
    expect(pick).toEqual([next.id]);
    expect((await publish(biju, teach9, term.id, { [asha.id]: 10 })).status).toBe(404);
    expect((await publish(biju, teach9, next.id, { [asha.id]: 71 })).status).toBe(200);
    expect(await examMarks(asha, next.id)).toEqual([expect.objectContaining({ score: 71 })]);
    const compared = (await call(env, asha.parent, 'GET', `/v1/linked-contact/marks/exams?exam_ids=${term.id},${next.id}`)).body;
    expect(compared.catalog.map((e: { id: string }) => e.id)).toEqual([next.id, term.id]);
    expect(compared.compare.rows[0].cells.map((x: { score: number }) => x.score)).toEqual([40, 71]);
  });

  it('families see only what was sent to their class while the child was in it', async () => {
    const say = (who: Person, title: string) => call(env, who.auth, 'POST', '/v1/teacher/announcements', { title, body: 'x' });
    const office = (title: string, grade: '8' | '9') =>
      call(env, admin, 'POST', '/v1/admin/announcements', { title, body: 'x', audience: 'class', class_id: cls[grade].id });
    const work = (who: Person, assignment: string, title: string, due_on: string) =>
      call(env, who.auth, 'POST', `/v1/teacher/homework/${assignment}`, { title, details: '', due_on });
    const event = (title: string, grade: '8' | '9', start_date: string) =>
      call(env, admin, 'POST', '/v1/admin/calendar/events', { title, start_date, scope: 'class', class_id: cls[grade].id, kind: 'event', publish: true });
    at('2027-03-20');
    for (const res of [
      await say(anu, 'old 8'), await say(biju, 'old 9'), await office('office 8', '8'), await office('office 9', '9'),
      await event('trip 8', '8', '2027-03-25'), await event('trip 9', '9', '2027-03-25'), await event('new trip 9', '9', '2027-06-20'),
    ]) expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect((await work(biju, teach9, 'for last year', '2027-04-05')).status).toBe(201);
    // These are stamped with the real time, which tests cannot set.
    const stamp = (title: string, day: string) => {
      for (const [key, raw] of env.KV.store) {
        if (!raw.includes(`"title":"${title}"`)) continue;
        const row = JSON.parse(raw);
        const field = 'published_at' in row ? 'published_at' : 'created_at';
        env.KV.store.set(key, JSON.stringify({ ...row, [field]: `${day}T06:00:00.000Z` }));
      }
    };
    for (const title of ['old 8', 'old 9', 'for last year']) stamp(title, '2027-03-20');
    at('2027-03-31');
    await move();
    at('2027-04-02');
    expect((await say(biju, 'new 9')).status).toBe(201);
    expect((await work(biju, teach9, 'for this year', '2027-04-06')).status).toBe(201);

    for (const title of ['new 9', 'for this year']) stamp(title, '2027-04-02');
    const titles = (rows: { title: string }[]) => rows.map((r) => r.title).sort();
    const inbox = (await call(env, asha.parent, 'GET', '/v1/linked-contact/announcements')).body;
    expect(titles(inbox.data)).toEqual(['new 9', 'office 8', 'old 8']);
    expect(titles((await call(env, asha.parent, 'GET', '/v1/linked-contact/homework')).body.data)).toEqual(['for this year']);
    expect(titles((await call(env, asha.parent, 'GET', '/v1/linked-contact/calendar/events')).body.data)).toEqual(['new trip 9', 'trip 8']);
    // The office sees the families it was sent to then.
    const sent = (await call(env, admin, 'GET', '/v1/admin/announcements')).body.data as { id: string; title: string }[];
    const readers = (await call(env, admin, 'GET', `/v1/admin/announcements/${sent.find((s) => s.title === 'office 9')!.id}/readers`)).body;
    expect(readers.rows.map((r: { name: string }) => r.name)).toEqual(['Cini']);
  });

  it('changes class and subject teachers, and undoes everything', async () => {
    const before = new Map(env.KV.store);
    await move({ class_teachers: { [cls['8'].a]: null, [cls['9'].a]: anu.id }, subject_teachers: { [teach9]: anu.id, [teach8]: null } });
    const rows = async (path: string) => (await call(env, admin, 'GET', `/v1/admin/roster/${path}`)).body.items as { teacher_id: string; division_id: string; ends_on?: string | null }[];
    expect((await rows('class-teachers')).map((r) => [r.division_id, r.teacher_id])).toEqual([[cls['9'].a, anu.id]]);
    const teaching = (await rows('teaching-assignments')).filter((r) => r.ends_on === null);
    expect(teaching.map((r) => [r.division_id, r.teacher_id])).toEqual([[cls['9'].a, anu.id]]);
    const closed = { to_year: YEAR, classes: {}, students: {}, class_teachers: {}, subject_teachers: {} };
    expect(code(await call(env, admin, 'PUT', `${BASE}/plan`, closed))).toBe('CLOSED');

    expect((await call(env, admin, 'POST', `${BASE}/undo`)).status).toBe(200);
    expect(await run()).toBe('draft');
    for (const child of [asha, babu, cini, dilu]) {
      const [now, was] = [student(child.id), JSON.parse(before.get(`roster:student:${child.id}`)!)];
      expect({ ...now, past_classes: undefined }).toEqual({ ...was, past_classes: undefined });
      expect(now.past_classes).toEqual([]);
      expect(env.KV.store.get(`roster:link:${child.link}`)).toBe(before.get(`roster:link:${child.link}`));
    }
    expect((await rows('class-teachers')).map((r) => r.teacher_id).sort()).toEqual([anu.id, biju.id].sort());
    const again = (await rows('teaching-assignments')).filter((r) => r.ends_on === null);
    expect(again).toHaveLength(2);
    expect((await call(env, dilu.parent, 'GET', '/v1/linked-contact/timetable')).status).toBe(200);
    // The choices are still there to correct, and the year is the old one.
    expect((await view()).choices.class_teachers[cls['9'].a]).toBe(anu.id);
    expect((await exam('Term 1')).school_year).toBe('2026-27');
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('school-year:undo'))).toEqual([]);
  });

  it('cannot be undone after attendance in the new classes, or after a week', async () => {
    await move();
    at('2027-04-08');
    expect(await view()).toMatchObject({ status: 'draft', to_year: '2028-29' });
    expect(code(await call(env, admin, 'POST', `${BASE}/undo`))).toBe('CLOSED');
    at('2027-04-02');
    expect((await mark(biju, '2027-04-02', { [asha.id]: 'present' })).status).toBe(200);
    expect(code(await call(env, admin, 'POST', `${BASE}/undo`))).toBe('ATTENDANCE_TAKEN');
  });

  it('goes on after an interruption, in batches, without moving anybody twice', async () => {
    // 90 more children in 8 A.
    const ids = JSON.parse(env.KV.store.get('roster:list:students')!) as string[];
    for (let i = 0; i < 90; i += 1) {
      const id = `stu_x${i}`;
      ids.push(id);
      env.KV.store.set(`roster:student:${id}`, JSON.stringify({ ...student(asha.id), id, name: `Child ${i}` }));
    }
    env.KV.store.set('roster:list:students', JSON.stringify(ids));
    await plan();
    await start();
    expect((await call(env, admin, 'POST', `${BASE}/continue`)).body).toEqual({ status: 'moving', done: 40, total: 94 });
    expect(await view()).toMatchObject({ status: 'moving', progress: { done: 40, total: 94 } });
    // The progress was lost: the first batch comes again.
    const saved = JSON.parse(env.KV.store.get('school-year:plan')!);
    env.KV.store.set('school-year:plan', JSON.stringify({ ...saved, run: { ...saved.run, next: 0 } }));
    expect(await run()).toBe('done');
    for (const id of ids) expect(student(id).past_classes, id).toHaveLength(1);
    expect(student(asha.id).division_id).toBe(cls['9'].a);
    expect(student(cini.id).division_id).toBe(cls['10'].a);
  });

  it('shows what leaving children still owe, and a second year moves on from the first', async () => {
    const due = await call(env, admin, 'POST', '/v1/admin/fees/dues', { student_id: dilu.id, title: 'Term fee', amount_paise: 50000, due_date: '2027-04-30' });
    expect(due.status, JSON.stringify(due.body)).toBe(201);
    await plan();
    expect((await call(env, admin, 'GET', `${BASE}/leaving`)).body).toEqual({
      data: [{ student_id: dilu.id, name: 'Dilu', unpaid_paise: 50000, bus: false }], next: null,
    });
    await start();
    await run();
    at('2028-03-31');
    await call(env, admin, 'PUT', `${BASE}/plan`, {
      to_year: '2028-29', classes: { [cls['8'].a]: cls['9'].a, [cls['9'].a]: cls['10'].a, [cls['10'].a]: 'leave' }, students: {}, class_teachers: {}, subject_teachers: {},
    });
    expect((await start()).status).toBe(200);
    expect(await run()).toBe('done');
    expect((await profile(asha.id)).past_classes).toEqual([
      { school_year: YEAR, class_label: 'Class 9 A' },
      { school_year: '2026-27', class_label: 'Class 8 A' },
    ]);
    expect(student(cini.id).status).toBe('inactive');
  });
});
