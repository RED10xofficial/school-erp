/** F56 — receipts, reductions, refunds, corrections and the daily collection report. */
import type { Context, Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { schoolHeader } from '../exams/report-card-store';
import { parentAccess } from './checkout';
import { collectionFile, collectionReport, REPORT_MAX_DAYS } from './collection-report';
import { addConcession, removeConcession, returnPayment } from './fees-adjust';
import { dueSummary, getDue, getPayment, paymentSummary, todayIst, validDate, withReceiptNo, type FeePaymentRecord } from './fees-store';
import { receiptHtml } from './receipt-html';
import { feeStudent } from './student-labels';

const FEATURE = 'fees';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const FAILURES = {
  NOT_FOUND: [404, 'Not found'],
  FORBIDDEN: [403, 'You cannot open the fees of this child'],
  CANCELLED: [409, 'This fee is cancelled'],
  VALIDATION: [422, 'Check the amount and the other fields'],
  REASON_REQUIRED: [422, 'A reason is required'],
  MORE_THAN_OWED: [422, 'The reduction is more than what is still owed. Give paid money back as a refund.'],
  ALREADY_REMOVED: [409, 'This reduction was already taken back'],
  ALREADY_RETURNED: [409, 'This payment was already corrected or given back'],
  ONLINE_PAYMENT: [409, 'An online payment cannot be corrected. Record a refund.'],
  MORE_THAN_PAID: [422, 'The refund is more than what is left of this payment'],
  BAD_DATES: [422, `Choose at most ${REPORT_MAX_DAYS} days, not in the future`],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES, extra: { remaining_paise?: number } = {}) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message, ...extra } }, status);
}

async function readBody(c: Ctx): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

const language = (c: Ctx) => (c.req.query('lang') === 'ml' ? 'ml' : 'en');

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action, meta });
}

async function postConcession(c: Ctx) {
  const body = await readBody(c);
  const result = await addConcession(c.env.KV, c.req.param('dueId') ?? '', {
    kind: body.kind,
    amount_paise: body.amount_paise,
    note: body.note,
    user_id: c.get('userId'),
    idempotency_key: c.req.header('Idempotency-Key'),
  });
  if (!result.ok) return fail(c, 'concession_add', result.code, { remaining_paise: result.remaining_paise });
  if (!result.replayed) {
    await audit(c, 'fees.concession_add', {
      due_id: result.due.id,
      concession_id: result.concession.id,
      kind: result.concession.kind,
      amount_paise: String(result.concession.amount_paise),
    });
  }
  logFeatureSuccess(c, FEATURE, 'concession_add', { due_id: result.due.id });
  return c.json(dueSummary(result.due), result.replayed ? 200 : 201);
}

async function postRemoveConcession(c: Ctx) {
  const body = await readBody(c);
  const result = await removeConcession(c.env.KV, c.req.param('dueId') ?? '', {
    concession_id: c.req.param('concessionId') ?? '',
    reason: body.reason,
    user_id: c.get('userId'),
  });
  if (!result.ok) return fail(c, 'concession_remove', result.code);
  await audit(c, 'fees.concession_remove', { due_id: result.due.id, concession_id: result.concession.id });
  logFeatureSuccess(c, FEATURE, 'concession_remove', { due_id: result.due.id });
  return c.json(dueSummary(result.due));
}

async function postReturn(c: Ctx) {
  const body = await readBody(c);
  const payment = await getPayment(c.env.KV, c.req.param('paymentId') ?? '');
  if (!payment) return fail(c, 'payment_return', 'NOT_FOUND');
  // Money is given back against a receipt, so a payment from before receipts gets its number first.
  await withReceiptNo(c.env.KV, payment);
  const result = await returnPayment(c.env.KV, payment.id, {
    kind: body.kind,
    amount_paise: body.amount_paise,
    method: body.method,
    reason: body.reason,
    user_id: c.get('userId'),
    idempotency_key: c.req.header('Idempotency-Key'),
    student: await feeStudent(c.env.KV, payment.student_id),
  });
  if (!result.ok) return fail(c, 'payment_return', result.code, { remaining_paise: result.remaining_paise });
  if (!result.replayed) {
    await audit(c, `fees.${result.entry.kind}`, {
      due_id: result.due.id,
      payment_id: result.payment.id,
      amount_paise: String(result.entry.amount_paise),
    });
  }
  logFeatureSuccess(c, FEATURE, 'payment_return', { due_id: result.due.id, kind: result.entry.kind });
  return c.json({ due: dueSummary(result.due), payment: paymentSummary(result.payment) }, result.replayed ? 200 : 201);
}

async function receiptPage(c: Ctx, payment: FeePaymentRecord) {
  const [row, due, student, school] = await Promise.all([
    withReceiptNo(c.env.KV, payment),
    getDue(c.env.KV, payment.fee_due_id),
    feeStudent(c.env.KV, payment.student_id),
    schoolHeader(c.env.KV),
  ]);
  logFeatureSuccess(c, FEATURE, 'receipt', { payment_id: payment.id });
  return c.json({ receipt_no: row.receipt_no, html: receiptHtml({ payment: row, title: due?.title ?? '', student, school }, language(c)) });
}

async function getAdminReceipt(c: Ctx) {
  const payment = await getPayment(c.env.KV, c.req.param('paymentId') ?? '');
  return payment ? receiptPage(c, payment) : fail(c, 'receipt', 'NOT_FOUND');
}

async function getParentReceipt(c: Ctx) {
  const studentId = c.get('session').activeStudentId ?? null;
  const access = await parentAccess(c.env.KV, c.get('userId'), studentId);
  if (!access.ok) return fail(c, 'receipt', access.code === 'FROZEN' || access.code === 'NOT_LINKED' ? 'FORBIDDEN' : 'NOT_FOUND');
  const payment = await getPayment(c.env.KV, c.req.param('paymentId') ?? '');
  // A payment for another child is "not found", never "forbidden".
  if (!payment || payment.student_id !== studentId) return fail(c, 'receipt', 'NOT_FOUND');
  return receiptPage(c, payment);
}

function reportRange(c: Ctx): { from: string; to: string } | null {
  const today = todayIst();
  const from = c.req.query('from') ?? today;
  const to = c.req.query('to') ?? from;
  if (!validDate(from) || !validDate(to) || from > to || to > today) return null;
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 < REPORT_MAX_DAYS ? { from, to } : null;
}

async function getCollection(c: Ctx) {
  const range = reportRange(c);
  if (!range) return fail(c, 'collection', 'BAD_DATES');
  const report = await collectionReport(c.env.KV, range.from, range.to);
  logFeatureSuccess(c, FEATURE, 'collection', { from: range.from, to: range.to });
  return c.json(report);
}

async function getCollectionFile(c: Ctx) {
  const range = reportRange(c);
  if (!range) return fail(c, 'collection_file', 'BAD_DATES');
  const bytes = collectionFile(await collectionReport(c.env.KV, range.from, range.to), language(c));
  await audit(c, 'fees.collection_file', range);
  logFeatureSuccess(c, FEATURE, 'collection_file', { from: range.from, to: range.to });
  return new Response(bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="fees-${range.from}-${range.to}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

export function registerFeeOfficeRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;

  app.post('/v1/admin/fees/dues/:dueId/concessions', ...admin, postConcession);
  app.post('/v1/admin/fees/dues/:dueId/concessions/:concessionId/remove', ...admin, postRemoveConcession);
  app.post('/v1/admin/fees/payments/:paymentId/returns', ...admin, postReturn);
  app.get('/v1/admin/fees/payments/:paymentId/receipt', ...admin, getAdminReceipt);
  app.get('/v1/admin/fees/collection', ...admin, getCollection);
  app.get('/v1/admin/fees/collection/file', ...admin, getCollectionFile);
  app.get('/v1/linked-contact/fees/payments/:paymentId/receipt', ...parent, getParentReceipt);
}
