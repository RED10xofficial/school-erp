import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { setFeesClock } from '../fees/fees-store';
import { OUTBOX_KEY, type PushMessage } from '../push/sender';
import { OpBudget } from '../retention/expire';
import { eraseStudentCertificates, feeYears } from './certificate-store';

function createMemoryKv() {
  // F45 — alerts must not wait because the tests run at night or on a Sunday.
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

const OWN = '/v1/linked-contact/certificates';
const OFFICE = '/v1/admin/certificates';
/** 11:30 in India. */
const at = (day: string) => setFeesClock(() => Date.parse(`${day}T06:00:00Z`));

describe('F42 certificates', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  const code = (res: { body: { error?: { code: string } } }) => res.body.error?.code;
  const ask = (who: Auth, type: string, extra: Record<string, unknown> = {}) =>
    call(env, who, 'POST', OWN, { student_id: fx.studentId, type, purpose: '', ...extra });
  const own = async (who: Auth) => (await call(env, who, 'GET', OWN)).body;
  const office = async (query = '') => (await call(env, fx.admin, 'GET', `${OFFICE}${query}`)).body;
  const draft = async (type: string, extra = '') =>
    (await call(env, fx.admin, 'GET', `${OFFICE}/draft?student_id=${fx.studentId}&type=${type}${extra}`)).body;
  const issue = (body: Record<string, unknown>) =>
    call(env, fx.admin, 'POST', OFFICE, { request_id: null, student_id: fx.studentId, fields: {}, ...body });
  /** As the office page does it: take the draft, correct it, issue it. */
  const issueDrafted = async (type: string, fields: Record<string, string> = {}, extra: Record<string, unknown> = {}) =>
    issue({ type, fields: { ...(await draft(type)).fields, ...fields }, ...extra });
  const print = (who: Auth, path: string, id: string, lang = 'en') => call(env, who, 'GET', `${path}/${id}/print?lang=${lang}`);
  const due = async (title: string, amount_paise: number, paid: [paise: number, on: string][] = []) => {
    const { body } = await call(env, fx.admin, 'POST', '/v1/admin/fees/dues', { student_id: fx.studentId, title, amount_paise });
    const id = (body.due?.id ?? body.id) as string;
    for (const [paise, on] of paid) {
      const known = new Set(env.KV.store.keys());
      expect((await call(env, fx.admin, 'POST', `/v1/admin/fees/dues/${id}/payments`, { amount_paise: paise })).status).toBe(201);
      const key = [...env.KV.store.keys()].find((k) => k.startsWith('fees:payment:') && !known.has(k))!;
      env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), recorded_at: on, received_on: undefined }));
    }
    return id;
  };
  /** As F41 does it when a class leaves the school. */
  const leave = () => {
    const key = `roster:student:${fx.studentId}`;
    const student = JSON.parse(env.KV.store.get(key)!);
    const past = { class_id: fx.classId, division_id: fx.divisionId, class_label: 'Class 4 A', school_year: '2026-27', until: '2027-03-31', move_id: 'm' };
    env.KV.store.set(key, JSON.stringify({ ...student, status: 'inactive', frozen: true, past_classes: [past] }));
    for (const [k, v] of env.KV.store) {
      const link = k.startsWith('roster:link:') ? JSON.parse(v) : null;
      if (link?.student_id === fx.studentId) env.KV.store.set(k, JSON.stringify({ ...link, status: 'frozen' }));
    }
  };

  beforeAll(async () => {
    env = createEnv();
    fx = await seed(env, 'CE-1');
    const key = `roster:student:${fx.studentId}`;
    env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), admitted_on: '2022-06-01' }));
    base = new Map(env.KV.store);
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) kv.store.set(k, v);
    env = createEnv('dev', kv);
    at('2026-12-01');
  });
  afterEach(() => setFeesClock(null));

  it('a parent asks, the office corrects and issues, and the parent opens it', async () => {
    const { id } = (await ask(fx.parentA, 'bonafide', { purpose: 'Passport' })).body;
    expect(code(await ask(fx.parentA, 'bonafide'))).toBe('ALREADY_OPEN');
    expect((await office()).waiting).toMatchObject([{ id, student_name: 'Anjali Menon', asked_by: 'Parent a', purpose: 'Passport' }]);
    expect((await print(fx.parentA, OWN, id)).status).toBe(404);

    const before = await draft('bonafide');
    expect(before.fields).toMatchObject({ student_name: 'Anjali Menon', guardian_name: 'Parent a', school_year: '2026-27', date_of_birth: '' });
    const fields = { ...before.fields, student_name: 'Anjali <Menon>', date_of_birth: '2016-02-03', purpose: 'Passport' };
    const res = await issue({ request_id: id, type: 'bonafide', fields, note: 'Collect it at the office.' });
    expect(res).toMatchObject({ status: 201, body: { id, number: 'BC/2026-27/001' } });
    expect(code(await issue({ request_id: id, type: 'bonafide', fields }))).toBe('NOT_OPEN');

    expect((await own(fx.parentA)).data).toMatchObject([{ id, status: 'issued', number: 'BC/2026-27/001', reply: 'Collect it at the office.' }]);
    const { html } = (await print(fx.parentA, OWN, id)).body;
    for (const text of ['BC/2026-27/001', 'Anjali &lt;Menon&gt;', 'CE-1', 'Passport', 'Bonafide certificate']) expect(html).toContain(text);
    expect(html).not.toContain('<Menon>');
    expect((await print(fx.parentA, OWN, id, 'ml')).body.html).toContain('ബോണഫൈഡ്');
    expect((await office()).waiting).toEqual([]);
    expect((await office()).data).toMatchObject([{ id, number: 'BC/2026-27/001' }]);
  });

  it('keeps one guardian out of what the other asked for', async () => {
    const { id } = (await ask(fx.parentB, 'conduct')).body;
    expect((await own(fx.parentA)).data).toEqual([]);
    expect(code(await call(env, fx.parentA, 'POST', `${OWN}/${id}/cancel`))).toBe('NOT_FOUND');
    await issue({ request_id: id, type: 'conduct', fields: { ...(await draft('conduct')).fields, conduct: 'Good' } });
    expect((await print(fx.parentA, OWN, id)).status).toBe(404);
    expect((await print(fx.parentB, OWN, id)).status).toBe(200);

    // A transfer is for the primary guardian, and so is what the office issues by itself.
    expect(code(await ask(fx.parentB, 'transfer'))).toBe('NOT_ALLOWED');
    const direct = (await issueDrafted('conduct', { conduct: 'Good' })).body;
    expect((await own(fx.parentA)).data).toMatchObject([{ id: direct.id }]);
    expect((await print(fx.parentB, OWN, direct.id)).status).toBe(404);
    for (const who of [fx.parentA, fx.parentB]) expect((await call(env, who, 'GET', OFFICE)).status).toBe(403);
    expect(code(await ask(fx.parentA, 'conduct', { student_id: 'stu_other' }))).toBe('NOT_LINKED');
  });

  it('a request can be cancelled or refused with a reason', async () => {
    const first = (await ask(fx.parentA, 'conduct')).body.id;
    expect((await call(env, fx.parentA, 'POST', `${OWN}/${first}/cancel`)).status).toBe(200);
    const second = (await ask(fx.parentA, 'conduct')).body.id;
    expect(code(await call(env, fx.admin, 'POST', `${OFFICE}/${second}/refuse`, { reason: ' ' }))).toBe('VALIDATION_ERROR');
    expect((await call(env, fx.admin, 'POST', `${OFFICE}/${second}/refuse`, { reason: 'Please visit us.' })).status).toBe(200);
    expect(code(await call(env, fx.parentA, 'POST', `${OWN}/${second}/cancel`))).toBe('NOT_OPEN');
    const rows = (await own(fx.parentA)).data as { id: string; status: string; reply: string }[];
    expect(rows.find((r) => r.id === first)).toMatchObject({ status: 'cancelled' });
    expect(rows.find((r) => r.id === second)).toMatchObject({ status: 'refused', reply: 'Please visit us.' });
  });

  it('numbers follow each other per kind and year, and are never used twice', async () => {
    const both = await Promise.all([issueDrafted('conduct', { conduct: 'Good' }), issueDrafted('conduct', { conduct: 'Good' })]);
    expect(both.map((r) => r.body.number).sort()).toEqual(['CC/2026-27/001', 'CC/2026-27/002']);
    const { id } = both.find((r) => r.body.number === 'CC/2026-27/002')!.body;
    expect((await call(env, fx.admin, 'POST', `${OFFICE}/${id}/withdraw`, { reason: 'Wrong name' })).status).toBe(200);
    expect(code(await call(env, fx.admin, 'POST', `${OFFICE}/${id}/withdraw`, { reason: 'Again' }))).toBe('NOT_ISSUED');
    expect((await print(fx.parentA, OWN, id)).status).toBe(404);
    expect((await print(fx.admin, OFFICE, id)).status).toBe(404);
    expect((await issueDrafted('conduct', { conduct: 'Good' })).body.number).toBe('CC/2026-27/003');
    expect((await issueDrafted('bonafide')).body.number).toBe('BC/2026-27/001');
    at('2027-07-01');
    expect((await issueDrafted('conduct', { conduct: 'Good' })).body.number).toBe('CC/2027-28/001');
    expect((await office()).data).toHaveLength(5);
  });

  it('a fee certificate adds up the payments of one financial year', async () => {
    expect(feeYears('2026-03-31')).toEqual(['2025-26', '2024-25']);
    expect(feeYears('2026-04-01')).toEqual(['2026-27', '2025-26']);
    // 19:00 UTC on 31 March is 1 April in India.
    const tuition = await due('Tuition', 100_000, [[20_000, '2026-03-31T18:00:00Z'], [30_000, '2026-03-31T19:00:00Z'], [10_000, '2026-08-01T06:00:00Z']]);
    const bus = await due('Bus', 50_000, [[50_000, '2026-08-01T06:00:00Z']]);
    await due('Not paid', 5_000);
    expect(code(await ask(fx.parentA, 'fee'))).toBe('BAD_YEAR');
    expect(code(await ask(fx.parentA, 'fee', { fee_year: '2020-21' }))).toBe('BAD_YEAR');
    const { id } = (await ask(fx.parentA, 'fee', { fee_year: '2026-27' })).body;
    expect((await draft('fee')).fees).toEqual(expect.arrayContaining([
      { due_id: tuition, title: 'Tuition', paise: 40_000 },
      { due_id: bus, title: 'Bus', paise: 50_000 },
    ]));
    expect((await draft('fee', '&fee_year=2025-26')).fees).toEqual([{ due_id: tuition, title: 'Tuition', paise: 20_000 }]);

    const body = { request_id: id, type: 'fee', fields: { student_name: 'Anjali Menon' }, fee_year: '2026-27' };
    expect(code(await issue({ ...body, due_ids: [] }))).toBe('NO_PAYMENTS');
    expect((await issue({ ...body, due_ids: [tuition] })).status).toBe(201);
    const { html } = (await print(fx.parentA, OWN, id)).body;
    expect(html).toContain('Tuition');
    expect(html).toContain('400.00');
    expect(html).not.toContain('Bus');
  });

  it('a transfer certificate warns about unpaid fees, is issued once, and opens after the child has left', async () => {
    await due('Tuition', 100_000, [[25_000, '2026-08-01T06:00:00Z']]);
    const { id } = (await ask(fx.parentA, 'transfer')).body;
    at('2027-04-02');
    leave();
    const before = await draft('transfer');
    expect(before).toMatchObject({
      unpaid_paise: 75_000, has_left: true, bus: false, earlier: [],
      fields: { class_label: 'Class 4 A', school_year: '2026-27', left_on: '2027-03-31', admitted_on: '2022-06-01' },
    });
    const wrong = (fields: Record<string, string>) => issue({ request_id: id, type: 'transfer', fields: { ...before.fields, conduct: 'Good', ...fields } });
    expect(code(await wrong({ conduct: '' }))).toBe('MISSING_FIELDS');
    expect(code(await wrong({ left_on: '2021-01-01' }))).toBe('BAD_DATES');
    expect(code(await wrong({ left_on: '2027-02-30' }))).toBe('VALIDATION_ERROR');
    expect((await wrong({})).body.number).toBe('TC/2026-27/001');
    expect(code(await issueDrafted('transfer', { conduct: 'Good' }))).toBe('ALREADY_ISSUED');
    expect((await draft('transfer')).earlier).toEqual(['TC/2026-27/001']);

    const view = await own(fx.parentA);
    expect(view.children).toMatchObject([{ student_id: fx.studentId, types: ['conduct', 'fee', 'transfer'] }]);
    expect(view.data).toMatchObject([{ id, status: 'issued' }]);
    expect((await print(fx.parentA, OWN, id)).body.html).toContain('Last day at school');
    expect(code(await ask(fx.parentA, 'bonafide'))).toBe('NOT_ALLOWED');
    expect(code(await issue({ type: 'bonafide', fields: before.fields }))).toBe('HAS_LEFT');
  });

  it('an issued certificate keeps its text when the record changes', async () => {
    const { id } = (await issueDrafted('bonafide')).body;
    const key = `roster:student:${fx.studentId}`;
    env.KV.store.set(key, JSON.stringify({ ...JSON.parse(env.KV.store.get(key)!), name: 'New Name' }));
    expect((await print(fx.admin, OFFICE, id)).body.html).toContain('Anjali Menon');
    expect((await office(`?student_id=${fx.studentId}`)).data).toMatchObject([{ id, student_name: 'Anjali Menon' }]);
  });

  it('shows the register page by page', async () => {
    for (let i = 0; i < 52; i += 1) {
      const id = `2026-11-${String((i % 28) + 1).padStart(2, '0')}_${String(i).padStart(3, '0')}`;
      const row = { id, type: 'conduct', student_id: fx.studentId, contact_id: null, purpose: '', fee_year: null, status: 'cancelled', created_at: `${id.slice(0, 10)}T00:00:00Z`, closed_at: null, closed_by_user_id: null, reply: '', issued: null };
      env.KV.store.set(`cert:item:${id}`, JSON.stringify(row));
    }
    const first = await office();
    expect(first.data).toHaveLength(50);
    const second = await office(`?before=${first.next}`);
    expect(second).toMatchObject({ next: null, waiting: [] });
    expect(new Set([...first.data, ...second.data].map((r: { id: string }) => r.id)).size).toBe(52);
  });

  it('alerts only the guardian who asked, without the kind of certificate', async () => {
    for (const [auth, name] of [[fx.parentA, 'a'], [fx.parentB, 'b']] as const) {
      const res = await call(env, auth, 'PUT', '/v1/linked-contact/notifications/device', { token: `StandInToken[${name}]`, language: 'en' });
      expect(res.status).toBe(200);
    }
    const { id } = (await ask(fx.parentB, 'conduct')).body;
    await call(env, fx.admin, 'POST', `${OFFICE}/${id}/refuse`, { reason: 'Please visit us.' });
    const sent = JSON.parse(env.KV.store.get(OUTBOX_KEY) ?? '[]') as PushMessage[];
    expect(sent.map((m) => m.to)).toEqual(['StandInToken[b]']);
    expect(sent[0]!.data.screen).toBe('certificates');
    expect(JSON.stringify(sent)).not.toMatch(/Anjali|conduct|visit/i);
  });

  it('erasing a child deletes its requests and keeps the certificates that were issued', async () => {
    const issued = (await issueDrafted('bonafide')).body.id;
    const asked = (await ask(fx.parentA, 'conduct')).body.id;
    const kv = env.KV as unknown as KVNamespace;
    expect(await eraseStudentCertificates(kv, fx.studentId, new OpBudget(2))).toMatchObject({ complete: false });
    expect(await eraseStudentCertificates(kv, fx.studentId, new OpBudget(100))).toEqual({ deleted: 1, complete: true });
    expect([...env.KV.store.keys()].filter((k) => k.includes(asked))).toEqual([]);
    expect((await office()).data).toMatchObject([{ id: issued }]);
  });
});
