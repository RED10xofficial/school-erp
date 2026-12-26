import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { ERASURE_WAIT_DAYS, runDueErasures } from '../data-requests/erasure';
import { runRetentionCleanup } from '../retention/cleanup';

function createMemoryKv() {
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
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

type Fixture = {
  office: Auth;
  principal: Auth;
  mother: Auth;
  father: Auth;
  teacher: Auth;
  motherLink: string;
  fatherLink: string;
  studentId: string;
  threadId: string;
  /** Sent in turn by the teacher and the mother. */
  messages: string[];
};

const ROSTER = '/v1/admin/roster';
const CASES = '/v1/admin/cases';
const ACCESS = '/v1/admin/chat-access';

async function make(env: TestEnv, auth: Auth, path: string, body: unknown) {
  const res = await call(env, auth, 'POST', path, body);
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body;
}

async function seed(env: TestEnv): Promise<Fixture> {
  const office = await login(env, 'admin@classsync.school', 'web');
  const person = (kind: string, name: string) =>
    make(env, office, `${ROSTER}/${kind}`, { email: `f46.${name}@classsync.school`, display_name: name, password: PASSWORD, phone: '+919800000001' });
  const mother = await person('linked-contacts', 'mother');
  const father = await person('linked-contacts', 'father');
  const teacher = await person('teachers', 'teacher');
  await person('admins', 'head');
  const klass = await make(env, office, `${ROSTER}/classes`, { name: 'Class 5', grade: '5' });
  const division = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'A' });
  const subject = await make(env, office, `${ROSTER}/subjects`, { name: 'Maths' });
  await make(env, office, `${ROSTER}/teaching-assignments`, {
    teacher_id: teacher.id,
    class_id: klass.id,
    division_id: division.id,
    subject_id: subject.id,
    starts_on: '2026-06-01',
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
    const auth = await login(env, `f46.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, auth, 'PUT', '/v1/me/active-child', { student_id: student.id })).status).toBe(200);
    return auth;
  };
  const motherAuth = await parent('mother');
  const fatherAuth = await parent('father');
  const teacherAuth = await login(env, 'f46.teacher@classsync.school', 'mobile');
  await call(env, teacherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  const thread = await make(env, teacherAuth, '/v1/chat/threads', { student_id: student.id, subject_id: subject.id });
  const messages: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const sent = await make(env, i % 2 ? motherAuth : teacherAuth, `/v1/chat/threads/${thread.id}/messages`, { body: `message ${i}` });
    messages.push(sent.id);
  }
  return {
    office,
    principal: await login(env, 'f46.head@classsync.school', 'web'),
    mother: motherAuth,
    father: fatherAuth,
    teacher: teacherAuth,
    motherLink: student.primary_guardian.link_id,
    fatherLink: fatherLink.id,
    studentId: student.id,
    threadId: thread.id,
    messages,
  };
}

describe('F46 chat safety and complaints', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  beforeAll(async () => {
    const first = createEnv();
    fx = await seed(first);
    base = first.KV.store;
  });
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) if (!k.startsWith('rl:')) kv.store.set(k, v);
    env = createEnv('dev', kv);
  });

  async function choosePrincipal() {
    const settings = (await call(env, fx.office, 'GET', '/v1/admin/report-cards/settings')).body;
    const head = settings.accounts.find((a: { name: string }) => a.name === 'head');
    const saved = await call(env, fx.office, 'PUT', '/v1/admin/report-cards/settings', {
      school_name: 'S',
      address: 'A',
      principal_user_id: head.user_id,
    });
    expect(saved.status).toBe(200);
  }
  const report = (auth: Auth, i: number, reason = 'rude', note = '') =>
    call(env, auth, 'POST', `/v1/chat/threads/${fx.threadId}/messages/${fx.messages[i]}/report`, { reason, note });
  const concern = (auth: Auth, extra: object = {}) =>
    call(env, auth, 'POST', '/v1/linked-contact/concerns', {
      student_id: fx.studentId,
      topic: 'bullying',
      details: 'Two children tease my daughter',
      serious: false,
      ...extra,
    });
  const mine = async (auth: Auth) => (await call(env, auth, 'GET', '/v1/my-cases')).body;
  const list = async (auth: Auth) => (await call(env, auth, 'GET', CASES)).body;
  const act = (auth: Auth, id: string, body: object) => call(env, auth, 'POST', `${CASES}/${id}/action`, body);
  const open = (auth: Auth, extra: object = {}) =>
    call(env, auth, 'POST', ACCESS, { thread_id: fx.threadId, reason: 'A complaint about these messages', hidden: false, ...extra });
  const thread = async (auth: Auth) => (await call(env, auth, 'GET', `/v1/chat/threads/${fx.threadId}`)).body;

  it('a report shares the message with two on each side, not the whole chat', async () => {
    const { status, body } = await report(fx.mother, 2);
    expect(status).toBe(201);
    const row = (await call(env, fx.office, 'GET', `${CASES}/${body.id}`)).body;
    expect(row.report.messages.map((m: { body: string }) => m.body)).toEqual([0, 1, 2, 3, 4].map((i) => `message ${i}`));
    expect(row.report.messages.filter((m: { reported: boolean }) => m.reported)).toMatchObject([{ body: 'message 2', name: 'teacher' }]);
    expect(row.from).toEqual({ role: 'LinkedContact', name: 'mother', phone: '+919800000001' });
  });

  it('one report for each message, never of your own, only by someone in the chat', async () => {
    expect((await report(fx.mother, 1)).body.error.code).toBe('OWN_MESSAGE');
    expect((await report(fx.mother, 2)).status).toBe(201);
    expect((await report(fx.mother, 2)).status).toBe(409);
    // The other guardian and the teacher may report too.
    expect((await report(fx.father, 2)).status).toBe(201);
    expect((await report(fx.teacher, 1)).status).toBe(201);
    expect((await report(fx.office, 2)).status).toBe(403);
    await call(env, fx.office, 'PATCH', `${ROSTER}/student-links/${fx.fatherLink}`, { is_restricted: true });
    expect((await report(fx.father, 4)).status).toBe(403);
  });

  it('nobody but the writer sees a case in the app, and the chat does not show it', async () => {
    await report(fx.mother, 2);
    await concern(fx.mother);
    expect((await mine(fx.mother)).data).toHaveLength(2);
    expect((await mine(fx.father)).data).toEqual([]);
    expect((await mine(fx.teacher)).data).toEqual([]);
    expect(JSON.stringify(await thread(fx.teacher))).not.toContain('case_');
    for (const auth of [fx.mother, fx.teacher]) expect((await call(env, auth, 'GET', CASES)).status).toBe(403);
  });

  it('the office list holds no names of writers and no text; opening a case is recorded without its text', async () => {
    const id = (await concern(fx.mother)).body.id;
    const text = JSON.stringify(await list(fx.office));
    expect(text).toContain('Anjali Menon');
    expect(text).not.toContain('mother');
    expect(text).not.toContain('tease');
    await call(env, fx.office, 'GET', `${CASES}/${id}`);
    const audits = [...env.KV.store].filter(([k]) => k.startsWith('audit:')).map(([, v]) => v);
    expect(audits.some((v) => v.includes('safety.view_case') && v.includes(id))).toBe(true);
    expect(audits.join()).not.toContain('tease');
  });

  it('a serious case is read by the principal alone, and by the office while there is no principal', async () => {
    const id = (await concern(fx.mother, { serious: true })).body.id;
    expect((await mine(fx.mother)).has_principal).toBe(false);
    expect((await list(fx.office)).data).toHaveLength(1);
    await choosePrincipal();
    expect(await list(fx.office)).toMatchObject({ data: [], with_principal: 1 });
    expect((await call(env, fx.office, 'GET', `${CASES}/${id}`)).status).toBe(404);
    expect((await act(fx.office, id, { action: 'answer', reply: 'x' })).status).toBe(404);
    expect((await list(fx.principal)).data[0]).toMatchObject({ id, principal_only: true });
    // A message that may put a child at risk goes the same way.
    const unsafe = (await report(fx.father, 2, 'unsafe')).body.id;
    expect((await call(env, fx.office, 'GET', `${CASES}/${unsafe}`)).status).toBe(404);
    expect((await call(env, fx.principal, 'GET', `${CASES}/${unsafe}`)).status).toBe(200);
  });

  it('the family reads the answer, and can ask the principal once', async () => {
    await choosePrincipal();
    const id = (await concern(fx.mother)).body.id;
    const escalate = () => call(env, fx.mother, 'POST', `/v1/linked-contact/concerns/${id}/escalate`);
    expect((await escalate()).status).toBe(409);
    await act(fx.office, id, { action: 'handle' });
    expect((await mine(fx.mother)).data[0]).toMatchObject({ status: 'handling', can_cancel: false });
    expect((await call(env, fx.mother, 'POST', `/v1/my-cases/${id}/cancel`)).status).toBe(409);
    await act(fx.office, id, { action: 'answer', reply: 'We spoke to the class.' });
    expect((await mine(fx.mother)).data[0]).toMatchObject({ status: 'closed', can_escalate: true, replies: [{ text: 'We spoke to the class.' }] });
    expect((await call(env, fx.father, 'POST', `/v1/linked-contact/concerns/${id}/escalate`)).status).toBe(404);
    expect((await escalate()).status).toBe(200);
    expect((await list(fx.office)).data).toEqual([]);
    expect((await list(fx.principal)).data[0]).toMatchObject({ id, status: 'new', escalated: true });
    await act(fx.principal, id, { action: 'answer', reply: 'Please come and see me.' });
    const row = (await mine(fx.mother)).data[0];
    expect(row.replies).toHaveLength(2);
    expect(row.can_escalate).toBe(false);
  });

  it('the alert for an answer does not say what it is about', async () => {
    await call(env, fx.mother, 'PUT', '/v1/linked-contact/notifications/device', { token: 'StandInToken[m]', language: 'en' });
    const id = (await concern(fx.mother)).body.id;
    await act(fx.office, id, { action: 'answer', reply: 'We spoke to the class.' });
    const sent = JSON.parse(env.KV.store.get('push:outbox') ?? '[]');
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent)).toContain('"screen":"cases"');
    expect(JSON.stringify(sent)).not.toMatch(/Anjali|concern|spoke/);
  });

  it('a family whose access is paused can still complain, a restricted or removed guardian cannot', async () => {
    await call(env, fx.office, 'PATCH', `${ROSTER}/student-links/${fx.fatherLink}`, { is_restricted: true });
    expect((await concern(fx.father)).status).toBe(403);
    const key = `roster:student:${fx.studentId}`;
    const student = JSON.parse(env.KV.store.get(key)!);
    env.KV.store.set(key, JSON.stringify({ ...student, frozen: true }));
    expect((await concern(fx.mother)).status).toBe(201);
    expect((await mine(fx.mother)).data).toHaveLength(1);
  });

  it('only the principal opens a chat, with a reason, for an hour', async () => {
    expect((await open(fx.principal)).body.error.code).toBe('NO_PRINCIPAL');
    await choosePrincipal();
    expect((await open(fx.office)).status).toBe(403);
    expect((await open(fx.mother)).status).toBe(403);
    expect((await call(env, fx.office, 'GET', `${ACCESS}/students/${fx.studentId}`)).status).toBe(403);
    expect((await call(env, fx.principal, 'GET', `${ACCESS}/students/${fx.studentId}`)).body.data).toEqual([
      { thread_id: fx.threadId, subject_name: 'Maths' },
    ]);
    expect((await open(fx.principal, { reason: 'because' })).status).toBe(422);
    const { id } = (await open(fx.principal)).body;
    const messages = () => call(env, fx.principal, 'GET', `${ACCESS}/${id}/messages`);
    expect((await messages()).body.data).toHaveLength(6);
    expect((await call(env, fx.office, 'GET', `${ACCESS}/${id}/messages`)).status).toBe(403);
    const key = `chataccess:item:${id}`;
    env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), ends_at: '2020-01-01T00:00:00.000Z' }));
    expect((await messages()).status).toBe(410);
  });

  it('the family and the teacher see that the chat was opened, and why', async () => {
    await choosePrincipal();
    await open(fx.principal);
    const seen = [{ reason: 'A complaint about these messages' }];
    for (const auth of [fx.mother, fx.father, fx.teacher]) expect((await thread(auth)).school_openings).toMatchObject(seen);
    const myData = (await call(env, fx.father, 'GET', '/v1/linked-contact/my-data')).body;
    expect(myData.chat_openings).toMatchObject([{ ...seen[0], subject_name: 'Maths' }]);
  });

  it('a hidden opening is still seen by the office, without the child, until the family is told', async () => {
    await choosePrincipal();
    const { id } = (await open(fx.principal, { hidden: true })).body;
    expect((await thread(fx.mother)).school_openings).toEqual([]);
    expect((await call(env, fx.mother, 'GET', '/v1/linked-contact/my-data')).body.chat_openings).toEqual([]);
    expect((await call(env, fx.office, 'GET', ACCESS)).body.data).toMatchObject([
      { opened_by: 'head', student_name: null, subject_name: null, reason: null, hidden: true, readable: false },
    ]);
    expect((await call(env, fx.office, 'POST', `${ACCESS}/${id}/tell-family`)).status).toBe(403);
    expect((await call(env, fx.principal, 'POST', `${ACCESS}/${id}/tell-family`)).status).toBe(200);
    expect((await thread(fx.mother)).school_openings).toHaveLength(1);
  });

  it('old answered cases and openings are deleted after the chosen period; open cases are not', async () => {
    await choosePrincipal();
    const answered = (await concern(fx.mother)).body.id;
    await act(fx.office, answered, { action: 'answer', reply: 'Done' });
    const waiting = (await concern(fx.mother)).body.id;
    const opened = (await open(fx.principal)).body.id;
    expect((await call(env, fx.office, 'PUT', '/v1/admin/privacy/retention', { cases: 12 })).status).toBe(200);
    const at = (days: number) => new Date(Date.now() + days * 86_400_000);
    await runRetentionCleanup(env, at(300));
    expect((await mine(fx.mother)).data).toHaveLength(2);
    await runRetentionCleanup(env, at(400));
    expect((await mine(fx.mother)).data.map((r: { id: string }) => r.id)).toEqual([waiting]);
    expect(env.KV.store.has(`chataccess:item:${opened}`)).toBe(false);
    expect((await thread(fx.mother)).school_openings).toEqual([]);
  });

  it('erasing a child deletes ordinary cases and keeps serious ones and the record of openings', async () => {
    await choosePrincipal();
    const ordinary = (await concern(fx.mother)).body.id;
    const serious = (await concern(fx.mother, { serious: true })).body.id;
    const opened = (await open(fx.principal)).body.id;
    const request = await call(env, fx.mother, 'POST', '/v1/linked-contact/data-requests', {
      student_id: fx.studentId,
      type: 'erasure',
      details: '',
    });
    const path = `/v1/admin/privacy/requests/${request.body.id}/erasure`;
    expect((await call(env, fx.office, 'GET', path)).body.deletes.cases).toBe(1);
    expect((await call(env, fx.office, 'POST', path, { reply: 'Agreed' })).status).toBe(201);
    await runDueErasures(env, new Date(Date.now() + (ERASURE_WAIT_DAYS + 1) * 86_400_000));
    expect(env.KV.store.has(`case:item:${ordinary}`)).toBe(false);
    expect(env.KV.store.has(`case:item:${serious}`)).toBe(true);
    expect(env.KV.store.has(`chataccess:item:${opened}`)).toBe(true);
    expect((await list(fx.principal)).data.map((r: { id: string }) => r.id)).toEqual([serious]);
    expect((await call(env, fx.principal, 'GET', `${CASES}/${serious}`)).status).toBe(200);
  });
});
