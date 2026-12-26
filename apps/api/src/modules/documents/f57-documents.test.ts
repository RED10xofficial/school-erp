import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import worker from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { sweepFiles } from '../files/file-store';
import { eraseStudentDocuments, purgeDocumentRequests, setDocumentsOfLeaver } from './document-store';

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
const MINE = '/v1/linked-contact/documents';
const ASK = '/v1/admin/document-requests';
const TODAY = '2026-06-30';
const at = (ist: string) => setFeesClock(() => Date.parse(`${ist}:00+05:30`));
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
    make(env, office, `${ROSTER}/${kind}`, { email: `f57.${name}@classsync.school`, display_name: name, password: PASSWORD, phone: '+919800000001' });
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
    const auth = await login(env, `f57.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, auth, 'PUT', '/v1/me/active-child', { student_id })).status).toBe(200);
    return auth;
  };
  const teacherAuth = await login(env, 'f57.teacher@classsync.school', 'mobile');
  await call(env, teacherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  return {
    office,
    mother: await parent('mother', student.id),
    father: await parent('father', student.id),
    stranger: await parent('stranger', other.id),
    teacher: teacherAuth,
    fatherLink: link.id,
    studentId: student.id,
    otherId: other.id,
    divisionId: division.id,
  };
}

describe('F57 documents', () => {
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
  afterEach(() => setFeesClock(null));

  const upload = async (auth: Auth, body = PNG) => {
    const res = await app.request('/v1/files', { method: 'POST', headers: { ...auth, 'X-File-Name': 'page.png' }, body }, env);
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  const open = async (auth: Auth, id: string) => (await app.request(`/v1/files/${id}`, { headers: auth }, env)).status;
  const ask = (change: object = {}) =>
    call(env, fx.office, 'POST', ASK, {
      audience: { kind: 'division', division_id: fx.divisionId }, type: 'birth', due_on: '2026-07-10', keep_months: 12, ...change,
    });
  const asked = async (change: object = {}) => {
    const res = await ask(change);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.id as string;
  };
  const single = (change: object = {}) => asked({ audience: { kind: 'student', student_id: fx.studentId }, ...change });
  const mine = async (auth = fx.mother) => (await call(env, auth, 'GET', MINE)).body.data;
  const send = async (id: string, auth = fx.mother, files?: string[]) =>
    call(env, auth, 'PUT', `${MINE}/${id}`, { files: files ?? [await upload(auth)] });
  /** Sends one file and returns its id. */
  const sent = async (id: string, auth = fx.mother) => {
    const file = await upload(auth);
    expect((await send(id, auth, [file])).status).toBe(200);
    return file;
  };
  const child = async (id: string, studentId = fx.studentId) =>
    (await call(env, fx.office, 'GET', `/v1/admin/students/${studentId}/documents`)).body.data.find((d: { id: string }) => d.id === id);
  const act = async (id: string, what: string, body: object = {}) =>
    call(env, fx.office, 'POST', `${ASK}/${id}/children/${fx.studentId}/${what}`, { sent_at: (await child(id))?.sent_at, ...body });
  const sweep = (date: string) => sweepFiles(env, new Date(`${date}T20:00:00Z`), new OpBudget(500));
  const phone = async (auth: Auth) =>
    expect(
      (await call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', { token: 'StandInToken[mother]', language: 'en' })).status,
    ).toBe(200);
  const outbox = () => (JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[]).map((m) => m.body);

  it('asks a class, and every family is told without the kind of document', async () => {
    await phone(fx.mother);
    const id = await asked({ note: 'Both sides, please' });
    expect(await mine()).toMatchObject([{ id, type: 'birth', status: 'missing', can_send: true, note: 'Both sides, please', due_on: '2026-07-10' }]);
    expect(await mine(fx.stranger)).toHaveLength(1);
    const list = (await call(env, fx.office, 'GET', ASK)).body.data;
    expect(list).toMatchObject([{ id, audience_label: 'Class 5 · A', count: 2, counts: { missing: 2, sent: 0, accepted: 0, returned: 0 } }]);
    const alerts = (await call(env, fx.mother, 'GET', '/v1/linked-contact/inbox')).body;
    expect(JSON.stringify(alerts)).toContain('document_asked');
    expect(outbox()).toEqual(['The school is waiting for a document from you. Open the app to see which one.']);
  });

  it('refuses Aadhaar, a day in the past, an unnamed "other" document and nobody to ask', async () => {
    expect(code(await ask({ type: 'other', title: 'Aadhaar card' }))).toBe('NO_AADHAAR');
    expect(code(await ask({ note: 'അല്ലെങ്കിൽ ആധാർ' }))).toBe('NO_AADHAAR');
    expect(code(await ask({ due_on: '2026-06-29' }))).toBe('BAD_DATE');
    expect((await ask({ type: 'other' })).status).toBe(422);
    expect((await ask({ keep_months: 99 })).status).toBe(422);
    expect(code(await ask({ audience: { kind: 'student', student_id: 'stu_none' } }))).toBe('NO_CHILDREN');
    expect((await call(env, fx.mother, 'POST', ASK, {})).status).toBe(403);
  });

  it('only guardians of the child and the office open a file; openings by the office are recorded', async () => {
    const file = await sent(await asked());
    expect(await open(fx.mother, file)).toBe(200);
    expect(await open(fx.father, file)).toBe(200);
    expect([...env.KV.store.values()].join()).not.toContain('document.open');
    expect(await open(fx.office, file)).toBe(200);
    expect([...env.KV.store.values()].join()).toContain('document.open');
    expect(await open(fx.stranger, file)).toBe(404);
    expect(await open(fx.teacher, file)).toBe(404);
    await call(env, fx.office, 'PATCH', `${ROSTER}/student-links/${fx.fatherLink}`, { is_restricted: true });
    expect(await open(fx.father, file)).toBe(404);
    expect((await call(env, fx.father, 'GET', MINE)).status).toBe(403);
  });

  it('a family cannot answer for another child, use the file of somebody else, or send nothing', async () => {
    const id = await single();
    expect(code(await send(id, fx.stranger))).toBe('NOT_FOUND');
    expect(code(await send(id, fx.mother, [await upload(fx.stranger)]))).toBe('BAD_FILES');
    expect(code(await send(id, fx.mother, []))).toBe('BAD_FILES');
  });

  it('accepts: the family cannot change it, and the file goes after the chosen period', async () => {
    const id = await single();
    const file = await sent(id);
    at('2026-07-05T10:00');
    expect((await act(id, 'accept')).status).toBe(200);
    expect(await mine()).toMatchObject([{ status: 'accepted', can_send: false, delete_on: '2027-07-05', files: [{ id: file }] }]);
    expect(code(await send(id))).toBe('CLOSED');
    expect((await call(env, fx.office, 'GET', ASK)).body.data).toEqual([]);
    expect((await call(env, fx.office, 'GET', `${ASK}?state=closed`)).body.data).toHaveLength(1);
    // Neither the day planned when it was sent, nor the last day itself.
    await sweep('2027-07-04');
    expect(env.R2.objects.size).toBe(1);
    at('2027-07-06T00:10');
    expect(await open(fx.mother, file)).toBe(404);
    expect((await child(id)).files).toEqual([]);
    await sweep('2027-07-05');
    expect(env.R2.objects.size).toBe(0);
  });

  it('sends back with a reason: the file goes at once and the family sends another', async () => {
    const id = await asked();
    const file = await sent(id);
    await phone(fx.mother);
    expect((await act(id, 'return')).status).toBe(422);
    expect((await act(id, 'return', { reason: 'Too dark to read' })).status).toBe(200);
    expect(await open(fx.mother, file)).toBe(404);
    expect(outbox()).toEqual(['Please send a document again. Open the app to see why.']);
    expect(await mine()).toMatchObject([{ status: 'returned', reason: 'Too dark to read', can_send: true, files: [] }]);
    // Also after the office has closed the request for everybody.
    await call(env, fx.office, 'POST', `${ASK}/${id}/close`);
    expect((await send(id)).status).toBe(200);
    expect(await mine()).toMatchObject([{ status: 'sent', reason: null }]);
    expect(await mine(fx.stranger)).toEqual([]);
    expect(code(await send(id, fx.stranger))).toBe('CLOSED');
  });

  it('the office cannot accept something it has not seen', async () => {
    const id = await asked();
    const first = await sent(id);
    const { sent_at } = await child(id);
    at(`${TODAY}T10:05`);
    const second = await sent(id, fx.father);
    expect(await open(fx.mother, first)).toBe(404);
    expect(await open(fx.mother, second)).toBe(200);
    expect(code(await act(id, 'accept', { sent_at }))).toBe('CHANGED');
    expect((await act(id, 'accept')).status).toBe(200);
  });

  it('keeps the files that stay when a family adds one', async () => {
    const id = await asked();
    const first = await sent(id);
    const second = await upload(fx.father, PDF);
    expect((await send(id, fx.father, [first, second])).status).toBe(200);
    expect(await open(fx.mother, first)).toBe(200);
    expect(await open(fx.mother, second)).toBe(200);
    await sweep('2026-08-01');
    expect(env.R2.objects.size).toBe(2);
  });

  it('a family takes back what nobody has checked yet', async () => {
    const id = await asked();
    const file = await sent(id);
    expect((await call(env, fx.mother, 'DELETE', `${MINE}/${id}`)).status).toBe(200);
    expect(await open(fx.mother, file)).toBe(404);
    expect(await mine()).toMatchObject([{ status: 'missing' }]);
    await sent(id);
    await act(id, 'accept');
    expect(code(await call(env, fx.mother, 'DELETE', `${MINE}/${id}`))).toBe('CLOSED');
  });

  it('the office notes a paper, adds a scan, and deletes a copy it does not need', async () => {
    const paper = await single();
    expect((await act(paper, 'received', { files: [] })).status).toBe(200);
    expect(await child(paper)).toMatchObject({ status: 'accepted', by_office: true, files: [], delete_on: null });
    const scan = await single({ type: 'transfer' });
    const file = await upload(fx.office, PDF);
    expect((await act(scan, 'received', { files: [file] })).status).toBe(200);
    expect(await open(fx.mother, file)).toBe(200);
    expect((await act(scan, 'delete-files')).status).toBe(200);
    expect(await open(fx.mother, file)).toBe(404);
    expect(await child(scan)).toMatchObject({ status: 'accepted', files: [] });
    // Not over something the family has sent.
    const own = await single({ type: 'photo' });
    await sent(own);
    expect(code(await act(own, 'received', { files: [] }))).toBe('CHANGED');
  });

  it('reminds only families that still have to send something', async () => {
    const id = await asked();
    await sent(id);
    expect((await call(env, fx.office, 'POST', `${ASK}/${id}/remind`)).body).toEqual({ children: 1 });
    await act(id, 'return', { reason: 'Wrong page' });
    expect((await call(env, fx.office, 'POST', `${ASK}/${id}/remind`)).body).toEqual({ children: 2 });
    expect((await call(env, fx.office, 'GET', `${ASK}/${id}`)).body.children).toMatchObject([
      { name: 'Anjali Menon', status: 'returned' }, { name: 'Rahul Das', status: 'missing' },
    ]);
    await call(env, fx.office, 'POST', `${ASK}/${id}/close`);
    expect(code(await call(env, fx.office, 'POST', `${ASK}/${id}/remind`))).toBe('CLOSED');
  });

  it('the home page counts what is still to send', async () => {
    const today = async () => (await call(env, fx.mother, 'GET', '/v1/linked-contact/today')).body.documents;
    expect(await today()).toBeNull();
    const id = await asked();
    await asked({ type: 'photo', due_on: '2026-07-02' });
    expect(await today()).toEqual({ count: 2, due_on: '2026-07-02' });
    await sent(id);
    expect(await today()).toMatchObject({ count: 1 });
  });

  it('a child who leaves: 90 days, also when kept for the time at school; undone with the move', async () => {
    const id = await single({ keep_months: null });
    const file = await sent(id);
    expect((await child(id)).delete_on).toBeNull();
    await setDocumentsOfLeaver(env.KV, fx.studentId, true);
    expect((await child(id)).delete_on).toBe('2026-09-28');
    await setDocumentsOfLeaver(env.KV, fx.studentId, false);
    await sweep('2026-12-01');
    expect(await open(fx.mother, file)).toBe(200);
    await setDocumentsOfLeaver(env.KV, fx.studentId, true);
    await sweep('2026-09-28');
    expect(env.R2.objects.size).toBe(0);
  });

  it('erasing a child deletes its documents, and stops half-way when there is no budget', async () => {
    const group = await asked({ keep_months: null });
    await sent(group);
    await sent(await single());
    const other = await sent(group, fx.stranger);
    expect((await eraseStudentDocuments(env.KV, fx.studentId, new OpBudget(5))).complete).toBe(false);
    expect(await eraseStudentDocuments(env.KV, fx.studentId, new OpBudget(500))).toEqual({ deleted: 2, complete: true });
    // Dropped files are due from the real time, not the test's clock.
    await sweepFiles(env, new Date(Date.now() + 1000), new OpBudget(500));
    expect(env.R2.objects.size).toBe(1);
    expect(await open(fx.stranger, other)).toBe(200);
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('docs:') && k.includes(fx.studentId))).toEqual([]);
  });

  it('old closed requests go, but not while a file is still kept', async () => {
    const id = await asked({ keep_months: 36 });
    await sent(id);
    await call(env, fx.office, 'POST', `${ASK}/${id}/close`);
    const purge = () => purgeDocumentRequests(env.KV, '2028-01-01T00:00:00.000Z', new OpBudget(500));
    at('2029-01-01T10:00');
    expect((await purge()).deleted).toBe(0);
    at('2029-08-01T10:00');
    expect((await purge()).deleted).toBe(1);
    expect([...env.KV.store.keys()].filter((k) => k.startsWith('docs:'))).toEqual([]);
  });

  it('the handbook: every family reads it, only the office changes it', async () => {
    const file = await upload(fx.office, PDF);
    const res = await call(env, fx.office, 'POST', '/v1/admin/handbook', { title: 'School rules', file });
    expect(res.status).toBe(201);
    expect((await call(env, fx.stranger, 'GET', MINE)).body.handbook).toMatchObject([{ title: 'School rules', file: { id: file } }]);
    expect(await open(fx.stranger, file)).toBe(200);
    expect((await call(env, fx.mother, 'DELETE', `/v1/admin/handbook/${res.body.id}`)).status).toBe(403);
    expect((await call(env, fx.office, 'DELETE', `/v1/admin/handbook/${res.body.id}`)).status).toBe(200);
    expect(await open(fx.stranger, file)).toBe(404);
  });
});
