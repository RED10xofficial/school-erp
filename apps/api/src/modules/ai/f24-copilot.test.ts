import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';
import { checkCommandText, splitCommand } from './copilot-guard';
import * as providers from './copilot-provider';
import { copilotProvider, parseDates, type CopilotPayload } from './copilot-provider';

function createMemoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    get: async (key: string | string[]): Promise<any> => // eslint-disable-line @typescript-eslint/no-explicit-any
      Array.isArray(key) ? new Map(key.map((k) => [k, store.get(k) ?? null])) : (store.get(key) ?? null),
    put: async (key: string, value: string) => void store.set(key, value),
    delete: async (key: string) => void store.delete(key),
    list: async ({ prefix = '' }: { prefix?: string } = {}) => ({
      keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })),
      list_complete: true,
    }),
  };
}

type TestEnv = Env & { KV: KVNamespace & { store: Map<string, string> } };
type Auth = Record<string, string>;

function createEnv(environment: Env['ENVIRONMENT'] = 'dev', kv: unknown = createMemoryKv()): TestEnv {
  return { ENVIRONMENT: environment, DB: {} as D1Database, KV: kv as TestEnv['KV'], R2: {} as R2Bucket };
}

const PASSWORD = 'CorrectHorseBattery1!';
const BASE = '/v1/admin/copilot';

async function call(env: TestEnv, auth: Auth, method: string, path: string, body?: unknown) {
  const res = await app.request(
    path,
    {
      method,
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** Admins sign in on the web only, parents on the phone app only. */
async function login(env: TestEnv, identifier: string, client: 'web' | 'mobile' = 'web'): Promise<Auth> {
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
  if (client === 'web') return { Cookie: (res.headers.get('Set-Cookie') ?? '').split(';')[0]! };
  return { Authorization: `Bearer ${((await res.json()) as { access_token: string }).access_token}` };
}

/** Class 5 (A, B) with one student in each division. */
async function seed(env: TestEnv) {
  const admin = await login(env, 'admin@classsync.school');
  const contact = (
    await call(env, admin, 'POST', '/v1/admin/roster/linked-contacts', {
      email: 'cop.parent@classsync.school',
      display_name: 'Lakshmi Varma',
      password: PASSWORD,
    })
  ).body;
  const klass = (await call(env, admin, 'POST', '/v1/admin/roster/classes', { name: 'Class 5', grade: '5' })).body;
  const students: string[] = [];
  const divisions: string[] = [];
  for (const [name, division, no] of [['Anjali Menon', 'A', 'ADM-501'], ['Rahul Das', 'B', 'ADM-502']]) {
    const div = (await call(env, admin, 'POST', `/v1/admin/roster/classes/${klass.id}/divisions`, { name: division })).body;
    divisions.push(div.id);
    const student = await call(env, admin, 'POST', '/v1/admin/roster/students', {
      name,
      admission_no: no,
      class_id: klass.id,
      division_id: div.id,
      primary_guardian: { linked_contact_id: contact.id },
    });
    expect(student.status).toBe(201);
    students.push(student.body.id);
  }
  await call(env, admin, 'PUT', `${BASE}/settings`, { enabled: true });
  return { admin, classId: klass.id as string, divisions, students };
}

const ask = (env: TestEnv, auth: Auth, message: string) => call(env, auth, 'POST', `${BASE}/messages`, { message });
const approve = (env: TestEnv, auth: Auth, id: string, body: unknown) =>
  call(env, auth, 'POST', `${BASE}/proposals/${id}/approve`, body);
const announcements = async (env: TestEnv, auth: Auth) =>
  (await call(env, auth, 'GET', '/v1/admin/announcements')).body.data as Array<Record<string, unknown>>;

describe('F24 command rules', () => {
  const payload = (command: string): CopilotPayload => ({
    command,
    today: '2026-12-22',
    classes: [
      { name: 'Class 1', divisions: ['A'] },
      { name: 'Class 5', divisions: ['A', 'B'] },
      { name: 'Class 10', divisions: ['A'] },
    ],
  });
  const interpret = (command: string) => copilotProvider({ ENVIRONMENT: 'dev' })!.interpret(payload(command));
  const whole = { class_name: null, division_name: null };

  it.each([
    ['How many students are absent today?', { kind: 'question', topic: 'attendance_today', ...whole }],
    ['Attendance today for class 5B', { kind: 'question', topic: 'attendance_today', class_name: 'Class 5', division_name: 'B' }],
    ['Show pending leave requests', { kind: 'question', topic: 'pending_leave', ...whole }],
    ['How many overdue fees', { kind: 'question', topic: 'overdue_fees', ...whole }],
    ['Open bus requests', { kind: 'question', topic: 'bus_requests', ...whole }],
    ['Announce to all parents', { kind: 'announce', audience: 'parents', ...whole }],
    ['Announce to all teachers', { kind: 'announce', audience: 'teachers', ...whole }],
    ['Send class 5 a message', { kind: 'announce', audience: 'parents', class_name: 'Class 5', division_name: null }],
    ['Announce to Class 10', { kind: 'announce', audience: 'parents', class_name: 'Class 10', division_name: null }],
    ['Remind parents with overdue fees', { kind: 'fee_reminder', min_days_overdue: 1, ...whole }],
    ['Remind class 5 about fees more than 7 days overdue', { kind: 'fee_reminder', min_days_overdue: 8, class_name: 'Class 5', division_name: null }],
    ['Add a holiday on 25 December', { kind: 'event', holiday: true, start_date: '2026-12-25', end_date: '2026-12-25', ...whole }],
    ['ഇന്നത്തെ ഹാജർ', { kind: 'question', topic: 'attendance_today', ...whole }],
    ['തീർപ്പാക്കാത്ത അവധി അപേക്ഷകൾ എത്ര', { kind: 'question', topic: 'pending_leave', ...whole }],
    ['എല്ലാ രക്ഷിതാക്കൾക്കും അറിയിപ്പ്', { kind: 'announce', audience: 'parents', ...whole }],
    ['നാളെ അവധി ചേർക്കുക', { kind: 'event', holiday: true, start_date: '2026-12-23', end_date: '2026-12-23', ...whole }],
  ])('understands "%s"', async (command, expected) => {
    expect(await interpret(command)).toEqual(expected);
  });

  it.each(['Announce to class 5b', 'Announce to class 5 b', 'Announce to 5-B', 'Announce to class 5 division B', 'Announce to Class 5 B'])(
    'keeps "%s" to one division',
    async (command) => {
      expect(await interpret(command)).toMatchObject({ kind: 'announce', class_name: 'Class 5', division_name: 'B' });
    },
  );

  it.each([
    ['Announce to class 9', 'class_not_found'],
    ['Announce to class 5 C', 'class_not_found'],
    ['Announce to 5c', 'class_not_found'],
    ['Announce to class 1 and class 5', 'need_audience'],
    ['Announce to class 5 and 6', 'need_audience'],
    ['Announce to class 5 A and B', 'need_audience'],
    ['Announce to parents and teachers', 'need_audience'],
    ['Announce tomorrow', 'need_audience'],
    ['Announce to all parents except class 5', 'not_understood'],
    ['Cancel the holiday and tell parents', 'not_understood'],
    ['How many absent yesterday', 'not_understood'],
    ['Pending leave for class 5', 'whole_school_only'],
    ['Write a poem', 'not_understood'],
  ])('never guesses for "%s"', async (command, reason) => {
    expect(await interpret(command)).toEqual({ kind: 'unclear', reason });
  });

  it('reads dates, and leaves unclear ones for the admin', () => {
    const on = (text: string) => parseDates(text, '2026-12-22');
    expect(on('5 January')).toEqual({ start: '2027-01-05', end: '2027-01-05' });
    expect(on('24 to 28 December')).toEqual({ start: '2026-12-24', end: '2026-12-28' });
    expect(on('December 25th, 2026').start).toBe('2026-12-25');
    expect(on('25/12/2026').start).toBe('2026-12-25');
    expect(on('2026-02-30').start).toBeNull();
    expect(on('31 June').start).toBeNull();
    expect(on('day after tomorrow').start).toBeNull();
    expect(on('add a holiday').start).toBeNull();
  });

  it('splits off the message text, but not at a time of day', () => {
    expect(splitCommand('Tell parents: Meet Anjali: 10:30')).toEqual({ command: 'Tell parents', content: 'Meet Anjali: 10:30' });
    expect(splitCommand('Add event at 10:30 tomorrow').content).toBe('');
    expect(splitCommand('Announce to class 5: PTM')).toEqual({ command: 'Announce to class 5', content: 'PTM' });
  });

  it('spots names, contact details and words it cannot check', () => {
    const check = (text: string) => checkCommandText(text, ['Anjali Menon', 'April Parent', 'Jo K'], ['ADM-501', '12']);
    for (const text of ["tell Anjali's parents", 'tell A n j a l i', 'tell An-jali', 'TELL MENON', 'tell ÁNJALI', 'about adm-501', 'call 98470 12345', 'mail a@b.com', 'tell Jo']) {
      expect(check(text), text).toBe('personal');
    }
    expect(check('അഞ്ജലിയുടെ രക്ഷിതാക്കൾക്ക് അറിയിപ്പ്')).toBe('unreadable');
    for (const text of ['tell parents', 'holiday on 12 April', 'holiday on 2026-12-25', 'holiday 25-12-2026', 'ഇന്നത്തെ ഹാജർ']) {
      expect(check(text), text).toBe('ok');
    }
  });
});

describe('F24 copilot API', () => {
  let env: TestEnv;
  let fx: Awaited<ReturnType<typeof seed>>;

  beforeEach(async () => {
    env = createEnv();
    fx = await seed(env);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function secondAdmin(): Promise<Auth> {
    await call(env, fx.admin, 'POST', '/v1/admin/roster/admins', {
      email: 'cop.admin2@classsync.school',
      display_name: 'Second Office',
      password: PASSWORD,
    });
    return login(env, 'cop.admin2@classsync.school');
  }

  it('is off by default, separate from the parent AI switch, and Admin only', async () => {
    const fresh = createEnv();
    const admin = await login(fresh, 'admin@classsync.school');
    await call(fresh, admin, 'PUT', '/v1/admin/ai/settings', { enabled: true });
    expect((await call(fresh, admin, 'GET', `${BASE}/settings`)).body).toMatchObject({ enabled: false, provider: 'demo' });
    expect((await ask(fresh, admin, 'Open bus requests')).body.error.code).toBe('COPILOT_DISABLED');

    const parent = await login(env, 'cop.parent@classsync.school', 'mobile');
    expect((await ask(env, parent, 'Open bus requests')).status).toBe(403);
    expect((await call(env, {}, 'GET', `${BASE}/settings`)).status).toBe(401);
  });

  it('is refused in production, where no real AI is connected', async () => {
    const production = createEnv('production', env.KV);
    // Demo accounts do not work outside dev, so this needs a real one.
    expect((await ask(production, await secondAdmin(), 'Open bus requests')).status).toBe(503);
  });

  it('answers from school data with counts only', async () => {
    const today = await ask(env, fx.admin, 'How many absent today?');
    expect(today.body).toEqual({
      kind: 'answer',
      topic: 'attendance_today',
      class_label: null,
      data: { total: 2, present: 0, absent: 0, leave: 0, unmarked: 2 },
    });
    expect((await ask(env, fx.admin, 'Attendance today for class 5 B')).body).toMatchObject({
      class_label: 'Class 5 B',
      data: { total: 1 },
    });
    expect((await ask(env, fx.admin, 'Pending leave')).body.data).toEqual({ count: 0 });
    expect((await ask(env, fx.admin, 'Bus requests')).body.data).toEqual({ count: 0 });
  });

  it('sends nothing until approved, then sends exactly what the admin approved, once', async () => {
    const res = await ask(env, fx.admin, 'Announce to class 5 A: Sports day on Friday\nBring water.');
    expect(res.body.proposal).toMatchObject({
      action: { type: 'announce', audience: 'division', class_label: 'Class 5 A', division_id: fx.divisions[0] },
      // The guardian, and the demo parent that dev links to every new student.
      reach: { delivered: 2, skipped: 0 },
      draft: { title: 'Sports day on Friday', body: 'Sports day on Friday\nBring water.' },
    });
    expect(await announcements(env, fx.admin)).toHaveLength(0);

    const id = res.body.proposal.id;
    const edited = { title: 'Sports day', body: 'Bring water and a cap.' };
    const both = await Promise.all([approve(env, fx.admin, id, edited), approve(env, fx.admin, id, edited)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const sent = await announcements(env, fx.admin);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ ...edited, audience: 'division', division_id: fx.divisions[0] });
  });

  it('does not let approval change who gets it', async () => {
    const { id } = (await ask(env, fx.admin, 'Announce to class 5 A: Hi')).body.proposal;
    await approve(env, fx.admin, id, { title: 'Hi', body: 'Hi', audience: 'school', class_id: null });
    expect((await announcements(env, fx.admin))[0]).toMatchObject({ audience: 'division' });
  });

  it('keeps a proposal open after a validation error, and closes it on reject', async () => {
    const { id } = (await ask(env, fx.admin, 'Announce to all teachers')).body.proposal;
    expect((await approve(env, fx.admin, id, { title: '', body: '' })).status).toBe(422);
    expect((await call(env, fx.admin, 'POST', `${BASE}/proposals/${id}/reject`)).status).toBe(204);
    expect((await approve(env, fx.admin, id, { title: 'a', body: 'b' })).body.error.code).toBe('PROPOSAL_CLOSED');
    expect(await announcements(env, fx.admin)).toHaveLength(0);
  });

  it('expires proposals, and hides them from other admins', async () => {
    const { id } = (await ask(env, fx.admin, 'Announce to all parents: Hi')).body.proposal;
    const other = await secondAdmin();
    expect((await approve(env, other, id, { title: 'a', body: 'b' })).status).toBe(404);

    vi.useFakeTimers({ now: Date.now() + 16 * 60_000, toFake: ['Date'] });
    expect((await approve(env, fx.admin, id, { title: 'a', body: 'b' })).body.error.code).toBe('PROPOSAL_EXPIRED');
  });

  it('stops approvals when the switch is turned off, but still allows reject', async () => {
    const { id } = (await ask(env, fx.admin, 'Announce to all parents: Hi')).body.proposal;
    await call(env, fx.admin, 'PUT', `${BASE}/settings`, { enabled: false });
    expect((await approve(env, fx.admin, id, { title: 'a', body: 'b' })).status).toBe(403);
    expect((await call(env, fx.admin, 'POST', `${BASE}/proposals/${id}/reject`)).status).toBe(204);
  });

  it('adds an approved holiday to the calendar', async () => {
    const res = await ask(env, fx.admin, 'Add a holiday on 2027-01-26: Republic Day');
    expect(res.body.proposal).toMatchObject({
      action: { type: 'event', holiday: true, class_id: null },
      reach: null,
      draft: { title: 'Republic Day', body: '', start_date: '2027-01-26', end_date: '2027-01-26' },
    });
    const { id } = res.body.proposal;
    expect((await approve(env, fx.admin, id, { title: 'Republic Day', body: '' })).status).toBe(422);
    const ok = await approve(env, fx.admin, id, { title: 'Republic Day', body: '', start_date: '2027-01-26' });
    expect(ok.status).toBe(200);
    const events = (await call(env, fx.admin, 'GET', '/v1/admin/calendar/events')).body.data;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'holiday', scope: 'school', start_date: '2027-01-26', published: true });
  });

  it('proposes a fee reminder only when someone is overdue', async () => {
    expect((await ask(env, fx.admin, 'Remind parents with overdue fees')).body).toEqual({ kind: 'clarify', reason: 'no_overdue' });
    const due = await call(env, fx.admin, 'POST', '/v1/admin/fees/dues', {
      student_id: fx.students[0],
      title: 'Term fee',
      amount_paise: 100000,
      due_date: '2026-01-01',
    });
    expect(due.status).toBe(201);
    expect((await ask(env, fx.admin, 'How many overdue fees')).body.data).toEqual({ count: 1 });
    const res = await ask(env, fx.admin, 'Remind class 5 parents with overdue fees');
    expect(res.body.proposal).toMatchObject({ action: { type: 'fee_reminder', class_id: fx.classId }, reach: { delivered: 2 } });
    await approve(env, fx.admin, res.body.proposal.id, { title: 'Fees', body: 'Please pay' });
    expect((await announcements(env, fx.admin))[0]).toMatchObject({ audience: 'fee_overdue', class_id: fx.classId });
  });

  it('never gives the AI step names or message text, and never stores or audits them', async () => {
    const seen: CopilotPayload[] = [];
    const real = copilotProvider({ ENVIRONMENT: 'dev' })!;
    vi.spyOn(providers, 'copilotProvider').mockReturnValue({
      name: 'demo',
      interpret: (p) => {
        seen.push(p);
        return real.interpret(p);
      },
    });
    expect((await ask(env, fx.admin, "Tell Anjali's parents: hello")).body).toEqual({ kind: 'clarify', reason: 'personal' });
    expect(seen).toHaveLength(0);

    const res = await ask(env, fx.admin, 'Announce to class 5: Well done Anjali Menon');
    expect(res.body.proposal.draft.body).toBe('Well done Anjali Menon');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.command).toBe('Announce to class 5');
    expect(JSON.stringify(seen)).not.toMatch(/Anjali|Menon|Well done|_/);
    expect(env.KV.store.get(`ai:copilot:proposal:${res.body.proposal.id}`)).not.toContain('Well done');

    await approve(env, fx.admin, res.body.proposal.id, { title: 'Well done', body: 'Anjali' });
    const audits = await listAuditEvents(env.KV);
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining(['ai.copilot_settings', 'ai.copilot_propose', 'ai.copilot_execute', 'admin_announce.create']),
    );
    expect(JSON.stringify(audits.filter((a) => /copilot|announce/.test(a.action)))).not.toMatch(/Anjali|Well done/);
  });

  it.each([
    ['free text', 'Sure, sent!'],
    ['an unknown action', { kind: 'delete_student' }],
    ['a crash', null],
  ])('refuses %s from the provider', async (_label, output) => {
    vi.spyOn(providers, 'copilotProvider').mockReturnValue({
      name: 'demo',
      interpret: async () => {
        if (output === null) throw new Error('boom');
        return output;
      },
    });
    expect((await ask(env, fx.admin, 'Announce to all parents')).status).toBe(502);
  });

  it('does not trust a class the provider made up', async () => {
    vi.spyOn(providers, 'copilotProvider').mockReturnValue({
      name: 'demo',
      interpret: async () => ({ kind: 'announce', audience: 'parents', class_name: 'Class 99', division_name: null }),
    });
    expect((await ask(env, fx.admin, 'Announce to class 5')).body).toEqual({ kind: 'clarify', reason: 'class_not_found' });
  });
});
