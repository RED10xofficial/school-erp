import { findLinkedContactByUserId, linkedContactStudentView } from '../roster/roster-store';
import { getDue, recordPayment, remainingPaise, type FeeDueRecord, type FeePaymentRecord } from './fees-store';
import type { GatewayName, PaymentGateway } from './payment-gateway';
import { feeStudent } from './student-labels';

export type CheckoutOrderStatus = 'created' | 'paid' | 'failed' | 'refund_required';

export type CheckoutOrder = {
  id: string;
  gateway: GatewayName;
  due_id: string;
  student_id: string;
  amount_paise: number;
  user_id: string;
  linked_contact_id: string;
  status: CheckoutOrderStatus;
  payment_id: string | null;
  payment_ref: string | null;
  /** Captured online but not needed (e.g. cash came in first): the office refunds this. */
  refund_paise: number;
  created_at: string;
  updated_at: string | null;
};

const ORDER_TTL_SECS = 60 * 60 * 24;
const orderKey = (id: string) => `fees:order:${id}`;
const refundListKey = 'fees:refund-order-ids';

async function getOrder(kv: KVNamespace, id: string): Promise<CheckoutOrder | null> {
  const raw = await kv.get(orderKey(id));
  return raw ? (JSON.parse(raw) as CheckoutOrder) : null;
}

async function saveOrder(kv: KVNamespace, order: CheckoutOrder): Promise<void> {
  await kv.put(orderKey(order.id), JSON.stringify(order), { expirationTtl: ORDER_TTL_SECS });
}

type AccessFail = { ok: false; code: 'NOT_SET' | 'FROZEN' | 'NOT_LINKED' | 'NOT_FOUND' };

async function parentAccess(
  kv: KVNamespace,
  userId: string,
  studentId: string | null,
): Promise<{ ok: true; linkedContactId: string } | AccessFail> {
  if (!studentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code };
  const lc = await findLinkedContactByUserId(kv, userId);
  if (!lc) return { ok: false, code: 'NOT_LINKED' };
  return { ok: true, linkedContactId: lc.id };
}

/** AC 2 / AC 5 — a linked, non-frozen parent starts paying what is left on a due. */
export async function startCheckout(
  kv: KVNamespace,
  gateway: PaymentGateway,
  input: { userId: string; activeStudentId: string | null; dueId: string },
): Promise<
  | { ok: true; order: CheckoutOrder; due: FeeDueRecord }
  | AccessFail
  | { ok: false; code: 'DUE_NOT_FOUND' | 'NOTHING_OWED' }
> {
  const access = await parentAccess(kv, input.userId, input.activeStudentId);
  if (!access.ok) return access;
  const due = await getDue(kv, input.dueId);
  // A due on another child is "not found", never "forbidden" (no IDOR probing).
  if (!due || due.student_id !== input.activeStudentId) return { ok: false, code: 'DUE_NOT_FOUND' };
  const remaining = remainingPaise(due);
  if (remaining === 0) return { ok: false, code: 'NOTHING_OWED' };

  const gatewayOrder = await gateway.createOrder({ amount_paise: remaining, receipt: due.id });
  const order: CheckoutOrder = {
    id: gatewayOrder.order_id,
    gateway: gateway.name,
    due_id: due.id,
    student_id: due.student_id,
    amount_paise: gatewayOrder.amount_paise,
    user_id: input.userId,
    linked_contact_id: access.linkedContactId,
    status: 'created',
    payment_id: null,
    payment_ref: null,
    refund_paise: 0,
    created_at: new Date().toISOString(),
    updated_at: null,
  };
  await saveOrder(kv, order);
  return { ok: true, order, due };
}

/**
 * AC 2, 4, 7, 9 — the gateway reports back. Only a verified capture writes to the ledger;
 * a capture for a due that is already settled records nothing and flags a refund.
 * Repeating the call returns the first outcome.
 */
export async function confirmCheckout(
  kv: KVNamespace,
  gateway: PaymentGateway,
  input: { userId: string; orderId: string; outcome?: unknown },
): Promise<
  | {
      ok: true;
      order: CheckoutOrder;
      due: FeeDueRecord;
      payment: FeePaymentRecord | null;
      replayed: boolean;
    }
  | { ok: false; code: 'ORDER_NOT_FOUND' | 'DECLINED' | 'INVALID'; order?: CheckoutOrder }
> {
  const order = await getOrder(kv, input.orderId);
  if (!order || order.user_id !== input.userId || order.gateway !== gateway.name) {
    return { ok: false, code: 'ORDER_NOT_FOUND' };
  }
  if (order.status !== 'created') {
    const due = await getDue(kv, order.due_id);
    if (!due) return { ok: false, code: 'ORDER_NOT_FOUND' };
    if (order.status === 'failed') return { ok: false, code: 'DECLINED', order };
    return { ok: true, order, due, payment: null, replayed: true };
  }

  const verified = await gateway.verifyPayment({ order_id: order.id, outcome: input.outcome });
  if (!verified.ok) {
    if (verified.reason === 'INVALID') return { ok: false, code: 'INVALID' };
    order.status = 'failed';
    order.updated_at = new Date().toISOString();
    await saveOrder(kv, order);
    return { ok: false, code: 'DECLINED', order };
  }

  order.payment_ref = verified.payment_ref;
  const due = await getDue(kv, order.due_id);
  if (!due) return { ok: false, code: 'ORDER_NOT_FOUND' };
  let payment: FeePaymentRecord | null = null;
  let latestDue = due;
  const result = await recordPayment(kv, due.id, {
    amount_paise: order.amount_paise,
    channel: 'razorpay',
    payer_linked_contact_id: order.linked_contact_id,
    external_ref: verified.payment_ref,
    recorded_by_user_id: null,
    cap_to_remaining: true,
    student: await feeStudent(kv, order.student_id),
  });
  if (result.ok) {
    payment = result.payment;
    latestDue = result.due;
  } else {
    latestDue = (await getDue(kv, due.id)) ?? due;
  }
  const appliedPaise = payment?.amount_paise ?? 0;
  order.refund_paise = order.amount_paise - appliedPaise;
  order.payment_id = payment?.id ?? null;
  order.status = order.refund_paise > 0 ? 'refund_required' : 'paid';
  order.updated_at = new Date().toISOString();
  await saveOrder(kv, order);
  if (order.refund_paise > 0) {
    // Kept without expiry so the office can see every refund it owes.
    await kv.put(`fees:refund-order:${order.id}`, JSON.stringify(order));
    const ids = JSON.parse((await kv.get(refundListKey)) ?? '[]') as string[];
    ids.unshift(order.id);
    await kv.put(refundListKey, JSON.stringify(ids));
  }
  return { ok: true, order, due: latestDue, payment, replayed: false };
}

export async function listRefundOrders(kv: KVNamespace): Promise<CheckoutOrder[]> {
  const ids = JSON.parse((await kv.get(refundListKey)) ?? '[]') as string[];
  const rows = await Promise.all(
    ids.map(async (id) => {
      const raw = await kv.get(`fees:refund-order:${id}`);
      return raw ? (JSON.parse(raw) as CheckoutOrder) : null;
    }),
  );
  return rows.filter((row): row is CheckoutOrder => row != null);
}

export { parentAccess };
