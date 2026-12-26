import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { sweepFiles } from '../files/file-store';
import { eraseStudentHomework } from './homework-store';
import { purgeMaterials } from './material-store';

const app = worker;

function createMemoryKv() {
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
  const meta = new Map<string, unknown>();
  return {
    store,
    meta,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { metadata?: unknown }) {
      store.set(key, value);
      meta.set(key, opts?.metadata);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      const names = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      return { keys: names.map((name) => ({ name, metadata: meta.get(name) })), list_complete: true };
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

const ROSTER = '/v1/admin/roster';
const TEACHER = '/v1/teacher/homework';
const PAPERS = '/v1/teacher/materials';
const MINE = '/v1/linked-contact/homework';
const TODAY = '2026-06-30';
/** Both clocks: files that are dropped are swept by the real one. */
const at = (ist: string) => {
  const now = Date.parse(`${ist}:00+05:30`);
  setFeesClock(() => now);
  vi.useFakeTimers({ toFake: ['Date'], now });
};
const code = (res: { body: { error: { code: string } } }) => res.body.error.code;

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const PDF = bytes('%PDF-1.4 worksheet');
const chunk = (name: string, data: string) => [0, 0, 0, data.length, ...bytes(name, data), 1, 2, 3, 4];
const PNG = bytes([0x89], 'PNG', [13, 10, 26, 10], chunk('IHDR', 'size'), chunk('IDAT', 'picture'), chunk('IEND', ''));

type Fixture = {
  office: Auth;
  mother: Auth;
  father: Auth;
  teacher: Auth;
  stranger: Auth;
  /** Teaches another subject in the class. */
  science: Auth;
  mathsId: string;
  scienceId: string;
  classId: string;
  fatherLink: string;
  studentId: string;
  otherId: string;
  divisionId: string;
};

async function make(env: TestEnv, auth: Auth, path: string, body: unknown) {
  const res = await call(env, auth, 'POST', path, body);
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body;
}

/** A child with a mother and a father, and a guardian of another child in the same class. */
async function seed(env: TestEnv): Promise<Fixture> {
  const office = await login(env, 'admin@classsync.school', 'web');
  const person = (kind: string, name: string) =>
    make(env, office, `${ROSTER}/${kind}`, { email: `f59.${name}@classsync.school`, display_name: name, password: PASSWORD, phone: '+919800000001' });
  const [mother, father, stranger, teacher] = [
    await person('linked-contacts', 'Mother'),
    await person('linked-contacts', 'Father'),
    await person('linked-contacts', 'Stranger'),
    await person('teachers', 'Teacher'),
  ];
  const klass = await make(env, office, `${ROSTER}/classes`, { name: 'Class 5', grade: '5' });
  const division = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'A' });
  await make(env, office, `${ROSTER}/class-teachers`, { teacher_id: teacher.id, class_id: klass.id, division_id: division.id });
  const child = (name: string, admission_no: string, guardian: string) =>
    make(env, office, `${ROSTER}/students`, {
      name, admission_no, class_id: klass.id, division_id: division.id, primary_guardian: { linked_contact_id: guardian },
    });
  const student = await child('Anjali Menon', 'P1', mother.id);
  const other = await child('Rahul Das', 'P2', stranger.id);
  const link = await make(env, office, `${ROSTER}/student-links`, {
    student_id: student.id, linked_contact_id: father.id, is_primary_guardian: false, can_pickup: true,
  });
  const parent = async (name: string, student_id: string) => {
    const auth = await login(env, `f59.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, auth, 'PUT', '/v1/me/active-child', { student_id })).status).toBe(200);
    return auth;
  };
  const teach = async (teacher_id: string, name: string, subject: string) => {
    const { id: subject_id } = await make(env, office, `${ROSTER}/subjects`, { name: subject });
    const { id } = await make(env, office, `${ROSTER}/teaching-assignments`, {
      teacher_id, class_id: klass.id, division_id: division.id, subject_id, starts_on: '2026-01-01',
    });
    const auth = await login(env, `f59.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'Teacher' });
    return { id: id as string, auth };
  };
  const maths = await teach(teacher.id, 'teacher', 'F59 Maths');
  const science = await teach((await person('teachers', 'Science')).id, 'science', 'F59 Science');
  return {
    office,
    mother: await parent('mother', student.id),
    father: await parent('father', student.id),
    stranger: await parent('stranger', other.id),
    teacher: maths.auth,
    science: science.auth,
    mathsId: maths.id,
    scienceId: science.id,
    classId: klass.id,
    fatherLink: link.id,
    studentId: student.id,
    otherId: other.id,
    divisionId: division.id,
  };
}

describe('F59 handing in homework, comments and study material', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  beforeAll(async () => {
    const first = createEnv();
    fx = await seed(first);
    base = first.KV.store;
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) if (!k.startsWith('rl:')) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at(`${TODAY}T10:00`);
  });
  afterEach(() => {
    setFeesClock(null);
    vi.useRealTimers();
  });

  const upload = async (auth: Auth, body = PNG) => {
    const res = await app.request('/v1/files', { method: 'POST', headers: { ...auth, 'X-File-Name': 'page.png' }, body }, env);
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  const open = async (auth: Auth, id: string) => (await app.request(`/v1/files/${id}`, { headers: auth }, env)).status;
  const work = (change: object = {}) => ({ title: 'Page 12', details: '', due_on: '2026-07-02', hand_in: true, ...change });
  const homework = async (change: object = {}) =>
    (await make(env, fx.teacher, `${TEACHER}/${fx.mathsId}`, work(change))).id as string;
  const edit = (id: string, change: object) => call(env, fx.teacher, 'PUT', `${TEACHER}/${fx.mathsId}/${id}`, work(change));
  const mine = async (id: string, auth = fx.mother) =>
    (await call(env, auth, 'GET', MINE)).body.data.find((h: { id: string }) => h.id === id);
  const send = async (id: string, auth = fx.mother, files?: string[]) =>
    call(env, auth, 'PUT', `${MINE}/${id}/work`, { files: files ?? [await upload(auth)] });
  const sent = async (id: string, auth = fx.mother) => {
    const file = await upload(auth);
    expect((await send(id, auth, [file])).status).toBe(200);
    return file;
  };
  const child = async (id: string, studentId = fx.studentId) =>
    (await call(env, fx.teacher, 'GET', `${TEACHER}/${fx.mathsId}/${id}/check`)).body.children.find(
      (c: { student_id: string }) => c.student_id === studentId,
    );
  const comment = async (id: string, text: string, change: { sent_at?: string; auth?: Auth; studentId?: string } = {}) =>
    call(env, change.auth ?? fx.teacher, 'PUT', `${TEACHER}/${fx.mathsId}/${id}/children/${change.studentId ?? fx.studentId}/comment`, {
      text, sent_at: change.sent_at ?? (await child(id)).work?.sent_at ?? 'none',
    });
  const counts = async () => (await call(env, fx.teacher, 'GET', `${TEACHER}/${fx.mathsId}`)).body.data[0];
  const sweep = (date: string) => sweepFiles(env, new Date(`${date}T20:00:00Z`), new OpBudget(500));
  const phone = async (auth: Auth) =>
    call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', { token: 'StandInToken[mother]', language: 'en' });
  const outbox = () => JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];

  it('a family hands in work; the teacher and both guardians can open it, nobody else', async () => {
    const id = await homework();
    expect(await mine(id)).toMatchObject({ can_hand_in: true, work: null, comment: null });
    const file = await sent(id);
    expect(await mine(id, fx.father)).toMatchObject({ status: 'done', work: { files: [{ id: file }], delete_on: '2026-08-01' } });
    expect(await child(id)).toMatchObject({ family: 'done', work: { files: [{ id: file }], late: false }, comment: null, again: false });
    expect(await child(id, fx.otherId)).toMatchObject({ work: null });
    expect(await counts()).toMatchObject({ hand_in: true, handed_in: 1, uncommented: 1, done: 1 });
    for (const auth of [fx.mother, fx.father, fx.teacher]) expect(await open(auth, file)).toBe(200);
    for (const auth of [fx.stranger, fx.science, fx.office]) expect(await open(auth, file)).toBe(404);
  });

  it('only homework that asks for it takes work, and an older app keeps the choice', async () => {
    const plain = await homework({ hand_in: undefined });
    expect(await mine(plain)).toMatchObject({ can_hand_in: false });
    expect(code(await send(plain))).toBe('CLOSED');
    const id = await homework();
    await edit(id, { title: 'Page 13', hand_in: undefined });
    expect(await mine(id)).toMatchObject({ title: 'Page 13', can_hand_in: true });
    // Work that is there stays when no more is taken.
    await sent(id);
    await edit(id, { hand_in: false });
    expect(await mine(id)).toMatchObject({ can_hand_in: false, work: { files: [{}] } });
  });

  it('refuses no files, files of somebody else, and people who are not guardians', async () => {
    const id = await homework();
    expect(code(await send(id, fx.mother, []))).toBe('VALIDATION_ERROR');
    expect(code(await send(id, fx.mother, [await upload(fx.father)]))).toBe('BAD_FILES');
    expect(code(await send('hw_other'))).toBe('NOT_FOUND');
    expect((await send(id, fx.teacher)).status).toBe(403);
    await call(env, fx.office, 'DELETE', `${ROSTER}/student-links/${fx.fatherLink}`);
    const mothers = await sent(id);
    expect(await open(fx.mother, mothers)).toBe(200);
  });

  it('late work is marked, and is taken until two weeks after the day', async () => {
    const id = await homework();
    at('2026-07-03T09:00');
    await sent(id);
    expect(await child(id)).toMatchObject({ work: { late: true } });
    at('2026-07-16T09:00');
    expect((await send(id)).status).toBe(200);
    at('2026-07-17T09:00');
    expect(code(await send(id))).toBe('CLOSED');
    // Still in sight, so that it can be taken back.
    expect(await mine(id)).toMatchObject({ can_hand_in: false, work: { files: [{}] } });
    expect((await call(env, fx.father, 'DELETE', `${MINE}/${id}/work`)).status).toBe(200);
    expect(await mine(id)).toBeUndefined();
  });

  it('the teacher writes about it, the family is told once and reads it', async () => {
    await phone(fx.mother);
    const id = await homework();
    await sent(id);
    expect((await comment(id, ' Good work, check sum 3. ')).body).toEqual({ comment: 'Good work, check sum 3.' });
    await comment(id, 'Good work, check sum 4.');
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0]).toMatchObject({ title: 'Homework', data: { screen: 'homework', student_id: fx.studentId } });
    expect(JSON.stringify(outbox())).not.toMatch(/Anjali|Maths|sum/);
    expect(await mine(id, fx.father)).toMatchObject({ comment: 'Good work, check sum 4.' });
    expect(await counts()).toMatchObject({ handed_in: 1, uncommented: 0 });
    // The audit log says that it was written, not what.
    const log = [...env.KV.store].filter(([k]) => k.startsWith('audit:')).map(([, v]) => v).join();
    expect(log).toContain('homework.comment');
    expect(log).not.toContain('Good work');

    // Handed in again: the comment stays, and the teacher sees that the work is new.
    at(`${TODAY}T11:00`);
    await sent(id);
    expect(await child(id)).toMatchObject({ comment: 'Good work, check sum 4.', again: true });
    expect(await counts()).toMatchObject({ uncommented: 1 });
    await comment(id, 'All correct now.');
    expect(outbox()).toHaveLength(2);
    await comment(id, '');
    expect(await mine(id)).toMatchObject({ comment: null });
    expect(outbox()).toHaveLength(2);
  });

  it('a comment needs the work the teacher saw, in a class they teach', async () => {
    const id = await homework();
    expect(code(await comment(id, 'Hello'))).toBe('CHANGED');
    await sent(id);
    const { sent_at } = (await child(id)).work;
    at(`${TODAY}T11:00`);
    await sent(id, fx.father);
    expect(code(await comment(id, 'Hello', { sent_at }))).toBe('CHANGED');
    expect(code(await comment(id, 'Hello', { studentId: 'st_other' }))).toBe('BAD_CHILD');
    expect((await comment(id, 'Hello', { auth: fx.science })).status).toBe(403);
    expect((await comment(id, 'Hello', { auth: fx.mother })).status).toBe(403);
    expect((await comment(id, 'x'.repeat(501))).status).toBe(422);
  });

  it('files that are left out, taken back or removed with the homework are deleted', async () => {
    const id = await homework();
    const first = await sent(id);
    const second = await upload(fx.father);
    expect((await send(id, fx.father, [first, second])).status).toBe(200);
    expect(env.R2.objects.size).toBe(2);
    expect((await send(id, fx.mother, [second])).status).toBe(200);
    expect(await open(fx.mother, first)).toBe(404);
    await sweep(TODAY);
    expect([...env.R2.objects.keys()]).toEqual([`files/${second}`]);

    await comment(id, 'Good');
    expect((await call(env, fx.mother, 'DELETE', `${MINE}/${id}/work`)).status).toBe(200);
    expect(await open(fx.teacher, second)).toBe(404);
    expect(await mine(id)).toMatchObject({ work: null, comment: null });
    expect((await call(env, fx.mother, 'DELETE', `${MINE}/${id}/work`)).status).toBe(404);
    const third = await sent(id);
    await comment(id, 'Good');
    await call(env, fx.teacher, 'DELETE', `${TEACHER}/${fx.mathsId}/${id}`);
    expect(await open(fx.mother, third)).toBe(404);
    await sweep(TODAY);
    expect(env.R2.objects.size).toBe(0);
    expect([...env.KV.store.keys()].filter((k) => /^(homework:follow|file:(item|drop)):/.test(k))).toEqual([]);
  });

  it('files go 30 days after the day it was due, also when that day is moved', async () => {
    const id = await homework();
    const file = await sent(id);
    await comment(id, 'Good');
    await edit(id, { due_on: '2026-07-10' });
    expect(await mine(id)).toMatchObject({ work: { delete_on: '2026-08-09' }, comment: 'Good' });
    await sweep('2026-08-05');
    expect(env.R2.objects.size).toBe(1);
    at('2026-08-09T10:00');
    expect(await open(fx.mother, file)).toBe(200);
    at('2026-08-10T00:30');
    expect(await open(fx.mother, file)).toBe(404);
    await sweep('2026-08-10');
    expect(env.R2.objects.size).toBe(0);
  });

  it('erasing a child removes the work, its files and the comment', async () => {
    const id = await homework();
    await sent(id);
    await comment(id, 'Good');
    expect((await eraseStudentHomework(env.KV, fx.studentId, new OpBudget(3))).complete).toBe(false);
    expect((await eraseStudentHomework(env.KV, fx.studentId, new OpBudget(50))).complete).toBe(true);
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('homework:follow:'))).toEqual([]);
    await sweep(TODAY);
    expect(env.R2.objects.size).toBe(0);
  });

  const share = async (change: object = {}, auth = fx.teacher, assignment = fx.mathsId) =>
    call(env, auth, 'POST', `${PAPERS}/${assignment}`, { title: 'Fractions', note: 'Read first', file_ids: [await upload(auth, PDF)], ...change });
  const papers = async (auth = fx.mother) => (await call(env, auth, 'GET', '/v1/linked-contact/materials')).body.data;

  it('study material is for the families and the teacher of the class and subject', async () => {
    const shared = await share();
    expect(shared.status).toBe(201);
    await share({ title: 'Plants' }, fx.science, fx.scienceId);
    const list = await papers();
    expect(list).toMatchObject([
      { subject_name: 'F59 Maths', items: [{ title: 'Fractions', note: 'Read first', files: [{ type: 'application/pdf' }] }] },
      { subject_name: 'F59 Science', items: [{ title: 'Plants' }] },
    ]);
    const file = list[0].items[0].files[0].id as string;
    for (const auth of [fx.mother, fx.stranger, fx.teacher]) expect(await open(auth, file)).toBe(200);
    for (const auth of [fx.science, fx.office]) expect(await open(auth, file)).toBe(404);
    // A child of another class.
    const student = JSON.parse(env.KV.store.get(`roster:student:${fx.otherId}`)!);
    env.KV.store.set(`roster:student:${fx.otherId}`, JSON.stringify({ ...student, division_id: 'div_other' }));
    expect(await papers(fx.stranger)).toEqual([]);
    expect(await open(fx.stranger, file)).toBe(404);

    expect((await share({}, fx.science)).status).toBe(403);
    expect(code(await share({ file_ids: [] }))).toBe('VALIDATION_ERROR');
    expect((await share({}, fx.mother)).status).toBe(403);
    expect((await call(env, fx.science, 'DELETE', `${PAPERS}/${fx.scienceId}/${shared.body.id}`)).status).toBe(404);
    expect((await call(env, fx.teacher, 'DELETE', `${PAPERS}/${fx.mathsId}/${shared.body.id}`)).status).toBe(200);
    expect(await papers()).toHaveLength(1);
    expect(await open(fx.mother, file)).toBe(404);
  });

  it('families are told once a day for a subject', async () => {
    await phone(fx.mother);
    await share();
    await share({ title: 'Decimals' });
    expect(outbox()).toHaveLength(1);
    expect(outbox()[0]).toMatchObject({ data: { screen: 'materials' } });
    expect(JSON.stringify(outbox())).not.toMatch(/Fractions|Maths/);
    at('2026-07-01T10:00');
    await share({ title: 'Percent' });
    expect(outbox()).toHaveLength(2);
  });

  it('old study material goes with old homework', async () => {
    await share();
    at('2026-07-05T10:00');
    await share({ title: 'Decimals' });
    expect(await purgeMaterials(env.KV, '2026-07-01T00:00:00.000Z', new OpBudget(200))).toEqual({ deleted: 1, complete: true });
    expect((await papers())[0].items).toMatchObject([{ title: 'Decimals' }]);
    await sweep('2026-07-05');
    expect(env.R2.objects.size).toBe(1);
  });
});
