import { beforeEach, describe, expect, it } from 'vitest';
import { listAuditEvents } from '../auth/audit-store';
import app from '../../index';
import type { Env } from '../../env';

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
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

function createEnv(kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv> } {
  return {
    ENVIRONMENT: 'dev',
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

const PASSWORD = 'CorrectHorseBattery1!';
const SESSION_COOKIE = 'Set-Cookie';

async function loginWeb(env: ReturnType<typeof createEnv>, identifier: string) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get(SESSION_COOKIE) ?? '';
  const match = cookie.match(/classsync_session=([^;]+)/);
  expect(match).toBeTruthy();
  return { Cookie: `classsync_session=${match![1]}` };
}

type Json = Record<string, unknown>;
type CheckBody = {
  rows: Array<{ row: number; status: string; errors: Array<{ field: string; code: string }> }>;
  new_emails: string[];
};
type ImportBody = { rows: Array<{ row: number; status: string; new_emails: string[] }> };

const TEMP = 'TempPass-123';

describe('F27 bulk import', () => {
  let env: ReturnType<typeof createEnv>;
  let admin: Record<string, string>;

  async function call(method: string, path: string, body?: unknown, auth = admin) {
    return app.request(
      path,
      {
        method,
        headers: { ...auth, 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      env
    );
  }
  async function check(kind: string, rows: Json[]): Promise<CheckBody> {
    const res = await call('POST', '/v1/admin/roster/import/check', { kind, rows });
    expect(res.status).toBe(200);
    return (await res.json()) as CheckBody;
  }
  async function run(
    kind: string,
    rows: Json[],
    passwords: Record<string, string>
  ): Promise<ImportBody> {
    const res = await call('POST', '/v1/admin/roster/import', { kind, rows, passwords });
    expect(res.status).toBe(200);
    return (await res.json()) as ImportBody;
  }
  async function items<T>(path: string): Promise<T[]> {
    return ((await (await call('GET', `/v1/admin/roster/${path}`)).json()) as { items: T[] }).items;
  }
  const student = (row: number, patch: Json = {}): Json => ({
    row,
    student_name: `Student ${row}`,
    admission_no: `A${row}`,
    class: 'Class 5',
    division: 'A',
    guardian_name: 'Mary Jose',
    guardian_email: 'mary@example.com',
    ...patch,
  });
  const firstError = (body: CheckBody, i = 0) => body.rows[i]!.errors[0];

  beforeEach(async () => {
    env = createEnv();
    admin = await loginWeb(env, 'admin@classsync.school');
    const klass = (await (
      await call('POST', '/v1/admin/roster/classes', { name: 'Class 5', grade: '5' })
    ).json()) as {
      id: string;
    };
    await call('POST', `/v1/admin/roster/classes/${klass.id}/divisions`, { name: 'A' });
  });

  it('checks a file without writing anything', async () => {
    const before = new Map(env.KV.store);
    const body = await check('students', [
      student(2),
      student(3, { class: ' class  5 ', division: 'a' }),
    ]);
    expect(body.rows.map((r) => r.status)).toEqual(['ready', 'ready']);
    expect(body.new_emails).toEqual(['mary@example.com']);
    expect([...env.KV.store.keys()].sort()).toEqual([...before.keys()].sort());
  });

  it('adds students, shares one parent account between siblings, and lets the parent sign in', async () => {
    const rows = [
      student(2, { guardian_phone: '+91 98470-12345' }),
      student(3, {
        guardian_email: 'MARY@example.com',
        guardian2_name: 'Jose K',
        guardian2_email: 'jose@example.com',
      }),
    ];
    const body = await run('students', rows, {
      'mary@example.com': TEMP,
      'jose@example.com': TEMP,
    });
    expect(body.rows).toEqual([
      { row: 2, status: 'created', new_emails: ['mary@example.com'] },
      { row: 3, status: 'created', new_emails: ['jose@example.com'] },
    ]);

    const contacts = await items<{
      email: string;
      phone: string | null;
      linked_student_names: string[];
    }>('linked-contacts');
    const mary = contacts.filter((c) => c.email === 'mary@example.com');
    expect(mary).toHaveLength(1);
    expect(mary[0]!.phone).toBe('+919847012345');
    expect(mary[0]!.linked_student_names.sort()).toEqual(['Student 2', 'Student 3']);
    const jose = contacts.find((c) => c.email === 'jose@example.com')!;
    expect(jose.linked_student_names).toEqual(['Student 3']);

    // Real children are never linked to the demo parent, even in dev.
    expect(
      contacts.find((c) => c.email === 'parent@classsync.school')?.linked_student_names ?? []
    ).toEqual([]);

    const login = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
        body: JSON.stringify({ identifier: 'mary@example.com', password: TEMP }),
      },
      env
    );
    expect(login.status).toBe(200);
  });

  it('skips people already added, so the same file can be run again', async () => {
    const passwords = { 'mary@example.com': TEMP };
    await run('students', [student(2)], passwords);
    const again = await run('students', [student(2), student(3)], passwords);
    expect(again.rows).toEqual([
      { row: 2, status: 'exists', new_emails: [] },
      { row: 3, status: 'created', new_emails: [] },
    ]);
    expect(await items('students')).toHaveLength(2);
  });

  it('reports the exact cell that is wrong', async () => {
    const body = await check('students', [
      student(2, { student_name: '' }),
      student(3, { class: 'Class 99' }),
      student(4, { division: 'Z' }),
      student(5, { guardian_email: 'not-an-email' }),
      student(6, { guardian_phone: '9.19E+11' }),
      student(7, { guardian2_name: 'Jose' }),
      student(8, { guardian2_name: 'Mary Jose', guardian2_email: 'mary@example.com' }),
      student(9, { admission_no: 'a8' }),
    ]);
    expect(body.rows.map((r) => r.status)).toEqual(Array(8).fill('error'));
    expect(body.rows.map((r) => r.errors)).toEqual([
      [{ field: 'student_name', code: 'required' }],
      [{ field: 'class', code: 'class_unknown' }],
      [{ field: 'division', code: 'division_unknown' }],
      [{ field: 'guardian_email', code: 'email_invalid' }],
      [{ field: 'guardian_phone', code: 'phone_invalid' }],
      [{ field: 'guardian2_email', code: 'required' }],
      [{ field: 'guardian2_email', code: 'same_guardian' }],
      [{ field: 'admission_no', code: 'duplicate_in_file' }],
    ]);
    expect(body.new_emails).toEqual([]);
  });

  it('refuses an email that belongs to someone else instead of linking them to the child', async () => {
    await run('students', [student(2)], { 'mary@example.com': TEMP });
    const body = await check('students', [
      student(3, { guardian_name: 'Someone Else' }),
      student(4, { guardian_name: 'Teacher', guardian_email: 'teacher@classsync.school' }),
      student(5, { guardian_name: 'One', guardian_email: 'new@example.com' }),
      student(6, { guardian_name: 'Two', guardian_email: 'new@example.com' }),
      student(2, { student_name: 'Another Child' }),
    ]);
    expect(firstError(body, 0)).toEqual({ field: 'guardian_name', code: 'name_mismatch' });
    expect(firstError(body, 1)).toEqual({ field: 'guardian_email', code: 'email_in_use' });
    expect(body.rows[2]!.status).toBe('ready');
    expect(firstError(body, 3)).toEqual({ field: 'guardian_name', code: 'name_mismatch' });
    expect(firstError(body, 4)).toEqual({ field: 'admission_no', code: 'admission_taken' });
  });

  it('never lets two accounts share a phone number, because phones are a sign-in name', async () => {
    await run('students', [student(2, { guardian_phone: '9847012345' })], {
      'mary@example.com': TEMP,
    });
    const other = { guardian_name: 'Asha', guardian_email: 'asha@example.com' };
    const taken = await check('students', [
      student(3, { ...other, guardian_phone: '98470 12345' }),
    ]);
    expect(firstError(taken)).toEqual({ field: 'guardian_phone', code: 'phone_in_use' });

    const sameFile = await check('students', [
      student(4, {
        guardian_name: 'A',
        guardian_email: 'a@example.com',
        guardian_phone: '9000000001',
      }),
      student(5, {
        guardian_name: 'B',
        guardian_email: 'b@example.com',
        guardian_phone: '9000000001',
      }),
    ]);
    expect(sameFile.rows.map((r) => r.status)).toEqual(['ready', 'error']);
  });

  it('refuses a parent whose account was removed', async () => {
    await run('students', [student(2)], { 'mary@example.com': TEMP });
    const mary = (await items<{ id: string; email: string }>('linked-contacts')).find(
      (c) => c.email === 'mary@example.com'
    )!;
    await call('POST', `/v1/admin/roster/linked-contacts/${mary.id}/deactivate`);
    expect(firstError(await check('students', [student(3)]))).toEqual({
      field: 'guardian_email',
      code: 'account_inactive',
    });
  });

  it('re-checks every row when saving and keeps going past a bad one', async () => {
    const body = await run(
      'students',
      [
        student(2, { class: 'Class 99' }),
        student(3, { guardian_email: 'x@example.com' }),
        student(4),
      ],
      { 'mary@example.com': TEMP } // no password for x@example.com
    );
    expect(body.rows.map((r) => r.status)).toEqual(['error', 'failed', 'created']);
    expect((await items<{ name: string }>('students')).map((s) => s.name)).toEqual(['Student 4']);
  });

  it('writes each shared roster list once per batch', async () => {
    const puts: string[] = [];
    const put = env.KV.put;
    env.KV.put = (async (key: string, value: string) => {
      puts.push(key);
      await put(key, value);
    }) as typeof put;
    await run('students', [student(2), student(3), student(4)], { 'mary@example.com': TEMP });
    expect(puts.filter((k) => k === 'roster:list:students')).toHaveLength(1);
    expect(puts.filter((k) => k === 'roster:list:lc')).toHaveLength(1);
    expect(await items('students')).toHaveLength(3);
  });

  it('adds teachers', async () => {
    const rows = [
      { row: 2, teacher_name: 'Anil Kumar', email: 'Anil@example.com' },
      { row: 3, teacher_name: 'Anil Again', email: 'anil@example.com' },
      { row: 4, teacher_name: 'Parent', email: 'parent@classsync.school' },
    ];
    const checked = await check('teachers', rows);
    expect(checked.rows.map((r) => r.status)).toEqual(['ready', 'error', 'error']);
    expect(checked.new_emails).toEqual(['anil@example.com']);
    const passwords = { 'anil@example.com': TEMP };
    expect((await run('teachers', [rows[0]!], passwords)).rows[0]!.status).toBe('created');
    expect((await run('teachers', [rows[0]!], passwords)).rows[0]!.status).toBe('exists');
    expect((await items<{ email: string }>('teachers')).map((t) => t.email)).toContain(
      'anil@example.com'
    );
  });

  it('records the import without names, emails or passwords', async () => {
    await run('students', [student(2)], { 'mary@example.com': TEMP });
    const event = (await listAuditEvents(env.KV)).find(
      (e) => e.action === 'roster.import_students'
    )!;
    expect(event.meta).toMatchObject({
      accounts_created: '1',
      student_ids: expect.stringMatching(/^stu_/),
    });
    expect(JSON.stringify(event)).not.toMatch(/mary|Student 2|TempPass/i);
  });

  it('refuses oversized, malformed and non-admin requests', async () => {
    const path = '/v1/admin/roster/import';
    const many = (n: number) => Array.from({ length: n }, (_, i) => student(i + 2));
    expect(
      (await call('POST', `${path}/check`, { kind: 'students', rows: many(201) })).status
    ).toBe(422);
    expect(
      (await call('POST', path, { kind: 'students', rows: many(11), passwords: {} })).status
    ).toBe(422);
    expect((await call('POST', `${path}/check`, { kind: 'admins', rows: many(1) })).status).toBe(
      422
    );
    const weak = { kind: 'students', rows: many(1), passwords: { 'mary@example.com': 'short' } };
    const refused = await call('POST', path, weak);
    expect(refused.status).toBe(422);
    expect(await refused.text()).not.toContain('mary');

    const login = await app.request(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
        body: JSON.stringify({ identifier: 'teacher@classsync.school', password: PASSWORD }),
      },
      env
    );
    const { access_token } = (await login.json()) as { access_token: string };
    const teacher = { Authorization: `Bearer ${access_token}` };
    const body = { kind: 'students', rows: many(1), passwords: {} };
    expect((await call('POST', path, body, teacher)).status).toBe(403);
    expect((await call('POST', path, body, {})).status).toBe(401);
    expect(await items('students')).toHaveLength(0);
  });
});
