import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { listAuditEvents } from '../auth/audit-store';
import { setFeesClock } from './fees-store';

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

async function createService(
  admin: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  body: {
    title: string;
    capacity: number;
    status?: 'open' | 'closed';
    audience?: 'school' | 'classes';
    class_ids?: string[];
    fee_amount_paise?: number | null;
  },
) {
  const res = await app.request(
    '/v1/admin/services',
    { method: 'POST', headers: jsonHeaders(admin), body: JSON.stringify(body) },
    env,
  );
  expect(res.status).toBe(201);
  return (await res.json()) as {
    id: string;
    capacity: number;
    enrolled_count: number;
    audience: 'school' | 'classes';
    class_ids: string[];
  };
}

async function optIn(
  auth: Record<string, string>,
  env: ReturnType<typeof createEnv>,
  serviceId: string,
) {
  return app.request(
    `/v1/linked-contact/services/${serviceId}/opt-in`,
    { method: 'POST', headers: auth },
    env,
  );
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

async function newDue(env: Env2, admin: Auth, studentId: string, amount = 50000, title = 'Term 1 fee') {
  const res = await createDue(env, admin, { student_id: studentId, title, amount_paise: amount, due_date: '2027-01-15' });
  expect(res.status).toBe(201);
  return (await res.json()) as Due;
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

describe('F14 Fees & payments', () => {
  let env: Env2;

  beforeEach(() => {
    env = createEnv();
  });

  afterEach(() => setFeesClock(null));

  /** Noon India time on the given day. */
  const atIst = (day: string) => () => Date.parse(`${day}T06:30:00Z`);

  it('late fee: added on its own once the due date passes with money owed; not before', async () => {
    const fx = await seedServicesFixture(env, 'F14-LATE');
    setFeesClock(atIst('2027-01-10'));
    const res = await createDue(env, fx.admin, {
      student_id: fx.studentId, title: 'Term 2 fee', amount_paise: 50000, due_date: '2027-01-15', late_fee_paise: 2500,
    });
    expect(res.status).toBe(201);
    const due = (await res.json()) as Due & { late_fee_paise: number; late_fee_applied: boolean };
    expect(due).toMatchObject({ late_fee_paise: 2500, late_fee_applied: false, total_paise: 50000 });
    await cash(env, fx.admin, due.id, { amount_paise: 20000 });

    setFeesClock(atIst('2027-01-15'));
    expect((await getDue(env, fx.admin, due.id)).due).toMatchObject({ fine_paise: 0, remaining_paise: 30000 });

    setFeesClock(atIst('2027-01-16'));
    const late = await getDue(env, fx.admin, due.id);
    expect(late.due).toMatchObject({ fine_paise: 2500, total_paise: 52500, remaining_paise: 32500, late_fee_applied: true });
    expect((late as unknown as { fines: Array<{ late_fee: boolean }> }).fines).toEqual([
      expect.objectContaining({ amount_paise: 2500, late_fee: true }),
    ]);
    const parent = (await (await parentFees(env, fx.parentAuth)).json()) as { data: Due[] };
    expect(parent.data[0]).toMatchObject({ remaining_paise: 32500 });

    // Applied once only; paying the rest settles it, and a later read adds nothing.
    expect((await cash(env, fx.admin, due.id, { amount_paise: 32500 })).status).toBe(201);
    setFeesClock(atIst('2027-02-01'));
    expect((await getDue(env, fx.admin, due.id)).due).toMatchObject({ status: 'paid', fine_paise: 2500, remaining_paise: 0 });
  });

  it('late fee: never applies to a due paid in full on or before the date, even after a later manual fine', async () => {
    const fx = await seedServicesFixture(env, 'F14-ONTIME');
    setFeesClock(atIst('2027-01-15'));
    const due = (await (await createDue(env, fx.admin, {
      student_id: fx.studentId, title: 'Term 2 fee', amount_paise: 50000, due_date: '2027-01-15', late_fee_paise: 2500,
    })).json()) as Due;
    await cash(env, fx.admin, due.id, { amount_paise: 50000 });
    setFeesClock(atIst('2027-01-20'));
    await app.request(
      `/v1/admin/fees/dues/${due.id}/fines`,
      { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ amount_paise: 1000 }) },
      env,
    );
    expect((await getDue(env, fx.admin, due.id)).due).toMatchObject({ fine_paise: 1000, remaining_paise: 1000, late_fee_applied: false });
  });

  it('late fee: needs a due date and a positive whole amount', async () => {
    const fx = await seedServicesFixture(env, 'F14-LATEVAL');
    const base = { student_id: fx.studentId, title: 'Fee', amount_paise: 1000 };
    expect((await createDue(env, fx.admin, { ...base, late_fee_paise: 500 })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, due_date: '2027-01-15', late_fee_paise: 1.5 })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, due_date: '2027-01-15', late_fee_paise: 0 })).status).toBe(201);
  });

  it('auth: fees routes need a session; parents cannot use admin routes', async () => {
    expect((await app.request('/v1/linked-contact/fees', {}, env)).status).toBe(401);
    expect((await app.request('/v1/admin/fees/dues', {}, env)).status).toBe(401);
    const fx = await seedServicesFixture(env, 'F14-AUTH');
    expect((await app.request('/v1/admin/fees/dues', { headers: fx.parentAuth }, env)).status).toBe(403);
  });

  it('AC 1: admin creates a due; every active linked guardian of the student sees it', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC1');
    const due = await newDue(env, fx.admin, fx.studentId);
    expect(due).toMatchObject({ status: 'open', amount_paise: 50000, remaining_paise: 50000, source_type: 'manual' });

    const mine = (await (await parentFees(env, fx.parentAuth)).json()) as {
      data: Due[];
      totals: { outstanding_paise: number };
      online_payment: { available: boolean; provider: string | null };
    };
    expect(mine.data.map((d) => d.id)).toEqual([due.id]);
    expect(mine.totals.outstanding_paise).toBe(50000);
    expect(mine.online_payment).toEqual({ available: true, provider: 'dummy' });

    // Second guardian sees it after switching to this child; their own child has nothing.
    const other = (await (await parentFees(env, fx.parent2Auth)).json()) as { data: Due[] };
    expect(other.data).toEqual([]);
    await app.request(
      '/v1/me/active-child',
      { method: 'PUT', headers: jsonHeaders(fx.parent2Auth), body: JSON.stringify({ student_id: fx.studentId }) },
      env,
    );
    const second = (await (await parentFees(env, fx.parent2Auth)).json()) as { data: Due[] };
    expect(second.data.map((d) => d.id)).toEqual([due.id]);

    const audits = await listAuditEvents(env.KV);
    expect(audits.some((a) => a.action === 'fees.due_create' && a.meta?.due_id === due.id)).toBe(true);
  });

  it('AC 1: due validation — positive whole paise, known student, YYYY-MM-DD date', async () => {
    const fx = await seedServicesFixture(env, 'F14-VAL');
    const base = { student_id: fx.studentId, title: 'Fee', amount_paise: 100 };
    expect((await createDue(env, fx.admin, { ...base, amount_paise: 0 })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, amount_paise: 10.5 })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, amount_paise: '100' })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, title: '  ' })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, student_id: 'stu_nope' })).status).toBe(422);
    expect((await createDue(env, fx.admin, { ...base, due_date: '15/01/2027' })).status).toBe(422);
    expect((await createDue(env, fx.admin, base)).status).toBe(201);
  });

  it('AC 2: parent pays online; due becomes paid and records the payer', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC2');
    const due = await newDue(env, fx.admin, fx.studentId, 75000);
    const { order, res } = await payOnline(env, fx.parentAuth, due.id);
    expect(order.amount_paise).toBe(75000);
    expect(order.provider).toBe('dummy');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; due: Due; payment: { channel: string } };
    expect(body.status).toBe('paid');
    expect(body.due).toMatchObject({ status: 'paid', remaining_paise: 0, last_channel: 'razorpay' });
    expect(body.payment.channel).toBe('razorpay');

    const list = (await (await parentFees(env, fx.parentAuth)).json()) as {
      data: Array<Due & { payments: Array<{ paid_by_me: boolean }> }>;
    };
    expect(list.data[0]!.payments[0]!.paid_by_me).toBe(true);

    // Replaying the confirmation does not record a second payment.
    const again = await confirm(env, fx.parentAuth, order.order_id, 'success');
    expect(again.status).toBe(200);
    expect((await getDue(env, fx.admin, due.id)).payments).toHaveLength(1);
  });

  it('AC 3: admin records cash with a note; same idempotency key is one payment', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC3');
    const due = await newDue(env, fx.admin, fx.studentId, 30000);
    const first = await cash(env, fx.admin, due.id, { amount_paise: 10000, note: 'Receipt 41' }, { 'Idempotency-Key': 'k1' });
    expect(first.status).toBe(201);
    const second = await cash(env, fx.admin, due.id, { amount_paise: 10000, note: 'Receipt 41' }, { 'Idempotency-Key': 'k1' });
    expect(second.status).toBe(200);
    expect(((await second.json()) as { replayed: boolean }).replayed).toBe(true);

    const detail = await getDue(env, fx.admin, due.id);
    expect(detail.payments).toHaveLength(1);
    expect(detail.due).toMatchObject({ status: 'partial', amount_paid_paise: 10000, remaining_paise: 20000 });

    expect((await cash(env, fx.admin, due.id, { amount_paise: 20001 })).status).toBe(422);
    expect((await cash(env, fx.admin, due.id, { amount_paise: 20000 })).status).toBe(201);
    expect((await cash(env, fx.admin, due.id, { amount_paise: 1 })).status).toBe(409);
  });

  it('AC 4: two guardians pay the same due; only one is applied, the other is flagged for refund', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC4');
    await app.request(
      '/v1/me/active-child',
      { method: 'PUT', headers: jsonHeaders(fx.parent2Auth), body: JSON.stringify({ student_id: fx.studentId }) },
      env,
    );
    const due = await newDue(env, fx.admin, fx.studentId, 40000);
    const a = (await (await checkout(env, fx.parentAuth, due.id)).json()) as { order_id: string };
    const b = (await (await checkout(env, fx.parent2Auth, due.id)).json()) as { order_id: string };

    const [ra, rb] = await Promise.all([
      confirm(env, fx.parentAuth, a.order_id, 'success'),
      confirm(env, fx.parent2Auth, b.order_id, 'success'),
    ]);
    const statuses = [
      ((await ra.json()) as { status: string }).status,
      ((await rb.json()) as { status: string }).status,
    ].sort();
    expect(statuses).toEqual(['paid', 'refund_required']);

    const detail = await getDue(env, fx.admin, due.id);
    expect(detail.payments).toHaveLength(1);
    expect(detail.due).toMatchObject({ status: 'paid', amount_paid_paise: 40000 });

    const admin = (await (await app.request('/v1/admin/fees/dues', { headers: fx.admin }, env)).json()) as {
      refunds_pending: Array<{ due_id: string; refund_paise: number }>;
    };
    expect(admin.refunds_pending).toEqual([expect.objectContaining({ due_id: due.id, refund_paise: 40000 })]);
  });

  it('AC 5: frozen access blocks parent view and pay; admin can still record cash', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC5');
    const due = await newDue(env, fx.admin, fx.studentId);
    const freeze = await app.request(
      `/v1/admin/roster/student-links/${fx.linkId}/revoke-primary`,
      { method: 'POST', headers: jsonHeaders(fx.admin) },
      env,
    );
    expect(freeze.status).toBe(200);
    expect((await parentFees(env, fx.parentAuth)).status).toBe(403);
    expect((await checkout(env, fx.parentAuth, due.id)).status).toBe(403);
    expect((await cash(env, fx.admin, due.id, { amount_paise: 50000 })).status).toBe(201);
  });

  it('AC 5: parent cannot pay or see a due of a child they are not linked to', async () => {
    const fx = await seedServicesFixture(env, 'F14-IDOR');
    const due = await newDue(env, fx.admin, fx.student2Id);
    expect((await checkout(env, fx.parentAuth, due.id)).status).toBe(404);
    const mine = (await (await parentFees(env, fx.parentAuth)).json()) as { data: Due[] };
    expect(mine.data).toEqual([]);
  });

  it('AC 7: cash recorded after checkout started → late online capture records nothing and flags a refund', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC7');
    const due = await newDue(env, fx.admin, fx.studentId, 20000);
    const start = (await (await checkout(env, fx.parentAuth, due.id)).json()) as { order_id: string };
    expect((await cash(env, fx.admin, due.id, { amount_paise: 20000, note: 'Paid at office' })).status).toBe(201);

    const res = await confirm(env, fx.parentAuth, start.order_id, 'success');
    const body = (await res.json()) as { status: string; refund_paise: number; payment: unknown };
    expect(body).toMatchObject({ status: 'refund_required', refund_paise: 20000, payment: null });
    const detail = await getDue(env, fx.admin, due.id);
    expect(detail.payments.map((p) => p.channel)).toEqual(['cash']);
    expect(detail.due.amount_paid_paise).toBe(20000);

    // A fully paid due cannot start a new checkout.
    expect((await checkout(env, fx.parentAuth, due.id)).status).toBe(409);
  });

  it('AC 8: a fine after a partial payment raises what is left for every guardian', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC8');
    const due = await newDue(env, fx.admin, fx.studentId, 50000);
    await cash(env, fx.admin, due.id, { amount_paise: 30000 });
    const fine = await app.request(
      `/v1/admin/fees/dues/${due.id}/fines`,
      { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ amount_paise: 5000, reason: 'Late' }) },
      env,
    );
    expect(fine.status).toBe(201);
    expect(await fine.json()).toMatchObject({ fine_paise: 5000, total_paise: 55000, remaining_paise: 25000, status: 'partial' });

    const parent = (await (await parentFees(env, fx.parentAuth)).json()) as { data: Due[] };
    expect(parent.data[0]).toMatchObject({ remaining_paise: 25000, fine_paise: 5000 });

    // A paid due that gets a fine is owed again.
    await cash(env, fx.admin, due.id, { amount_paise: 25000 });
    await app.request(
      `/v1/admin/fees/dues/${due.id}/fines`,
      { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ amount_paise: 1000 }) },
      env,
    );
    expect((await getDue(env, fx.admin, due.id)).due).toMatchObject({ status: 'partial', remaining_paise: 1000 });
  });

  it('AC 9: a failed online payment leaves the due unpaid; the order cannot be reused', async () => {
    const fx = await seedServicesFixture(env, 'F14-AC9');
    const due = await newDue(env, fx.admin, fx.studentId);
    const { order, res } = await payOnline(env, fx.parentAuth, due.id, 'failure');
    expect(res.status).toBe(402);
    expect((await getDue(env, fx.admin, due.id)).due).toMatchObject({ status: 'open', amount_paid_paise: 0 });
    expect((await confirm(env, fx.parentAuth, order.order_id, 'success')).status).toBe(402);
    expect((await confirm(env, fx.parentAuth, 'order_dummy_unknown', 'success')).status).toBe(404);
    // Garbage outcome is not treated as a capture.
    const start = (await (await checkout(env, fx.parentAuth, due.id)).json()) as { order_id: string };
    expect((await confirm(env, fx.parentAuth, start.order_id, 'maybe')).status).toBe(400);
    expect((await getDue(env, fx.admin, due.id)).due.amount_paid_paise).toBe(0);
  });

  it('dummy gateway is refused in production; cash still works there', async () => {
    const fx = await seedServicesFixture(env, 'F14-PROD');
    const due = await newDue(env, fx.admin, fx.studentId);
    const prod = { ...env, ENVIRONMENT: 'production' as const };
    const res = await app.request(`/v1/linked-contact/fees/dues/${due.id}/checkout`, { method: 'POST', headers: fx.parentAuth }, prod);
    expect(res.status).toBe(503);
    const list = (await (await app.request('/v1/linked-contact/fees', { headers: fx.parentAuth }, prod)).json()) as {
      online_payment: { available: boolean };
    };
    expect(list.online_payment.available).toBe(false);
  });

  it('cancel: only a due with no payments can be cancelled; parents stop seeing it', async () => {
    const fx = await seedServicesFixture(env, 'F14-CANCEL');
    const paid = await newDue(env, fx.admin, fx.studentId, 1000, 'Paid one');
    await cash(env, fx.admin, paid.id, { amount_paise: 500 });
    const cancelPaid = await app.request(`/v1/admin/fees/dues/${paid.id}/cancel`, { method: 'POST', headers: fx.admin }, env);
    expect(cancelPaid.status).toBe(409);

    const unpaid = await newDue(env, fx.admin, fx.studentId, 1000, 'Wrong one');
    const ok = await app.request(`/v1/admin/fees/dues/${unpaid.id}/cancel`, { method: 'POST', headers: fx.admin }, env);
    expect(ok.status).toBe(200);
    const parent = (await (await parentFees(env, fx.parentAuth)).json()) as { data: Due[] };
    expect(parent.data.map((d) => d.id)).toEqual([paid.id]);
    expect((await cash(env, fx.admin, unpaid.id, { amount_paise: 1 })).status).toBe(409);
  });

  it('AC 10–12: a paid service raises one due on enrolment and waitlist promote; payments show on the profile', async () => {
    const fx = await seedServicesFixture(env, 'F14-SVC');
    const svc = await createService(fx.admin, env, { title: 'Swimming', capacity: 1, fee_amount_paise: 120000 });
    expect((await optIn(fx.parentAuth, env, svc.id)).status).toBe(201);

    const fees = (await (await parentFees(env, fx.parentAuth)).json()) as { data: Due[] };
    expect(fees.data).toHaveLength(1);
    expect(fees.data[0]).toMatchObject({ source_type: 'service', source_id: svc.id, amount_paise: 120000 });

    // Cash and online on a service due use the same ledger (AC 12).
    await cash(env, fx.admin, fees.data[0]!.id, { amount_paise: 20000 });
    await payOnline(env, fx.parentAuth, fees.data[0]!.id);

    const profile = await app.request(`/v1/admin/roster/students/${fx.studentId}/profile`, { headers: fx.admin }, env);
    expect(profile.status).toBe(200);
    const body = (await profile.json()) as {
      extra_services: { enrolled: Array<{ service_id: string; payment: Record<string, unknown> }> };
      fees: { available: boolean; dues: Due[]; totals: { outstanding_paise: number } };
    };
    expect(body.extra_services.enrolled[0]!.payment).toMatchObject({
      available: true,
      status: 'paid',
      amount_paid_paise: 120000,
      last_channel: 'razorpay',
    });
    expect(body.fees.available).toBe(true);
    expect(body.fees.totals.outstanding_paise).toBe(0);

    // Waitlisted student promoted into a free seat also gets one due (only one, AC 10).
    const svc2 = await createService(fx.admin, env, { title: 'Chess', capacity: 1, fee_amount_paise: 5000 });
    await optIn(fx.parentAuth, env, svc2.id);
    await app.request(
      '/v1/me/active-child',
      { method: 'PUT', headers: jsonHeaders(fx.parent2Auth), body: JSON.stringify({ student_id: fx.student2Id }) },
      env,
    );
    expect((await optIn(fx.parent2Auth, env, svc2.id)).status).toBe(201); // waitlisted
    expect(((await (await parentFees(env, fx.parent2Auth)).json()) as { data: Due[] }).data).toHaveLength(0);
    await app.request(`/v1/admin/services/${svc2.id}`, {
      method: 'PATCH',
      headers: jsonHeaders(fx.admin),
      body: JSON.stringify({ capacity: 2 }),
    }, env);
    const promote = await app.request(`/v1/admin/services/${svc2.id}/waitlist/promote`, { method: 'POST', headers: fx.admin }, env);
    expect(promote.status).toBe(200);
    const after = (await (await parentFees(env, fx.parent2Auth)).json()) as { data: Due[] };
    expect(after.data).toHaveLength(1);
    expect(after.data[0]).toMatchObject({ source_id: svc2.id, amount_paise: 5000 });
  });

  it('AC 10: free services raise no due; bad service fee is refused', async () => {
    const fx = await seedServicesFixture(env, 'F14-FREE');
    const svc = await createService(fx.admin, env, { title: 'Library club', capacity: 5 });
    await optIn(fx.parentAuth, env, svc.id);
    expect(((await (await parentFees(env, fx.parentAuth)).json()) as { data: Due[] }).data).toHaveLength(0);
    const bad = await app.request(
      '/v1/admin/services',
      { method: 'POST', headers: jsonHeaders(fx.admin), body: JSON.stringify({ title: 'X', capacity: 1, fee_amount_paise: -5 }) },
      env,
    );
    expect(bad.status).toBe(422);
  });
});
