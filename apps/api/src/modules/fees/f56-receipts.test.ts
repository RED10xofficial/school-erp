import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { readXlsx } from '../../lib/xlsx';
import { listAuditEvents } from '../auth/audit-store';
import { setFeesClock } from './fees-store';

function createMemoryKv() {
  const store = new Map<string, string>();
  const metadata = new Map<string, unknown>();
  return {
    store,
    async list({ prefix = '' }: { prefix?: string }) {
      const names = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      return { keys: names.map((name) => ({ name, metadata: metadata.get(name) })), list_complete: true };
    },
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { metadata?: unknown }) {
      if (opts?.metadata) {
        // The limit of Cloudflare KV.
        expect(new TextEncoder().encode(JSON.stringify(opts.metadata)).length).toBeLessThanOrEqual(1024);
        metadata.set(key, opts.metadata);
      }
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

type ServicesFixture = {
  admin: Record<string, string>;
  parentAuth: Record<string, string>;
  parent2Auth: Record<string, string>;
  studentId: string;
  student2Id: string;
  linkId: string;
};

async function seedServicesFixture(env: ReturnType<typeof createEnv>, tag: string): Promise<ServicesFixture> {
  const admin = await loginWeb(env, 'admin@classsync.school');
  const parentRes = await app.request(
    '/v1/admin/roster/linked-contacts',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        email: `parent.${tag}@classsync.school`,
        display_name: 'Parent',
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(parentRes.status).toBe(201);
  const parent = (await parentRes.json()) as { id: string; email: string };

  const parent2Res = await app.request(
    '/v1/admin/roster/linked-contacts',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        email: `parent2.${tag}@classsync.school`,
        display_name: 'Parent2',
        password: PASSWORD,
      }),
    },
    env,
  );
  expect(parent2Res.status).toBe(201);
  const parent2 = (await parent2Res.json()) as { id: string; email: string };

  const createClass = await app.request(
    '/v1/admin/roster/classes',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: `Class ${tag}`, grade: '5' }),
    },
    env,
  );
  const klass = (await createClass.json()) as { id: string };

  const createDivision = await app.request(
    `/v1/admin/roster/classes/${klass.id}/divisions`,
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({ name: 'A' }),
    },
    env,
  );
  const division = (await createDivision.json()) as { id: string };

  const createStudent = await app.request(
    '/v1/admin/roster/students',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        name: `Student ${tag}`,
        admission_no: tag,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: parent.id },
      }),
    },
    env,
  );
  expect(createStudent.status).toBe(201);
  const student = (await createStudent.json()) as {
    id: string;
    primary_guardian: { link_id: string };
  };

  const createStudent2 = await app.request(
    '/v1/admin/roster/students',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        name: `Student2 ${tag}`,
        admission_no: `${tag}-b`,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: parent2.id },
      }),
    },
    env,
  );
  expect(createStudent2.status).toBe(201);
  const student2 = (await createStudent2.json()) as { id: string };

  const link2 = await app.request(
    '/v1/admin/roster/student-links',
    {
      method: 'POST',
      headers: jsonHeaders(admin),
      body: JSON.stringify({
        student_id: student.id,
        linked_contact_id: parent2.id,
        is_primary_guardian: false,
      }),
    },
    env,
  );
  expect(link2.status).toBe(201);

  const parentAuth = await loginMobile(env, parent.email);
  await app.request(
    '/v1/mode',
    { method: 'POST', headers: jsonHeaders(parentAuth), body: JSON.stringify({ mode: 'LinkedContact' }) },
    env,
  );
  await app.request(
    '/v1/me/active-child',
    {
      method: 'PUT',
      headers: jsonHeaders(parentAuth),
      body: JSON.stringify({ student_id: student.id }),
    },
    env,
  );

  const parent2Auth = await loginMobile(env, parent2.email);
  await app.request(
    '/v1/mode',
    { method: 'POST', headers: jsonHeaders(parent2Auth), body: JSON.stringify({ mode: 'LinkedContact' }) },
    env,
  );
  await app.request(
    '/v1/me/active-child',
    {
      method: 'PUT',
      headers: jsonHeaders(parent2Auth),
      body: JSON.stringify({ student_id: student2.id }),
    },
    env,
  );

  return {
    admin,
    parentAuth,
    parent2Auth,
    studentId: student.id,
    student2Id: student2.id,
    linkId: student.primary_guardian.link_id,
  };
}

type Env2 = ReturnType<typeof createEnv>;
type Auth = Record<string, string>;

type Due = {
  id: string;
  status: 'open' | 'partial' | 'paid' | 'cancelled';
  amount_paise: number;
  fine_paise: number;
  total_paise: number;
  amount_paid_paise: number;
  remaining_paise: number;
  source_type: 'manual' | 'service';
  source_id: string | null;
  last_channel: 'cash' | 'razorpay' | null;
};

async function createDue(env: Env2, admin: Auth, body: Record<string, unknown>) {
  return app.request('/v1/admin/fees/dues', { method: 'POST', headers: jsonHeaders(admin), body: JSON.stringify(body) }, env);
}

async function cash(env: Env2, admin: Auth, dueId: string, body: Record<string, unknown>, headers: Auth = {}) {
  return app.request(
    `/v1/admin/fees/dues/${dueId}/payments`,
    { method: 'POST', headers: { ...jsonHeaders(admin), ...headers }, body: JSON.stringify(body) },
    env,
  );
}

async function parentFees(env: Env2, auth: Auth) {
  return app.request('/v1/linked-contact/fees', { headers: auth }, env);
}

async function checkout(env: Env2, auth: Auth, dueId: string) {
  return app.request(`/v1/linked-contact/fees/dues/${dueId}/checkout`, { method: 'POST', headers: auth }, env);
}

async function confirm(env: Env2, auth: Auth, orderId: string, outcome: string) {
  return app.request(
    `/v1/linked-contact/fees/orders/${orderId}/confirm`,
    { method: 'POST', headers: jsonHeaders(auth), body: JSON.stringify({ outcome }) },
    env,
  );
}

async function getDue(env: Env2, admin: Auth, dueId: string) {
  const res = await app.request(`/v1/admin/fees/dues/${dueId}`, { headers: admin }, env);
  expect(res.status).toBe(200);
  return (await res.json()) as { due: Due; payments: Array<{ id: string; channel: string; amount_paise: number }> };
}

async function payOnline(env: Env2, auth: Auth, dueId: string, outcome = 'success') {
  const start = await checkout(env, auth, dueId);
  expect(start.status).toBe(201);
  const order = (await start.json()) as { order_id: string; amount_paise: number; provider: string };
  return { order, res: await confirm(env, auth, order.order_id, outcome) };
}

type Return = { id: string; kind: string; amount_paise: number; reason: string; on: string };
type Payment = { id: string; receipt_no: string | null; method: string; received_on: string; amount_paise: number; returns: Return[] };
type Full = Due & { concession_paise: number; refunded_paise: number; late_fee_applied: boolean };
type Collection = {
  totals: { by_method: Record<string, number>; received_paise: number; corrected_paise: number; refunded_paise: number; net_paise: number };
  days: { day: string; entries: { kind: string; receipt_no: string; student_name: string; note: string }[] }[];
};

const atIst = (day: string) => () => Date.parse(`${day}T06:30:00Z`);

describe('F56 — receipts, reductions, refunds and the daily report', () => {
  let env: Env2;
  let fx: ServicesFixture;

  beforeEach(async () => {
    env = createEnv();
    setFeesClock(atIst('2026-06-10'));
    fx = await seedServicesFixture(env, 'F56');
  });
  afterEach(() => setFeesClock(null));

  const post = (path: string, body: unknown, auth = fx.admin, headers: Auth = {}) =>
    app.request(`/v1/admin/fees/${path}`, { method: 'POST', headers: { ...jsonHeaders(auth), ...headers }, body: JSON.stringify(body) }, env);
  const get = (path: string, auth: Auth) => app.request(`/v1/${path}`, { headers: auth }, env);
  const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;
  const newFee = async (body: Record<string, unknown> = {}) =>
    (await (await createDue(env, fx.admin, { student_id: fx.studentId, title: 'Term 1', amount_paise: 50000, ...body })).json()) as Full;
  async function pay(dueId: string, body: Record<string, unknown>) {
    const res = await cash(env, fx.admin, dueId, body);
    expect(res.status).toBe(201);
    return (await res.json()) as { due: Full; payment: Payment };
  }
  const collection = async (query = '') => (await (await get(`admin/fees/collection${query}`, fx.admin)).json()) as Collection;
  const parentPage = async (auth = fx.parentAuth) =>
    (await (await parentFees(env, auth)).json()) as {
      data: (Full & { concessions: Record<string, unknown>[]; payments: Payment[] })[];
      totals: { outstanding_paise: number; paid_paise: number };
    };

  it('numbers receipts one after another in each financial year', async () => {
    const due = await newFee();
    const first = await pay(due.id, { amount_paise: 10000 });
    const second = await pay(due.id, { amount_paise: 10000, method: 'upi', external_ref: 'UPI 4417' });
    expect([first.payment.receipt_no, second.payment.receipt_no]).toEqual(['REC/2026-27/0001', 'REC/2026-27/0002']);
    expect(first.payment.method).toBe('cash');
    setFeesClock(atIst('2027-04-01'));
    expect((await pay(due.id, { amount_paise: 10000 })).payment.receipt_no).toBe('REC/2027-28/0001');
  });

  it('gives different numbers to payments recorded at the same moment', async () => {
    const dues = await Promise.all([1, 2, 3, 4].map((n) => newFee({ title: `Fee ${n}` })));
    const paid = await Promise.all(dues.map((d) => pay(d.id, { amount_paise: 100 })));
    expect(new Set(paid.map((p) => p.payment.receipt_no)).size).toBe(4);
  });

  it('refuses an unknown method and a day in the future or too long ago', async () => {
    const due = await newFee();
    for (const body of [{ method: 'gold' }, { received_on: '2026-06-11' }, { received_on: '2025-01-01' }, { received_on: 'x' }]) {
      expect((await cash(env, fx.admin, due.id, { amount_paise: 100, ...body })).status).toBe(422);
    }
  });

  it('shows the receipt to the office and the family only, in both languages, with safe text', async () => {
    const due = await newFee({ title: '<b>Term 1</b>' });
    const { payment } = await pay(due.id, { amount_paise: 25050, method: 'cheque', external_ref: '000123' });
    const path = `linked-contact/fees/payments/${payment.id}/receipt`;
    const { html } = (await (await get(path, fx.parentAuth)).json()) as { html: string };
    for (const text of ['REC/2026-27/0001', 'Student F56', '₹250.50', 'Cheque', '000123', '&lt;b&gt;Term 1', '10 June 2026']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('<b>Term');
    expect(((await (await get(`${path}?lang=ml`, fx.parentAuth)).json()) as { html: string }).html).toContain('ഫീസ് രസീത്');
    expect((await get(`admin/fees/payments/${payment.id}/receipt`, fx.admin)).status).toBe(200);
    // The second parent has another child selected.
    expect((await get(path, fx.parent2Auth)).status).toBe(404);
    expect((await get(`admin/fees/payments/${payment.id}/receipt`, fx.parentAuth)).status).toBe(403);
    expect((await get(path, {})).status).toBe(401);
  });

  it('gives an older payment a number when its receipt is opened', async () => {
    const due = await newFee();
    const { payment } = await pay(due.id, { amount_paise: 100 });
    const key = `fees:payment:${payment.id}`;
    const { receipt_no, method, received_on, class_label, ...old } = JSON.parse(env.KV.store.get(key)!) as Record<string, unknown>;
    expect([receipt_no, method, received_on, class_label]).toEqual(['REC/2026-27/0001', 'cash', '2026-06-10', 'Class F56 · A']);
    env.KV.store.set(key, JSON.stringify(old));
    const open = async () => ((await (await get(`admin/fees/payments/${payment.id}/receipt`, fx.admin)).json()) as { receipt_no: string }).receipt_no;
    expect(await open()).toBe('REC/2026-27/0002');
    expect(await open()).toBe('REC/2026-27/0002');
  });

  it('lowers a fee with a reason; the family sees the kind but not the note', async () => {
    const due = await newFee();
    const add = (body: unknown, headers = {}) => post(`dues/${due.id}/concessions`, body, fx.admin, headers);
    expect(await errorCode(await add({ amount_paise: 100 }))).toBe('REASON_REQUIRED');
    expect(await errorCode(await add({ amount_paise: 100, kind: 'other' }))).toBe('REASON_REQUIRED');
    expect(await errorCode(await add({ amount_paise: 50001, kind: 'sibling' }))).toBe('MORE_THAN_OWED');
    const key = { 'Idempotency-Key': 'k1' };
    const body = { amount_paise: 10000, kind: 'financial_help', note: 'father lost job' };
    expect((await add(body, key)).status).toBe(201);
    const again = await add(body, key);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ concession_paise: 10000, total_paise: 40000, remaining_paise: 40000 });

    const page = await parentPage();
    expect(page.data[0]!.concessions).toMatchObject([{ kind: 'financial_help', amount_paise: 10000 }]);
    expect(JSON.stringify(page)).not.toContain('lost job');
    expect(page.totals.outstanding_paise).toBe(40000);

    // Paying what is left settles the fee, and more is refused.
    expect((await cash(env, fx.admin, due.id, { amount_paise: 50000 })).status).toBe(422);
    expect((await pay(due.id, { amount_paise: 40000 })).due.status).toBe('paid');
    expect((await post(`dues/${due.id}/concessions`, body, fx.parentAuth)).status).toBe(403);
  });

  it('takes a reduction back with a reason, and keeps both in the list', async () => {
    const due = await newFee();
    await post(`dues/${due.id}/concessions`, { amount_paise: 50000, kind: 'scholarship' });
    expect((await getDue(env, fx.admin, due.id)).due.status).toBe('paid');
    const detail = async () => (await getDue(env, fx.admin, due.id)) as unknown as { concessions: { id: string; removed: { reason: string } | null }[] };
    const path = `dues/${due.id}/concessions/${(await detail()).concessions[0]!.id}/remove`;
    expect(await errorCode(await post(path, {}))).toBe('REASON_REQUIRED');
    expect(await (await post(path, { reason: 'wrong child' })).json()).toMatchObject({ status: 'open', remaining_paise: 50000 });
    expect((await detail()).concessions).toMatchObject([{ removed: { reason: 'wrong child' } }]);
    expect(await errorCode(await post(path, { reason: 'again' }))).toBe('ALREADY_REMOVED');
    expect((await parentPage()).data[0]!.concessions).toEqual([]);
  });

  it('refund: part of a payment goes back and is not owed again', async () => {
    const due = await newFee();
    const { payment } = await pay(due.id, { amount_paise: 50000, method: 'upi' });
    const path = `payments/${payment.id}/returns`;
    const refund = { kind: 'refund', amount_paise: 20000, method: 'cash', reason: 'Trip was cancelled' };
    expect(await errorCode(await post(path, { ...refund, reason: ' ' }))).toBe('REASON_REQUIRED');
    expect(await errorCode(await post(path, { ...refund, amount_paise: 50001 }))).toBe('MORE_THAN_PAID');
    expect((await post(path, { ...refund, method: 'online' })).status).toBe(422);
    const key = { 'Idempotency-Key': 'r1' };
    expect((await post(path, refund, fx.admin, key)).status).toBe(201);
    expect(await (await post(path, refund, fx.admin, key)).json()).toMatchObject({
      due: { status: 'paid', amount_paid_paise: 50000, refunded_paise: 20000, remaining_paise: 0 },
    });
    // Two people press Save at once: together they cannot give back more than was paid.
    const both = await Promise.all([post(path, refund), post(path, refund)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);

    const page = await parentPage();
    expect(page.totals.paid_paise).toBe(10000);
    expect(page.data[0]!.payments[0]!.returns).toHaveLength(2);
    const { html } = (await (await get(`linked-contact/fees/payments/${payment.id}/receipt`, fx.parentAuth)).json()) as { html: string };
    expect(html).toContain('Trip was cancelled');
    expect(html).toContain('₹100.00');
    expect(html).not.toContain('Cancelled</div>');
    // Part of it went back, so it was real money and not a wrong entry.
    expect(await errorCode(await post(path, { kind: 'correction', reason: 'x' }))).toBe('ALREADY_RETURNED');
    expect((await post(path, refund, fx.parentAuth)).status).toBe(403);
  });

  it('a fee can be cancelled once all its money went back, and the family keeps the receipt', async () => {
    const due = await newFee();
    const { payment } = await pay(due.id, { amount_paise: 20000 });
    expect(await errorCode(await post(`dues/${due.id}/cancel`, {}))).toBe('HAS_PAYMENTS');
    await post(`payments/${payment.id}/returns`, { kind: 'refund', amount_paise: 20000, method: 'cash', reason: 'Left the school' });
    expect((await post(`dues/${due.id}/cancel`, {})).status).toBe(200);
    const page = await parentPage();
    expect(page.data).toMatchObject([{ status: 'cancelled', remaining_paise: 0 }]);
    expect(page.totals).toMatchObject({ outstanding_paise: 0, paid_paise: 0 });
  });

  it('correction: the whole entry stops counting, stays visible, and the fee is owed again', async () => {
    const due = await newFee();
    const { payment } = await pay(due.id, { amount_paise: 50000 });
    const res = await post(`payments/${payment.id}/returns`, { kind: 'correction', reason: 'Entered for the wrong child' });
    expect(await res.json()).toMatchObject({ due: { status: 'open', amount_paid_paise: 0, remaining_paise: 50000 } });
    const page = await parentPage();
    expect(page.data[0]!.payments).toMatchObject([{ receipt_no: 'REC/2026-27/0001', returns: [{ kind: 'correction' }] }]);
    const { html } = (await (await get(`linked-contact/fees/payments/${payment.id}/receipt`, fx.parentAuth)).json()) as { html: string };
    expect(html).toContain('Cancelled</div>');
    expect(html).toContain('Entered for the wrong child');
    const inbox = (await (await get('linked-contact/inbox?kind=fees', fx.parentAuth)).json()) as { data: { type: string; event: string }[] };
    expect(inbox.data.map((i) => i.event).sort()).toEqual(['added', 'correction']);
    const actions = (await listAuditEvents(env.KV)).map((a) => a.action);
    expect(actions).toContain('fees.correction');
  });

  it('an online payment can be refunded but not corrected', async () => {
    const due = await newFee();
    await payOnline(env, fx.parentAuth, due.id);
    const { payments } = (await getDue(env, fx.admin, due.id)) as unknown as { payments: Payment[] };
    expect(payments[0]).toMatchObject({ method: 'online', receipt_no: 'REC/2026-27/0001' });
    const path = `payments/${payments[0]!.id}/returns`;
    expect(await errorCode(await post(path, { kind: 'correction', reason: 'x' }))).toBe('ONLINE_PAYMENT');
    const { html } = (await (await get(`linked-contact/fees/payments/${payments[0]!.id}/receipt`, fx.parentAuth)).json()) as { html: string };
    expect(html).toContain('Test payment');
  });

  it('late fee: a payment that came in on time takes it away, also when it is entered later', async () => {
    const due = await newFee({ due_date: '2026-06-12', late_fee_paise: 5000 });
    const wrong = await pay(due.id, { amount_paise: 5000 });
    setFeesClock(atIst('2026-06-14'));
    // The entry was for the wrong amount: money is owed after the last day.
    const res = await post(`payments/${wrong.payment.id}/returns`, { kind: 'correction', reason: 'It was 500 rupees' });
    expect(await res.json()).toMatchObject({ due: { remaining_paise: 55000, late_fee_applied: true } });
    // Paid too late, or only a part of it on time: the late fee stays.
    expect((await pay(due.id, { amount_paise: 100, received_on: '2026-06-13' })).due).toMatchObject({ fine_paise: 5000 });
    expect((await pay(due.id, { amount_paise: 100, received_on: '2026-06-10' })).due).toMatchObject({ fine_paise: 5000 });

    const other = await newFee({ due_date: '2026-06-12', late_fee_paise: 5000 });
    const paid = await pay(other.id, { amount_paise: 50000, received_on: '2026-06-12' });
    expect(paid.due).toMatchObject({ status: 'paid', fine_paise: 0, late_fee_applied: false });
    setFeesClock(atIst('2026-07-01'));
    expect((await getDue(env, fx.admin, other.id)).due).toMatchObject({ status: 'paid', fine_paise: 0 });
  });

  it('daily report: every amount in and out on its day, with totals by the way it was paid', async () => {
    const due = await newFee({ title: 'ട്യൂഷൻ ഫീസ് '.repeat(8), amount_paise: 100000 });
    const first = await pay(due.id, { amount_paise: 30000 });
    await pay(due.id, { amount_paise: 20000, method: 'upi', external_ref: 'UPI 1' });
    await pay(due.id, { amount_paise: 5000, method: 'cheque', received_on: '2026-06-09' });
    setFeesClock(atIst('2026-06-11'));
    await post(`payments/${first.payment.id}/returns`, { kind: 'correction', reason: 'തെറ്റായ കുട്ടി '.repeat(20) });

    const report = await collection('?from=2026-06-01&to=2026-06-11');
    expect(report.days.map((d) => [d.day, d.entries.length])).toEqual([['2026-06-09', 1], ['2026-06-10', 2], ['2026-06-11', 1]]);
    expect(report.totals).toEqual({
      by_method: { cash: 0, upi: 20000, cheque: 5000, bank: 0, online: 0 },
      received_paise: 55000,
      corrected_paise: 30000,
      refunded_paise: 0,
      net_paise: 25000,
    });
    // The day of the first payment still shows what was entered on it.
    expect((await collection('?from=2026-06-10')).totals.net_paise).toBe(50000);
    expect((await collection()).days[0]!.entries[0]).toMatchObject({ kind: 'correction', receipt_no: 'REC/2026-27/0001', student_name: 'Student F56' });

    for (const bad of ['?from=2026-06-12', '?from=2026-06-11&to=2026-06-10', '?from=2026-01-01&to=2026-06-11', '?from=x']) {
      expect((await get(`admin/fees/collection${bad}`, fx.admin)).status).toBe(422);
    }
    expect((await get('admin/fees/collection', fx.parentAuth)).status).toBe(403);

    const file = await get('admin/fees/collection/file?from=2026-06-01&to=2026-06-11', fx.admin);
    const rows = (await readXlsx(new Uint8Array(await file.arrayBuffer())))!;
    expect(rows).toHaveLength(5);
    expect(rows[0]!.cells.slice(0, 3)).toEqual(['Date', 'Receipt number', 'Type']);
    // 9 June 2026 as Excel counts days.
    expect(rows[1]!.cells).toEqual(['46182', 'REC/2026-27/0003', 'Receipt', 'Student F56', 'F56', expect.any(String), 'Cheque', '', '50']);
    expect(rows[4]!.cells.slice(8)).toEqual(['', '300']);
  });

  it('student page counts what the school kept', async () => {
    const due = await newFee();
    const { payment } = await pay(due.id, { amount_paise: 30000 });
    await post(`payments/${payment.id}/returns`, { kind: 'refund', amount_paise: 10000, method: 'cash', reason: 'Paid too much' });
    await post(`dues/${due.id}/concessions`, { amount_paise: 5000, kind: 'sibling' });
    const profile = (await (await get(`admin/roster/students/${fx.studentId}/profile`, fx.admin)).json()) as { fees: { totals: unknown } };
    expect(profile.fees.totals).toEqual({ outstanding_paise: 15000, paid_paise: 20000, open_count: 1 });
  });
});
