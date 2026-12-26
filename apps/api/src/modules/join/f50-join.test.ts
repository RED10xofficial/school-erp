import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';
import { cleanJoinCode, JOIN_CODE_DAYS } from './join-code-store';

/** F50 — a guardian opens their account with a printed code. */

function createMemoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix = '' }: { prefix?: string } = {}) {
      return {
        keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })),
        list_complete: true,
        cursor: '',
      };
    },
  };
}

const SEED = 'CorrectHorseBattery1!';
const OLD = 'OldPassword1!';
const NEW = 'NewPassword2!';
type Row = { contact_id: string; name: string; children: string[]; state: string; code_until: string | null; staff: boolean };

let kv: ReturnType<typeof createMemoryKv>;
let env: Env;
let admin: Record<string, string>;
let ids: { classId: string; divisionId: string; otherDivision: string; anu: string; asha: string; ravi: string; rahul: string };

const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(
    path,
    { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) },
    env,
  );
const json = async <T>(res: Response, status = 200): Promise<T> => {
  expect(res.status, await res.clone().text()).toBe(status);
  return (await res.json()) as T;
};
const post = async <T>(path: string, body: unknown, status = 201) => json<T>(await call('POST', path, body, admin), status);
const list = async (divisionId = ids.divisionId) =>
  (await json<{ rows: Row[] }>(await call('GET', `/v1/admin/join-codes?division_id=${divisionId}`, undefined, admin))).rows;
const makeSlips = (contact_ids: string[]) =>
  call('POST', '/v1/admin/join-codes', { division_id: ids.divisionId, contact_ids }, admin);
const codesIn = (html: string) =>
  [...html.matchAll(/class="code">([A-Z0-9]{5}-[A-Z0-9]{5})</g)].map((m) => m[1]!);
const slip = async (contactId: string) => codesIn((await json<{ html: string }>(await makeSlips([contactId]), 201)).html)[0]!;
const join = (code: string, answer: string, password = NEW) =>
  call('POST', '/v1/auth/join', { code, answer, password }, { 'X-Client': 'mobile' });
const login = (identifier: string, password: string) =>
  call('POST', '/v1/auth/login', { identifier, password }, { 'X-Client': 'mobile' });
const errorOf = async (res: Response) => ((await res.json()) as { error: { code: string; left?: number } }).error;

beforeEach(async () => {
  kv = createMemoryKv();
  env = { ENVIRONMENT: 'dev', DB: {} as D1Database, KV: kv as unknown as KVNamespace, R2: {} as R2Bucket };
  const res = await call('POST', '/v1/auth/login', { identifier: 'admin@classsync.school', password: SEED });
  expect(res.status).toBe(200);
  admin = { Cookie: res.headers.get('Set-Cookie')!.split(';')[0]! };

  const klass = await post<{ id: string }>('/v1/admin/roster/classes', { name: 'Class 9', grade: '9' });
  const division = (name: string) => post<{ id: string }>(`/v1/admin/roster/classes/${klass.id}/divisions`, { name });
  const [a, b] = [await division('A'), await division('B')];
  const guardian = (email: string, display_name: string, phone?: string) =>
    post<{ id: string }>('/v1/admin/roster/linked-contacts', { email, display_name, password: OLD, phone });
  const [asha, ravi] = [
    await guardian('asha@home.test', 'Asha Nair', '+91 98470 12345'),
    await guardian('ravi@home.test', 'Ravi Nair'),
  ];
  const child = async (name: string, admission_no: string, divisionId: string) =>
    (
      await post<{ id: string }>('/v1/admin/roster/students', {
        name,
        admission_no,
        class_id: klass.id,
        division_id: divisionId,
        primary_guardian: { linked_contact_id: asha.id },
      })
    ).id;
  const anu = await child('Anu Nair', 'ADM/101', a.id);
  const rahul = await child('Rahul Nair', 'ADM/102', b.id);
  await post('/v1/admin/roster/student-links', { student_id: anu, linked_contact_id: ravi.id });
  ids = { classId: klass.id, divisionId: a.id, otherDivision: b.id, anu, rahul, asha: asha.id, ravi: ravi.id };
}, 30_000);

afterEach(() => vi.useRealTimers());

const own = (rows: Row[], id: string) => rows.find((r) => r.contact_id === id)!;

describe('F50 slips from the office', () => {
  it('lists the guardians of a class, and prints a slip without the answer on it', async () => {
    expect(own(await list(), ids.asha)).toEqual({
      contact_id: ids.asha,
      name: 'Asha Nair',
      children: ['Anu Nair'],
      state: 'new',
      code_until: null,
      staff: false,
    });
    const { html } = await json<{ html: string }>(await makeSlips([ids.asha, ids.ravi]), 201);
    const codes = codesIn(html);
    expect(codes).toHaveLength(2);
    expect(html.match(/<svg/g)).toHaveLength(2);
    expect(html).toContain('Asha Nair');
    expect(html).toContain('lang="ml"');
    for (const secret of ['12345', 'ADM/101', 'asha@home.test']) expect(html).not.toContain(secret);
    const row = own(await list(), ids.asha);
    expect(row.state).toBe('code');
    expect(row.code_until).not.toBeNull();
    // Neither the store nor the audit log holds a code that works.
    const stored = [...kv.store].flat().join('\n');
    for (const code of codes) expect(stored).not.toContain(code.replace('-', ''));
    const audit = await listAuditEvents(env.KV);
    expect(audit.find((e) => e.action === 'auth.join_codes_made')?.meta?.contact_ids).toContain(ids.asha);
  });

  it('is only for the office', async () => {
    const parent = await json<{ access_token: string }>(await login('asha@home.test', OLD));
    const headers = { Authorization: `Bearer ${parent.access_token}` };
    expect((await call('GET', `/v1/admin/join-codes?division_id=${ids.divisionId}`, undefined, headers)).status).toBe(403);
    expect((await call('POST', '/v1/admin/join-codes', { division_id: ids.divisionId, contact_ids: [ids.asha] }, headers)).status).toBe(403);
    expect((await call('GET', `/v1/admin/join-codes?division_id=${ids.divisionId}`)).status).toBe(401);
  });

  it('refuses a guardian of another class, an unknown class and an empty choice', async () => {
    const res = await call('POST', '/v1/admin/join-codes', { division_id: ids.otherDivision, contact_ids: [ids.ravi] }, admin);
    expect((await errorOf(res)).code).toBe('CHANGED');
    expect((await call('GET', '/v1/admin/join-codes?division_id=nope', undefined, admin)).status).toBe(404);
    expect((await makeSlips([])).status).toBe(400);
  });

  it('leaves out a guardian who may not see the child, and never makes a slip for staff', async () => {
    const students = await json<{ items: { id: string }[] }>(await call('GET', '/v1/admin/roster/students', undefined, admin));
    expect(students.items.length).toBeGreaterThan(0);
    const linkId = [...kv.store].find(([k, v]) => k.startsWith('roster:link:') && v.includes(ids.ravi))![0].split(':').pop()!;
    await json(await call('PATCH', `/v1/admin/roster/student-links/${linkId}`, { is_restricted: true }, admin));
    expect(own(await list(), ids.ravi)).toBeUndefined();
    expect((await makeSlips([ids.ravi])).status).toBe(409);

    for (const [key, value] of kv.store) {
      if (key.startsWith('user_id:') && value.includes('asha@home.test')) {
        kv.store.set(key, JSON.stringify({ ...JSON.parse(value), roles: ['Teacher', 'LinkedContact'] }));
      }
    }
    expect(own(await list(), ids.asha).staff).toBe(true);
    expect((await makeSlips([ids.asha])).status).toBe(409);
  });
});

describe('F50 joining with a code', () => {
  it('opens the account with the last 4 digits of the phone, once', async () => {
    const code = await slip(ids.asha);
    const old = await json<{ access_token: string }>(await login('asha@home.test', OLD));
    // Typed the way people type: small letters, no dash, spaces.
    const body = await json<{ user: { email: string; active_mode: string }; access_token: string }>(
      await join(` ${code.toLowerCase().replace('-', ' ')} `, '2345'),
    );
    expect(body.user).toMatchObject({ email: 'asha@home.test', active_mode: 'LinkedContact' });
    const me = (token: string) => call('GET', '/v1/me', undefined, { Authorization: `Bearer ${token}` });
    expect((await me(body.access_token)).status).toBe(200);
    expect((await me(old.access_token)).status).toBe(401);
    expect((await login('asha@home.test', OLD)).status).toBe(401);
    expect((await login('asha@home.test', NEW)).status).toBe(200);
    expect(own(await list(), ids.asha)).toMatchObject({ state: 'using', code_until: null });
    expect((await errorOf(await join(code, '2345'))).code).toBe('JOIN_CODE_INVALID');
    expect((await listAuditEvents(env.KV)).some((e) => e.action === 'auth.join')).toBe(true);
  });

  it('takes the admission number instead, for a child of this guardian only', async () => {
    const code = await slip(ids.ravi);
    // Rahul is Asha's child, but not linked to Ravi.
    expect(await errorOf(await join(code, 'ADM/102'))).toMatchObject({ code: 'JOIN_ANSWER_WRONG', left: 4 });
    expect((await join(code, 'adm 101')).status).toBe(200);
  });

  it('stops working after 5 wrong answers, and leaves the password alone', async () => {
    const code = await slip(ids.asha);
    for (const left of [4, 3, 2, 1, 0]) expect((await errorOf(await join(code, '0000'))).left).toBe(left);
    expect((await errorOf(await join(code, '2345'))).code).toBe('JOIN_CODE_INVALID');
    expect((await login('asha@home.test', OLD)).status).toBe(200);
    expect((await listAuditEvents(env.KV)).some((e) => e.action === 'auth.join_code_blocked')).toBe(true);
  });

  it('does not lose count when guesses arrive at the same time', async () => {
    const code = await slip(ids.asha);
    await Promise.all(Array.from({ length: 8 }, (_, i) => join(code, `000${i}`)));
    expect((await errorOf(await join(code, '2345'))).code).toBe('JOIN_CODE_INVALID');
  });

  it('works for one phone only when two use it at the same time', async () => {
    const code = await slip(ids.asha);
    const statuses = (await Promise.all([join(code, '2345'), join(code, '2345')])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 422]);
  });

  it('ends an old slip when a new one is made, a password is set or the guardian is removed', async () => {
    const first = await slip(ids.asha);
    const second = await slip(ids.asha);
    expect((await errorOf(await join(first, '2345'))).code).toBe('JOIN_CODE_INVALID');
    const reset = await call('POST', `/v1/admin/roster/linked-contacts/${ids.asha}/reset-password`, { password: OLD }, admin);
    expect(reset.status).toBe(204);
    expect((await errorOf(await join(second, '2345'))).code).toBe('JOIN_CODE_INVALID');

    const third = await slip(ids.ravi);
    await json(await call('POST', `/v1/admin/roster/linked-contacts/${ids.ravi}/deactivate`, undefined, admin));
    expect((await errorOf(await join(third, 'ADM/101'))).code).toBe('JOIN_CODE_INVALID');
  });

  it('ends after 14 days', async () => {
    const code = await slip(ids.asha);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + JOIN_CODE_DAYS * 86_400_000 + 1000 });
    expect((await errorOf(await join(code, '2345'))).code).toBe('JOIN_CODE_INVALID');
  });

  it('asks for a password of 8 letters before using anything up', async () => {
    const code = await slip(ids.asha);
    expect((await join(code, '2345', 'short')).status).toBe(400);
    expect((await join(code, '2345')).status).toBe(200);
  });

  it('counts someone who signs in without a slip as using the app', async () => {
    await json(await login('ravi@home.test', OLD));
    expect(own(await list(), ids.ravi).state).toBe('using');
  });

  it('reads codes the way people write them, and refuses anything else', () => {
    expect(cleanJoinCode('abcde-23456')).toBe('ABCDE23456');
    for (const bad of ['', 'ABCDE-2345', 'ABCDE-23450', 'ABCDE-234567']) expect(cleanJoinCode(bad)).toBeNull();
  });
});
