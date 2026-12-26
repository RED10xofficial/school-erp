import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';
import { marksEntryKey } from '../marks/marks-entry-keys';
import { AI_NOTICE_VERSION } from './consent-store';
import * as providers from './provider';
import type { AiPayload } from './provider';
import { hasIdentifier, isLatinOnly, scrubText } from './redaction';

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
const ASK = { topic: 'overview', language: 'en' };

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

function mockProvider(complete: (p: AiPayload) => Promise<string>) {
  return vi.spyOn(providers, 'aiProvider').mockReturnValue({ name: 'demo', complete });
}

describe('F16 AI progress assistant', () => {
  let env: TestEnv;
  let fx: Fixture;
  let logs: string[];

  beforeEach(async () => {
    logs = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => void logs.push(String(line)));
    env = createEnv();
    fx = await seed(env, 'ADM7431');
  });
  afterEach(() => vi.restoreAllMocks());

  async function ready(feedback = 'Works hard.') {
    await setSwitch(env, fx.admin, true);
    expect((await accept(env, fx.parentA, fx.studentId)).status).toBe(200);
    await addMarks(env, fx, 'one', feedback);
  }

  it('flag: off by default, admin only, and blocks ask and consent', async () => {
    expect((await call(env, fx.admin, 'GET', '/v1/admin/ai/settings')).body.enabled).toBe(false);
    expect((await call(env, fx.parentA, 'GET', AI)).body.available).toBe(false);
    expect((await accept(env, fx.parentA, fx.studentId)).body.error.code).toBe('AI_DISABLED');
    const ask = await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK);
    expect([ask.status, ask.body.error.code]).toEqual([403, 'AI_DISABLED']);
    expect((await setSwitch(env, fx.parentA, true)).status).toBe(403);
  });

  it('[AC 1] the provider runs only on an explicit ask', async () => {
    const complete = vi.fn(async () => 'ok');
    mockProvider(complete);
    await ready();
    await call(env, fx.parentA, 'GET', AI);
    await call(env, fx.parentA, 'GET', '/v1/linked-contact/dashboard');
    expect(complete).not.toHaveBeenCalled();
    await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('[AC 2/3] nobody can ask before the primary guardian agrees; then both guardians can', async () => {
    await setSwitch(env, fx.admin, true);
    await addMarks(env, fx, 'one', 'Good.');
    for (const parent of [fx.parentA, fx.parentB]) {
      const res = await call(env, parent, 'POST', `${AI}/ask`, ASK);
      expect([res.status, res.body.error.code]).toEqual([403, 'AI_CONSENT_REQUIRED']);
    }
    expect((await accept(env, fx.parentB, fx.studentId)).body.error.code).toBe('NOT_PRIMARY_GUARDIAN');
    expect((await accept(env, fx.parentA, 'another-child')).body.error.code).toBe('CHILD_CHANGED');
    const accepted = await accept(env, fx.parentA, fx.studentId);
    expect(accepted.body).toMatchObject({ available: true, consent: { status: 'accepted' } });
    for (const parent of [fx.parentA, fx.parentB]) {
      const res = await call(env, parent, 'POST', `${AI}/ask`, ASK);
      expect(res.status).toBe(200);
      expect(res.body.reply).toContain('Maths one');
    }
  });

  it('[AC 4/5/7] sends bands and scrubbed feedback only: no names, ids or exact marks', async () => {
    let sent = '';
    mockProvider(async (payload) => {
      sent = JSON.stringify(payload);
      return 'ok';
    });
    await ready('Anjali did well. MENON\'s work with Priya improved. Call 98470 12345 or a@b.com, no. ADM7431.');
    expect((await call(env, fx.parentB, 'POST', `${AI}/ask`, ASK)).status).toBe(200);
    expect(sent).toContain('the student did well');
    expect(sent).toContain('"band":"high"');
    for (const secret of ['anjali', 'menon', 'priya', '98470', 'a@b.com', 'adm7431', '87', fx.studentId.toLowerCase()]) {
      expect(sent.toLowerCase()).not.toContain(secret);
    }
  });

  it('reads marks published for a named exam (F20)', async () => {
    await setSwitch(env, fx.admin, true);
    await accept(env, fx.parentA, fx.studentId);
    const exam = await call(env, fx.admin, 'POST', '/v1/admin/defined-exams', { name: 'Term 1', sort_order: 1 });
    expect(exam.status).toBe(201);
    await addMarks(env, fx, 'exam', 'Neat work.', exam.body.id, 50);
    const res = await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK);
    expect(res.body.reply).toContain('Maths exam could use some extra practice');
  });

  it('[AC 7] aborts when a name survives scrubbing, and sends nothing', async () => {
    const complete = vi.fn(async () => 'ok');
    mockProvider(complete);
    await ready('A n j a l i should read more.');
    const res = await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK);
    expect([res.status, res.body.error.code]).toEqual([422, 'AI_SCRUB_FAILED']);
    expect(complete).not.toHaveBeenCalled();
  });

  it('feedback in another script than the name is left out, not sent unchecked', async () => {
    let sent = '';
    mockProvider(async (payload) => {
      sent = JSON.stringify(payload);
      return 'ok';
    });
    await ready('അഞ്ജലി നന്നായി പഠിക്കുന്നു');
    expect((await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK)).status).toBe(200);
    expect(sent).toContain('"feedback":null');
    expect(sent).not.toMatch(/[\u0D00-\u0D7F]/);
  });

  it('[AC 6] withdrawing blocks at once, even with the switch off; agreeing again works', async () => {
    await ready();
    expect((await call(env, fx.parentB, 'DELETE', `${AI}/consent`)).body.error.code).toBe('NOT_PRIMARY_GUARDIAN');
    await setSwitch(env, fx.admin, false);
    expect((await call(env, fx.parentA, 'DELETE', `${AI}/consent`)).body.consent.status).toBe('withdrawn');
    await setSwitch(env, fx.admin, true);
    expect((await call(env, fx.parentB, 'POST', `${AI}/ask`, ASK)).body.error.code).toBe('AI_CONSENT_REQUIRED');
    await accept(env, fx.parentA, fx.studentId);
    expect((await call(env, fx.parentB, 'POST', `${AI}/ask`, ASK)).status).toBe(200);
  });

  it('[AC 6] freeze blocks, and consent does not come back with the same or a new primary guardian', async () => {
    await ready();
    await call(env, fx.admin, 'POST', `/v1/admin/roster/student-links/${fx.primaryLinkId}/revoke-primary`);
    const frozen = await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK);
    expect([frozen.status, frozen.body.error.code]).toEqual([403, 'FROZEN']);
    for (const contactId of [fx.contactIds[0], fx.contactIds[1]]) {
      const res = await call(env, fx.admin, 'POST', `/v1/admin/roster/students/${fx.studentId}/reassign-primary`, {
        linked_contact_id: contactId,
        consent_purpose: 'processing',
      });
      expect(res.status).toBe(200);
      const parent = contactId === fx.contactIds[0] ? fx.parentA : fx.parentB;
      expect((await call(env, parent, 'POST', `${AI}/ask`, ASK)).body.error.code).toBe('AI_CONSENT_REQUIRED');
      await accept(env, parent, fx.studentId);
      expect((await call(env, parent, 'POST', `${AI}/ask`, ASK)).status).toBe(200);
    }
  });

  it('[AC 8] asking without an active child returns 422', async () => {
    await setSwitch(env, fx.admin, true);
    const parent = await login(env, 'ai.a.ADM7431@classsync.school', 'mobile');
    await call(env, parent, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, parent, 'POST', `${AI}/ask`, ASK)).status).toBe(422);
  });

  it('[AC 9] a provider error gives a safe message; logs and audit hold no names or content', async () => {
    await ready('Anjali is careful.');
    mockProvider(async () => {
      throw new Error('upstream said: the student is careful, Anjali');
    });
    logs.length = 0;
    const res = await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK);
    expect([res.status, res.body.error.code]).toEqual([502, 'AI_PROVIDER_ERROR']);
    expect(JSON.stringify(res.body) + logs.join()).not.toMatch(/upstream|careful|Anjali/);
    const events = (await listAuditEvents(env.KV as never)).filter((e) => e.action.startsWith('ai.'));
    expect(events.find((e) => e.action === 'ai.ask')?.meta).toMatchObject({ outcome: 'provider_error' });
    expect(JSON.stringify(events)).not.toMatch(/careful|Anjali/);
  });

  it('nothing published gives AI_NO_DATA; unknown topics are rejected', async () => {
    await setSwitch(env, fx.admin, true);
    await accept(env, fx.parentA, fx.studentId);
    expect((await call(env, fx.parentA, 'POST', `${AI}/ask`, ASK)).body.error.code).toBe('AI_NO_DATA');
    expect((await call(env, fx.parentA, 'POST', `${AI}/ask`, { topic: 'free text', language: 'en' })).status).toBe(422);
  });

  it('the demo provider is refused in production', () => {
    expect(providers.aiProvider({ ENVIRONMENT: 'production' })).toBeNull();
    expect(providers.aiProvider({ ENVIRONMENT: 'staging' })?.name).toBe('demo');
  });

  it('admin sees who agreed', async () => {
    await ready();
    const res = await call(env, fx.admin, 'GET', '/v1/admin/ai/consents');
    expect(res.body.data).toContainEqual(
      expect.objectContaining({ student_id: fx.studentId, primary_guardian: 'Parent a', status: 'accepted' }),
    );
  });
});

describe('F16 redaction', () => {
  const ids = { studentName: 'Ann José K', admissionNo: 'A-101', otherNames: ['Ravi Das'] };

  it.each([
    ['Ann plans ahead', 'the student plans ahead'],
    ['ANN JOSÉ and Jose', 'the student and the student'],
    ['Ravi helped', 'someone helped'],
    ['Roll A-101 here', 'Roll [removed] here'],
    ['scored 87 in 2 tests', 'scored 87 in 2 tests'],
  ])('%s', (input, expected) => {
    expect(scrubText(input, ids)).toBe(expected);
    expect(hasIdentifier(expected, ids)).toBe(false);
  });

  it.each(['J-o-s-é is kind', 'J o s e is kind', 'call 98470-12345', 'x@y', 'josekutty'])('flags %s', (text) => {
    expect(hasIdentifier(text, ids)).toBe(true);
  });

  it('knows Latin text from Malayalam', () => {
    expect(isLatinOnly('José, 9/10!')).toBe(true);
    expect(isLatinOnly('good അഞ്ജലി')).toBe(false);
  });
});
