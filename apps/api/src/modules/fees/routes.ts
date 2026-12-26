import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { getStudent } from '../roster/roster-store';
import { confirmCheckout, listRefundOrders, parentAccess, startCheckout } from './checkout';
import { listConcessions } from './fees-adjust';
import {
  addFine,
  cancelDue,
  createDue,
  daysOverdue,
  dueSummary,
  getDue,
  listAllDues,
  listDueFines,
  listDuePayments,
  listStudentDues,
  netPaidPaise,
  paymentSummary,
  recordPayment,
  remainingPaise,
  type FeeDueRecord,
  type FeeDueStatus,
} from './fees-store';
import { registerFeeOfficeRoutes } from './office-routes';
import { paymentGateway } from './payment-gateway';
import { feeStudent, studentLabels } from './student-labels';

const FEATURE = 'fees';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

function err(code: string, message: string, extra?: Record<string, unknown>) {
  return { error: { code, message, ...extra } };
}

async function readJson<T>(c: Ctx): Promise<T | null> {
  try {
    return (await c.req.json()) as T;
  } catch {
    return null;
  }
}

const STATUSES: FeeDueStatus[] = ['open', 'partial', 'paid', 'cancelled'];

function onlinePayment(env: Env) {
  const gateway = paymentGateway(env);
  return gateway ? { available: true, provider: gateway.name } : { available: false, provider: null };
}

function totals(dues: FeeDueRecord[]) {
  const live = dues.filter((d) => d.status !== 'cancelled');
  return {
    outstanding_paise: live.reduce((sum, d) => sum + remainingPaise(d), 0),
    paid_paise: live.reduce((sum, d) => sum + netPaidPaise(d), 0),
    open_count: live.filter((d) => d.status === 'open' || d.status === 'partial').length,
  };
}

// --- Admin -----------------------------------------------------------------

export async function getAdminDuesRoute(c: Ctx) {
  const status = c.req.query('status');
  if (status && !STATUSES.includes(status as FeeDueStatus)) {
    return c.json(err('VALIDATION_ERROR', 'Unknown status'), 400);
  }
  const studentId = c.req.query('student_id')?.trim();
  let dues = studentId ? await listStudentDues(c.env.KV, studentId) : await listAllDues(c.env.KV);
  const summaryTotals = totals(dues);
  if (status) dues = dues.filter((d) => d.status === status);
  const labels = await studentLabels(
    c.env.KV,
    dues.map((d) => d.student_id),
  );
  const refunds = await listRefundOrders(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_list', { count: dues.length });
  return c.json({
    data: dues.map((d) => ({
      ...dueSummary(d),
      days_overdue: daysOverdue(d),
      student_name: labels.get(d.student_id)?.name ?? '',
      admission_no: labels.get(d.student_id)?.admission_no ?? '',
      class_label: labels.get(d.student_id)?.class_label ?? '',
    })),
    totals: summaryTotals,
    refunds_pending: refunds.map((o) => ({
      order_id: o.id,
      due_id: o.due_id,
      student_id: o.student_id,
      refund_paise: o.refund_paise,
      payment_ref: o.payment_ref,
      created_at: o.created_at,
    })),
    online_payment: onlinePayment(c.env),
  });
}

export async function getAdminDueRoute(c: Ctx) {
  const due = await getDue(c.env.KV, c.req.param('dueId') ?? '');
  if (!due) return c.json(err('NOT_FOUND', 'Due not found'), 404);
  const [payments, fines, concessions, labels] = await Promise.all([
    listDuePayments(c.env.KV, due.id),
    listDueFines(c.env.KV, due.id),
    listConcessions(c.env.KV, due.id),
    studentLabels(c.env.KV, [due.student_id]),
  ]);
  return c.json({
    due: { ...dueSummary(due), student_name: labels.get(due.student_id)?.name ?? '' },
    payments: payments.map(paymentSummary),
    concessions: concessions.map(({ id, kind, amount_paise, note, added_at, removed }) => ({
      id,
      kind,
      amount_paise,
      note,
      added_at,
      removed: removed && { at: removed.at, reason: removed.reason },
    })),
    fines: [
      ...fines.map((f) => ({ id: f.id, amount_paise: f.amount_paise, reason: f.reason, added_at: f.added_at, late_fee: false })),
      ...(due.late_fee_applied_on && due.late_fee_paise
        ? [{ id: `late_${due.id}`, amount_paise: due.late_fee_paise, reason: null, added_at: due.late_fee_applied_on, late_fee: true }]
        : []),
    ],
  });
}

export async function postAdminDueRoute(c: Ctx) {
  const body = await readJson<{
    student_id?: string;
    title?: string;
    amount_paise?: number;
    fine_paise?: number;
    due_date?: string | null;
    late_fee_paise?: number | null;
  }>(c);
  if (!body) return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  const student = body.student_id ? await getStudent(c.env.KV, body.student_id) : null;
  if (!student) {
    logFeatureError(c, FEATURE, 'admin_create_due', 'STUDENT_NOT_FOUND');
    return c.json(err('VALIDATION_ERROR', 'Student not found'), 422);
  }
  const result = await createDue(c.env.KV, {
    student_id: student.id,
    title: body.title,
    amount_paise: body.amount_paise,
    fine_paise: body.fine_paise,
    due_date: body.due_date,
    late_fee_paise: body.late_fee_paise,
    created_by_user_id: c.get('userId'),
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_create_due', result.code);
    return c.json(err('VALIDATION_ERROR', result.message), 422);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'fees.due_create',
    meta: { due_id: result.due.id, student_id: student.id, amount_paise: String(result.due.amount_paise) },
  });
  logFeatureSuccess(c, FEATURE, 'admin_create_due', { due_id: result.due.id });
  return c.json(dueSummary(result.due), 201);
}

export async function postAdminFineRoute(c: Ctx) {
  const body = await readJson<{ amount_paise?: number; reason?: string }>(c);
  if (!body) return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  const result = await addFine(c.env.KV, c.req.param('dueId') ?? '', {
    amount_paise: body.amount_paise,
    reason: body.reason,
    added_by_user_id: c.get('userId'),
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_fine', result.code);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Due not found'), 404);
    if (result.code === 'CANCELLED') return c.json(err('DUE_CANCELLED', 'Due is cancelled'), 409);
    return c.json(err('VALIDATION_ERROR', result.message ?? 'Invalid fine'), 422);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'fees.fine_add',
    meta: { due_id: result.due.id, amount_paise: String(result.fine.amount_paise) },
  });
  logFeatureSuccess(c, FEATURE, 'admin_fine', { due_id: result.due.id });
  return c.json(dueSummary(result.due), 201);
}

/** AC 3 — office cash/offline payment. Works even when the student is frozen (AC 5). */
export async function postAdminCashPaymentRoute(c: Ctx) {
  const body = await readJson<{
    amount_paise?: number;
    note?: string;
    external_ref?: string;
    idempotency_key?: string;
    method?: string;
    received_on?: string;
  }>(c);
  if (!body) return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  const idempotencyKey = c.req.header('Idempotency-Key') ?? body.idempotency_key;
  const due = await getDue(c.env.KV, c.req.param('dueId') ?? '');
  const result = await recordPayment(c.env.KV, c.req.param('dueId') ?? '', {
    amount_paise: body.amount_paise,
    channel: 'cash',
    note: body.note,
    external_ref: body.external_ref,
    recorded_by_user_id: c.get('userId'),
    idempotency_key: idempotencyKey,
    method: body.method,
    received_on: body.received_on,
    student: due && (await feeStudent(c.env.KV, due.student_id)),
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_cash', result.code);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Due not found'), 404);
    if (result.code === 'CANCELLED') return c.json(err('DUE_CANCELLED', 'Due is cancelled'), 409);
    if (result.code === 'ALREADY_PAID') return c.json(err('ALREADY_PAID', 'This due is fully paid'), 409);
    if (result.code === 'OVERPAY') {
      return c.json(
        err('OVERPAY', 'Amount is more than what is owed', { remaining_paise: result.remaining_paise }),
        422,
      );
    }
    return c.json(err('VALIDATION_ERROR', result.message ?? 'Invalid payment'), 422);
  }
  if (!result.replayed) {
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'fees.cash_payment',
      meta: { due_id: result.due.id, payment_id: result.payment.id, amount_paise: String(result.payment.amount_paise) },
    });
  }
  logFeatureSuccess(c, FEATURE, 'admin_cash', { due_id: result.due.id, replayed: result.replayed });
  return c.json(
    { due: dueSummary(result.due), payment: paymentSummary(result.payment), replayed: result.replayed },
    result.replayed ? 200 : 201,
  );
}

export async function postAdminCancelDueRoute(c: Ctx) {
  const result = await cancelDue(c.env.KV, c.req.param('dueId') ?? '');
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_cancel', result.code);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Due not found'), 404);
    if (result.code === 'CANCELLED') return c.json(err('DUE_CANCELLED', 'Due is already cancelled'), 409);
    return c.json(err('HAS_PAYMENTS', 'Payments exist on this due; refund them first'), 409);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'fees.due_cancel',
    meta: { due_id: result.due.id },
  });
  logFeatureSuccess(c, FEATURE, 'admin_cancel', { due_id: result.due.id });
  return c.json(dueSummary(result.due));
}

// --- Parent (LinkedContact) --------------------------------------------------

function accessError(c: Ctx, code: 'NOT_SET' | 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND') {
  if (code === 'NOT_SET') return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  if (code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
  if (code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Student not found'), 404);
  return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
}

/** AC 1 — every active linked guardian of the child sees the same dues. */
export async function getLinkedContactFeesRoute(c: Ctx) {
  const studentId = c.get('session').activeStudentId ?? null;
  const access = await parentAccess(c.env.KV, c.get('userId'), studentId);
  if (!access.ok) {
    logFeatureError(c, FEATURE, 'parent_list', access.code);
    return accessError(c, access.code);
  }
  // A cancelled fee stays when it was paid once: the family can still open that receipt.
  const all = await listStudentDues(c.env.KV, studentId!);
  const paid = await Promise.all(all.map((d) => listDuePayments(c.env.KV, d.id)));
  const payments = new Map(all.map((d, i) => [d.id, paid[i]!]));
  const dues = all.filter((d) => d.status !== 'cancelled' || payments.get(d.id)!.length > 0);
  const withPayments = await Promise.all(
    dues.map(async (d) => ({
      ...dueSummary(d),
      // The office's note stays in the office.
      concessions: d.concession_paise
        ? (await listConcessions(c.env.KV, d.id)).flatMap(({ id, kind, amount_paise, removed }) =>
            removed ? [] : [{ id, kind, amount_paise }],
          )
        : [],
      payments: payments.get(d.id)!.map(paymentSummary).map((p) => ({
        id: p.id,
        amount_paise: p.amount_paise,
        channel: p.channel,
        method: p.method,
        recorded_at: p.recorded_at,
        received_on: p.received_on,
        receipt_no: p.receipt_no,
        returns: p.returns,
        paid_by_me: p.payer_linked_contact_id === access.linkedContactId,
      })),
    })),
  );
  // Open first (soonest due date), then settled ones newest first.
  withPayments.sort((a, b) => {
    const aOpen = a.remaining_paise > 0 ? 0 : 1;
    const bOpen = b.remaining_paise > 0 ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    if (aOpen === 0) return (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999');
    return (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at);
  });
  logFeatureSuccess(c, FEATURE, 'parent_list', { count: dues.length });
  return c.json({ data: withPayments, totals: totals(dues), online_payment: onlinePayment(c.env) });
}

export async function postLinkedContactCheckoutRoute(c: Ctx) {
  const gateway = paymentGateway(c.env);
  if (!gateway) {
    logFeatureError(c, FEATURE, 'parent_checkout', 'UNAVAILABLE');
    return c.json(err('PAYMENTS_UNAVAILABLE', 'Online payment is not set up yet. Please pay at the school office.'), 503);
  }
  const result = await startCheckout(c.env.KV, gateway, {
    userId: c.get('userId'),
    activeStudentId: c.get('session').activeStudentId ?? null,
    dueId: c.req.param('dueId') ?? '',
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'parent_checkout', result.code);
    if (result.code === 'DUE_NOT_FOUND') return c.json(err('NOT_FOUND', 'Due not found'), 404);
    if (result.code === 'NOTHING_OWED') return c.json(err('ALREADY_PAID', 'This due is fully paid'), 409);
    return accessError(c, result.code);
  }
  logFeatureSuccess(c, FEATURE, 'parent_checkout', { due_id: result.due.id, gateway: gateway.name });
  return c.json(
    {
      order_id: result.order.id,
      amount_paise: result.order.amount_paise,
      currency: 'INR',
      provider: gateway.name,
      due: dueSummary(result.due),
    },
    201,
  );
}

export async function postLinkedContactConfirmRoute(c: Ctx) {
  const gateway = paymentGateway(c.env);
  if (!gateway) {
    return c.json(err('PAYMENTS_UNAVAILABLE', 'Online payment is not set up yet.'), 503);
  }
  const body = (await readJson<{ outcome?: string }>(c)) ?? {};
  const result = await confirmCheckout(c.env.KV, gateway, {
    userId: c.get('userId'),
    orderId: c.req.param('orderId') ?? '',
    outcome: body.outcome,
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'parent_confirm', result.code);
    if (result.code === 'ORDER_NOT_FOUND') return c.json(err('NOT_FOUND', 'Payment order not found'), 404);
    if (result.code === 'INVALID') return c.json(err('VALIDATION_ERROR', 'Invalid payment confirmation'), 400);
    return c.json(err('PAYMENT_FAILED', 'Payment did not go through. You have not been charged.'), 402);
  }
  if (!result.replayed) {
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'fees.online_payment',
      meta: {
        due_id: result.due.id,
        order_id: result.order.id,
        payment_id: result.payment?.id ?? '',
        amount_paise: String(result.payment?.amount_paise ?? 0),
        refund_paise: String(result.order.refund_paise),
      },
    });
  }
  logFeatureSuccess(c, FEATURE, 'parent_confirm', {
    due_id: result.due.id,
    status: result.order.status,
    replayed: result.replayed,
  });
  return c.json({
    status: result.order.status,
    due: dueSummary(result.due),
    payment: result.payment ? paymentSummary(result.payment) : null,
    refund_paise: result.order.refund_paise,
  });
}

export function registerFeesRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  registerFeeOfficeRoutes(app);

  app.get('/v1/admin/fees/dues', ...admin, getAdminDuesRoute);
  app.post('/v1/admin/fees/dues', ...admin, postAdminDueRoute);
  app.get('/v1/admin/fees/dues/:dueId', ...admin, getAdminDueRoute);
  app.post('/v1/admin/fees/dues/:dueId/fines', ...admin, postAdminFineRoute);
  app.post('/v1/admin/fees/dues/:dueId/payments', ...admin, postAdminCashPaymentRoute);
  app.post('/v1/admin/fees/dues/:dueId/cancel', ...admin, postAdminCancelDueRoute);

  app.get('/v1/linked-contact/fees', ...parent, getLinkedContactFeesRoute);
  app.post(
    '/v1/linked-contact/fees/dues/:dueId/checkout',
    ...parent,
    rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:fees_checkout' }),
    postLinkedContactCheckoutRoute,
  );
  app.post(
    '/v1/linked-contact/fees/orders/:orderId/confirm',
    ...parent,
    rateLimit({ windowSecs: 60, maxRequests: 20, keyPrefix: 'rl:fees_confirm' }),
    postLinkedContactConfirmRoute,
  );
}
