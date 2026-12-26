import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { AI_NOTICE_VERSION } from './consent-store';
import { marksEntryKey } from '../marks/marks-entry-keys';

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
    async list({ prefix = '' }: { prefix?: string } = {}) {
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true as const };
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
      email: `ai.${who}.${tag}@classsync.school`,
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


const AI = '/v1/linked-contact/ai';

const setSwitch = (env: TestEnv, admin: Auth, enabled: boolean) =>
  call(env, admin, 'PUT', '/v1/admin/ai/settings', { enabled });
const accept = (env: TestEnv, parent: Auth, studentId: string) =>
  call(env, parent, 'POST', `${AI}/consent`, { student_id: studentId, accepted: true, notice_version: AI_NOTICE_VERSION });

/** Published marks with feedback, written where F9/F20 keep them. */
async function addMarks(env: TestEnv, fx: Fixture, tag: string, feedback: string, examId?: string, score = 87) {
  const subject = (await call(env, fx.admin, 'POST', '/v1/admin/roster/subjects', { name: `Maths ${tag}` })).body;
  const teacher = await call(env, fx.admin, 'POST', '/v1/admin/roster/teachers', {
    email: `ai.t.${tag}@classsync.school`,
    display_name: 'Priya Nambiar',
    password: PASSWORD,
  });
  expect(teacher.status).toBe(201);
  const assignment = await call(env, fx.admin, 'POST', '/v1/admin/roster/teaching-assignments', {
    teacher_id: teacher.body.id,
    class_id: fx.classId,
    division_id: fx.divisionId,
    subject_id: subject.id,
    starts_on: '2026-01-01',
  });
  expect(assignment.status).toBe(201);
  const at = new Date().toISOString();
  await env.KV.put(
    marksEntryKey(assignment.body.id, fx.studentId, examId),
    JSON.stringify({
      student_id: fx.studentId,
      assignment_id: assignment.body.id,
      score,
      feedback,
      status: 'published',
      published_at: at,
      updated_at: at,
    }),
  );
}

async function setup() {
  const env = createEnv();
  const fx = await seed(env, 'f60');
  await addMarks(env, fx, 'f60', 'Revise fractions', undefined, 45);
  const teacher = await login(env, 'ai.t.f60@classsync.school', 'mobile');
  await call(env, teacher, 'POST', '/v1/mode', { mode: 'Teacher' });
  const classes = await call(env, teacher, 'GET', '/v1/teacher/homework');
  const assignmentId = classes.body.data[0].assignment_id as string;
  const subjects = await call(env, fx.admin, 'GET', '/v1/admin/roster/subjects');
  const list = subjects.body.items as Array<{ id: string; name: string }>;
  const subjectId = list.find((s) => s.name === 'Maths f60')!.id;
  await setSwitch(env, fx.admin, true);
  return { env, fx, teacher, assignmentId, subjectId };
}

const DRAFTS = '/v1/teacher/ai/drafts';

describe('F60 AI help for teachers and parents', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    t = await setup();
  });

  const ask = () => call(t.env, t.fx.parentA, 'POST', `${AI}/ask`, { topic: 'subjects', language: 'en' });
  const draft = (body: Record<string, unknown>) =>
    call(t.env, t.teacher, 'POST', DRAFTS, { assignment_id: t.assignmentId, subject_id: t.subjectId, language: 'en', ...body });
  const correct = (body: { hidden: boolean; note: string }) =>
    call(t.env, t.teacher, 'PUT', `/v1/teacher/ai/insights/${t.assignmentId}/${t.fx.studentId}`, body);

  it('tells the parent which subject to talk to the teacher about', async () => {
    await accept(t.env, t.fx.parentA, t.fx.studentId);
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.body.concerns).toEqual([{ subject_id: expect.any(String), subject_name: 'Maths f60' }]);
    expect(res.body.notes).toEqual([]);
    expect(res.body.practice).toEqual([]);
  });

  it('counts one mark per subject, the newest, when two teachers share it', async () => {
    await accept(t.env, t.fx.parentA, t.fx.studentId);
    const second = (await call(t.env, t.fx.admin, 'POST', '/v1/admin/roster/teachers', {
      email: 'ai.t2.f60@classsync.school',
      display_name: 'Second Teacher',
      password: PASSWORD,
    })).body as { id: string };
    const assignment = await call(t.env, t.fx.admin, 'POST', '/v1/admin/roster/teaching-assignments', {
      teacher_id: second.id,
      class_id: t.fx.classId,
      division_id: t.fx.divisionId,
      subject_id: t.subjectId,
      starts_on: '2026-01-01',
    });
    expect(assignment.status).toBe(201);
    const later = new Date(Date.now() + 60_000).toISOString();
    await t.env.KV.put(
      marksEntryKey(assignment.body.id, t.fx.studentId),
      JSON.stringify({ student_id: t.fx.studentId, assignment_id: assignment.body.id, score: 90, status: 'published', published_at: later, updated_at: later }),
    );
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.body.concerns).toEqual([]);
  });

  it('lets the teacher hide a subject and add a note before the parent sees it', async () => {
    await accept(t.env, t.fx.parentA, t.fx.studentId);
    const list = await call(t.env, t.teacher, 'GET', `/v1/teacher/ai/insights/${t.assignmentId}`);
    expect(list.body.data).toMatchObject([{ student_id: t.fx.studentId, band: 'fair', hidden: false, note: '' }]);

    expect((await correct({ hidden: true, note: 'Much better this week.' })).status).toBe(200);
    const res = await ask();
    // Nothing else is published, so only the teacher's own note is left to tell.
    expect(res.status).toBe(200);
    expect(res.body.reply).not.toContain('fractions');
    expect(res.body.concerns).toEqual([]);
    expect(res.body.notes).toEqual([{ subject_name: 'Maths f60', note: 'Much better this week.' }]);
  });

  it('drafts for a teacher without sending or saving anything', async () => {
    for (const body of [
      { kind: 'message', purpose: 'meet' },
      { kind: 'paper', topic: 'Fractions', difficulty: 'easy', questions: 5 },
      { kind: 'lesson', topic: 'Fractions', minutes: 40 },
    ]) {
      const res = await draft(body);
      expect(res.status, body.kind).toBe(200);
      expect(res.body.draft.length).toBeGreaterThan(20);
    }
  });

  it('keeps names out of a topic and needs consent for a remark', async () => {
    expect((await draft({ kind: 'lesson', topic: 'Help for Anjali', minutes: 40 })).body.error.code).toBe('AI_NAME_IN_TEXT');

    const remark = { kind: 'remark', student_id: t.fx.studentId, score: 45 };
    expect((await draft(remark)).body.error.code).toBe('AI_CONSENT_REQUIRED');
    await accept(t.env, t.fx.parentA, t.fx.studentId);
    const res = await draft(remark);
    expect(res.status).toBe(200);
    expect(res.body.draft).not.toContain('Anjali');
  });

  it('drafts only while the school has AI help on, and only for own classes', async () => {
    await setSwitch(t.env, t.fx.admin, false);
    expect((await draft({ kind: 'message', purpose: 'praise' })).body.error.code).toBe('AI_DISABLED');
    const other = await call(t.env, t.teacher, 'GET', '/v1/teacher/ai/insights/nope');
    expect(other.body.error.code).toBe('NOT_ASSIGNED');
    expect((await call(t.env, t.fx.parentA, 'GET', '/v1/teacher/ai')).status).toBe(403);
  });

  it('lists the topics a class found hard, hardest first, without naming anyone', async () => {
    const path = `/v1/teacher/ai/topics/${t.assignmentId}`;
    const add = (topic: string, struggled: number) =>
      call(t.env, t.teacher, 'POST', path, { topic, struggled, total: 30 });
    await add('Fractions', 6);
    await add('Decimals', 18);
    const res = await add('fractions', 24);
    expect(res.body.data.map((i: { topic: string }) => i.topic)).toEqual(['fractions', 'Decimals']);
    expect((await add('Angles', 31)).status).toBe(422);
    const removed = await call(t.env, t.teacher, 'DELETE', `${path}/${res.body.data[0].id}`);
    expect(removed.body.data).toHaveLength(1);
  });
});
