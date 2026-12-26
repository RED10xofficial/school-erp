import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    env,
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get(SESSION_COOKIE) ?? '';
  const match = cookie.match(/classsync_session=([^;]+)/);
  expect(match).toBeTruthy();
  return { Cookie: `classsync_session=${match![1]}` };
}

async function loginMobile(env: ReturnType<typeof createEnv>, identifier: string) {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as { access_token?: string };
  expect(body.access_token).toBeTruthy();
  return { Authorization: `Bearer ${body.access_token!}` };
}

function jsonHeaders(auth: Record<string, string>) {
  return { ...auth, 'Content-Type': 'application/json' };
}

type TestEnv = ReturnType<typeof createEnv>;
type Auth = Record<string, string>;

async function send(env: TestEnv, auth: Auth, method: string, path: string, body?: unknown) {
  return app.request(
    path,
    { method, headers: jsonHeaders(auth), ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    env,
  );
}

async function created<T = { id: string }>(env: TestEnv, auth: Auth, path: string, body: unknown): Promise<T> {
  const res = await send(env, auth, 'POST', path, body);
  expect(res.status).toBe(201);
  return (await res.json()) as T;
}

/**
 * Two classes, one division each. Asha (5A) has mother + father linked, Binu (6A) has the
 * same mother only, Chithra (6A) has her own guardian. In dev every new student is also linked
 * to the demo parent account, so guardian counts include one more (DEMO_PARENT).
 */
async function seed(env: TestEnv) {
  const admin = await loginWeb(env, 'admin@classsync.school');
  const contact = (name: string) =>
    created<{ id: string; email: string }>(env, admin, '/v1/admin/roster/linked-contacts', {
      email: `${name}@f25.school`,
      display_name: name,
      password: PASSWORD,
    });
  const mother = await contact('mother');
  const father = await contact('father');
  const other = await contact('other');
  const klass = async (name: string) => {
    const c = await created(env, admin, '/v1/admin/roster/classes', { name, grade: '5' });
    const d = await created(env, admin, `/v1/admin/roster/classes/${c.id}/divisions`, { name: 'A' });
    return { classId: c.id, divisionId: d.id };
  };
  const five = await klass('F25 Five');
  const six = await klass('F25 Six');
  const student = (name: string, at: typeof five, guardian: string) =>
    created<{ id: string; primary_guardian: { link_id: string } }>(env, admin, '/v1/admin/roster/students', {
      name,
      admission_no: `F25-${name}`,
      class_id: at.classId,
      division_id: at.divisionId,
      primary_guardian: { linked_contact_id: guardian },
    });
  const asha = await student('Asha', five, mother.id);
  const binu = await student('Binu', six, mother.id);
  const chithra = await student('Chithra', six, other.id);
  await created(env, admin, '/v1/admin/roster/student-links', {
    student_id: asha.id,
    linked_contact_id: father.id,
    is_primary_guardian: false,
  });
  return { admin, mother, father, other, five, six, asha, binu, chithra };
}

const DEMO_PARENT = 1;

async function due(env: TestEnv, admin: Auth, studentId: string, dueDate: string | null) {
  return created(env, admin, '/v1/admin/fees/dues', {
    student_id: studentId,
    title: 'Term fee',
    amount_paise: 50000,
    due_date: dueDate,
  });
}

async function pay(env: TestEnv, admin: Auth, dueId: string, amount = 50000) {
  await created(env, admin, `/v1/admin/fees/dues/${dueId}/payments`, { amount_paise: amount });
}

const PREVIEW = '/v1/admin/announcements/segments/fee-overdue/preview';
const ANNOUNCE = '/v1/admin/announcements';
const reminder = { title: 'Fee reminder', body: 'Please pay at the office.', audience: 'fee_overdue' };

async function preview(env: TestEnv, admin: Auth, query = '') {
  const res = await send(env, admin, 'GET', `${PREVIEW}${query}`);
  expect(res.status).toBe(200);
  return res.json();
}

/** Titles in a parent's inbox for one child. */
async function inbox(env: TestEnv, email: string, studentId: string) {
  const auth = await loginMobile(env, email);
  await send(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
  await send(env, auth, 'PUT', '/v1/me/active-child', { student_id: studentId });
  const res = await send(env, auth, 'GET', '/v1/linked-contact/announcements');
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: { title: string }[] }).data.map((row) => row.title);
}

type CreateResult = {
  announcement: Record<string, unknown> & { id: string };
  delivered_count: number;
  skipped_count: number;
};

describe('F25 fee overdue announcement segment', () => {
  let env: TestEnv;
  let fx: Awaited<ReturnType<typeof seed>>;

  beforeEach(async () => {
    env = createEnv();
    // Noon in India on 20 January 2027.
    setFeesClock(() => Date.parse('2027-01-20T06:30:00Z'));
    fx = await seed(env);
  });

  afterEach(() => setFeesClock(null));

  it('AC 3/10: preview returns counts only, each guardian counted once', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await due(env, fx.admin, fx.asha.id, '2027-01-12');
    await due(env, fx.admin, fx.binu.id, '2027-01-19');
    expect(await preview(env, fx.admin)).toEqual({
      available: true,
      student_count: 2,
      deliverable_count: 2 + DEMO_PARENT,
      skipped_count: 0,
    });
  });

  it('overdue means past the due date, India time, with money still owed', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-20');
    await due(env, fx.admin, fx.asha.id, null);
    const paid = await due(env, fx.admin, fx.binu.id, '2027-01-10');
    await pay(env, fx.admin, paid.id);
    const cancelled = await due(env, fx.admin, fx.chithra.id, '2027-01-10');
    expect((await send(env, fx.admin, 'POST', `/v1/admin/fees/dues/${cancelled.id}/cancel`)).status).toBe(200);
    expect(await preview(env, fx.admin)).toMatchObject({ available: true, student_count: 0 });

    // 00:30 on 21 January in India is still 20 January in UTC.
    setFeesClock(() => Date.parse('2027-01-20T19:00:00Z'));
    expect(await preview(env, fx.admin)).toMatchObject({ student_count: 1 });
  });

  it('a partly paid due is still overdue', async () => {
    const d = await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await pay(env, fx.admin, d.id, 20000);
    expect(await preview(env, fx.admin)).toMatchObject({ student_count: 1 });
  });

  it('AC 2: filters by class, division and minimum days overdue', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await due(env, fx.admin, fx.binu.id, '2027-01-15');
    await due(env, fx.admin, fx.chithra.id, '2027-01-19');
    const { six } = fx;
    expect(await preview(env, fx.admin, `?class_id=${six.classId}`)).toMatchObject({ student_count: 2 });
    expect(
      await preview(env, fx.admin, `?class_id=${six.classId}&division_id=${six.divisionId}&min_days_overdue=5`),
    ).toMatchObject({ student_count: 1 });
    expect(await preview(env, fx.admin, '?min_days_overdue=10')).toMatchObject({ student_count: 1 });
    expect(await preview(env, fx.admin, '?min_days_overdue=11')).toMatchObject({ student_count: 0 });
  });

  it('bad filters are refused on preview and publish', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    for (const query of [
      '?class_id=nope',
      `?division_id=${fx.five.divisionId}`,
      `?class_id=${fx.five.classId}&division_id=${fx.six.divisionId}`,
      '?min_days_overdue=0',
      '?min_days_overdue=1.5',
      '?min_days_overdue=abc',
    ]) {
      expect((await send(env, fx.admin, 'GET', `${PREVIEW}${query}`)).status, query).toBe(422);
    }
    const res = await send(env, fx.admin, 'POST', ANNOUNCE, { ...reminder, min_days_overdue: '5' });
    expect(res.status).toBe(422);
  });

  it('AC 4/7: publish reaches only matched families and stores the filters, not the student list', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    const result = await created<CreateResult>(env, fx.admin, ANNOUNCE, {
      ...reminder,
      class_id: fx.five.classId,
      min_days_overdue: 3,
    });
    expect(result).toMatchObject({
      delivered_count: 2 + DEMO_PARENT,
      skipped_count: 0,
      announcement: {
        audience: 'fee_overdue',
        class_id: fx.five.classId,
        division_id: null,
        min_days_overdue: 3,
      },
    });
    expect(JSON.stringify(result)).not.toContain(fx.asha.id);
    const list = await (await send(env, fx.admin, 'GET', ANNOUNCE)).text();
    expect(list).toContain('fee_overdue');
    expect(list).not.toContain(fx.asha.id);

    expect(await inbox(env, fx.mother.email, fx.asha.id)).toEqual(['Fee reminder']);
    expect(await inbox(env, fx.father.email, fx.asha.id)).toEqual(['Fee reminder']);
    // Same mother, other child without overdue fees.
    expect(await inbox(env, fx.mother.email, fx.binu.id)).toEqual([]);
    expect(await inbox(env, fx.other.email, fx.chithra.id)).toEqual([]);
  });

  it('a reminder already sent stays visible after the fee is paid', async () => {
    const d = await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await created(env, fx.admin, ANNOUNCE, reminder);
    await pay(env, fx.admin, d.id);
    expect(await inbox(env, fx.mother.email, fx.asha.id)).toEqual(['Fee reminder']);
  });

  it('AC 5/6: nothing to send → 422; preview says whether the ledger is in use', async () => {
    expect(await preview(env, fx.admin)).toEqual({
      available: false,
      student_count: 0,
      deliverable_count: 0,
      skipped_count: 0,
    });
    const res = await send(env, fx.admin, 'POST', ANNOUNCE, reminder);
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('NO_MATCHING_STUDENTS');
    const list = (await (await send(env, fx.admin, 'GET', ANNOUNCE)).json()) as { data: unknown[] };
    expect(list.data).toEqual([]);
  });

  it('AC 8: a family that pays between preview and publish is left out', async () => {
    const d = await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await due(env, fx.admin, fx.chithra.id, '2027-01-10');
    expect(await preview(env, fx.admin)).toMatchObject({ student_count: 2 });
    await pay(env, fx.admin, d.id);
    expect(await created<CreateResult>(env, fx.admin, ANNOUNCE, reminder)).toMatchObject({
      delivered_count: 1 + DEMO_PARENT,
    });
    expect(await inbox(env, fx.mother.email, fx.asha.id)).toEqual([]);
    expect(await inbox(env, fx.other.email, fx.chithra.id)).toEqual(['Fee reminder']);
  });

  it('AC 9: a correction keeps the segment and its filters', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await due(env, fx.admin, fx.chithra.id, '2027-01-10');
    const first = await created<CreateResult>(env, fx.admin, ANNOUNCE, {
      ...reminder,
      class_id: fx.five.classId,
      min_days_overdue: 2,
    });
    const correction = await created<CreateResult>(env, fx.admin, ANNOUNCE, {
      ...reminder,
      title: 'Correction',
      class_id: fx.six.classId,
      min_days_overdue: 9,
      in_reply_to: first.announcement.id,
    });
    expect(correction.announcement).toMatchObject({ class_id: fx.five.classId, min_days_overdue: 2 });
    expect(await inbox(env, fx.other.email, fx.chithra.id)).toEqual([]);

    const switched = await send(env, fx.admin, 'POST', ANNOUNCE, {
      ...reminder,
      audience: 'school',
      in_reply_to: first.announcement.id,
    });
    expect(switched.status).toBe(422);
  });

  it('frozen families count as skipped', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    const revoke = await send(
      env,
      fx.admin,
      'POST',
      `/v1/admin/roster/student-links/${fx.asha.primary_guardian.link_id}/revoke-primary`,
    );
    expect(revoke.status).toBeLessThan(300);
    const counts = (await preview(env, fx.admin)) as { deliverable_count: number; skipped_count: number };
    expect(counts.deliverable_count).toBe(0);
    expect(counts.skipped_count).toBeGreaterThan(0);
  });

  it('AC 11: parents and signed-out callers cannot preview or publish', async () => {
    const parent = await loginMobile(env, fx.mother.email);
    expect((await send(env, parent, 'GET', PREVIEW)).status).toBe(403);
    expect((await send(env, parent, 'POST', ANNOUNCE, reminder)).status).toBe(403);
    expect((await send(env, {}, 'GET', PREVIEW)).status).toBe(401);
  });

  it('AC 12: the admin fee list says how many days each due is overdue', async () => {
    await due(env, fx.admin, fx.asha.id, '2027-01-10');
    await due(env, fx.admin, fx.binu.id, '2027-02-01');
    const res = await send(env, fx.admin, 'GET', '/v1/admin/fees/dues');
    const { data } = (await res.json()) as { data: { student_id: string; days_overdue: number }[] };
    expect(data.find((d) => d.student_id === fx.asha.id)?.days_overdue).toBe(10);
    expect(data.find((d) => d.student_id === fx.binu.id)?.days_overdue).toBe(0);
  });
});
