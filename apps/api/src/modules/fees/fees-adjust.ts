/** F56 — reductions of a fee, refunds, and corrections of wrong entries. Nothing is ever removed. */
import { addToBook, OFFICE_METHODS, type FeeStudent, type OfficeMethod } from './fees-book';
import {
  cleanText,
  deriveStatus,
  getDue,
  getJson,
  getPayment,
  methodOf,
  newId,
  NOTE_MAX,
  putJson,
  remainingPaise,
  returnedPaise,
  saveDue,
  savePayment,
  schoolNow,
  todayIst,
  validAmount,
  withDueLock,
  type FeeDueRecord,
  type FeePaymentRecord,
  type FeeReturn,
} from './fees-store';

export const CONCESSION_KINDS = ['sibling', 'scholarship', 'staff_child', 'financial_help', 'waiver', 'other'] as const;
export type ConcessionKind = (typeof CONCESSION_KINDS)[number];

export type FeeConcession = {
  id: string;
  kind: ConcessionKind;
  amount_paise: number;
  /** For the office only: it can say why a family needs help. */
  note: string;
  added_by_user_id: string;
  added_at: string;
  idempotency_key: string | null;
  removed: { at: string; by_user_id: string; reason: string } | null;
};

const concessionsKey = (dueId: string) => `fees:due:${dueId}:concessions`;

export async function listConcessions(kv: KVNamespace, dueId: string): Promise<FeeConcession[]> {
  return (await getJson<FeeConcession[]>(kv, concessionsKey(dueId))) ?? [];
}

type Fail<C extends string> = { ok: false; code: C; remaining_paise?: number };

export async function addConcession(
  kv: KVNamespace,
  dueId: string,
  input: { kind: unknown; amount_paise: unknown; note: unknown; user_id: string; idempotency_key: unknown },
): Promise<
  | { ok: true; due: FeeDueRecord; concession: FeeConcession; replayed: boolean }
  | Fail<'NOT_FOUND' | 'CANCELLED' | 'VALIDATION' | 'REASON_REQUIRED' | 'MORE_THAN_OWED'>
> {
  return withDueLock(dueId, async () => {
    const due = await getDue(kv, dueId);
    if (!due) return { ok: false, code: 'NOT_FOUND' };
    const rows = await listConcessions(kv, dueId);
    const key = cleanText(input.idempotency_key, 100);
    const earlier = key && rows.find((r) => r.idempotency_key === key);
    if (earlier) return { ok: true, due, concession: earlier, replayed: true };
    if (due.status === 'cancelled') return { ok: false, code: 'CANCELLED' };
    if (!validAmount(input.amount_paise)) return { ok: false, code: 'VALIDATION' };
    const kind = CONCESSION_KINDS.find((k) => k === input.kind);
    const note = cleanText(input.note, NOTE_MAX) ?? '';
    if (!kind || (kind === 'other' && !note)) return { ok: false, code: 'REASON_REQUIRED' };
    // Money already paid is given back as a refund, so that the two are never mixed up.
    const remaining = remainingPaise(due);
    if (input.amount_paise > remaining) return { ok: false, code: 'MORE_THAN_OWED', remaining_paise: remaining };

    const concession: FeeConcession = {
      id: newId('con'),
      kind,
      amount_paise: input.amount_paise,
      note,
      added_by_user_id: input.user_id,
      added_at: schoolNow().toISOString(),
      idempotency_key: key,
      removed: null,
    };
    await putJson(kv, concessionsKey(dueId), [...rows, concession]);
    due.concession_paise = (due.concession_paise ?? 0) + concession.amount_paise;
    due.status = deriveStatus(due);
    if (due.status === 'paid' && !due.late_fee_applied_on && due.due_date && todayIst() <= due.due_date) {
      due.settled_on_time = true;
    }
    due.updated_at = concession.added_at;
    await saveDue(kv, due);
    return { ok: true, due, concession, replayed: false };
  });
}

/** For a mistake. The row stays, with who took it back and why. */
export async function removeConcession(
  kv: KVNamespace,
  dueId: string,
  input: { concession_id: string; reason: unknown; user_id: string },
): Promise<{ ok: true; due: FeeDueRecord; concession: FeeConcession } | Fail<'NOT_FOUND' | 'CANCELLED' | 'REASON_REQUIRED' | 'ALREADY_REMOVED'>> {
  return withDueLock(dueId, async () => {
    const due = await getDue(kv, dueId);
    const rows = await listConcessions(kv, dueId);
    const row = rows.find((r) => r.id === input.concession_id);
    if (!due || !row) return { ok: false, code: 'NOT_FOUND' };
    if (due.status === 'cancelled') return { ok: false, code: 'CANCELLED' };
    if (row.removed) return { ok: false, code: 'ALREADY_REMOVED' };
    const reason = cleanText(input.reason, NOTE_MAX);
    if (!reason) return { ok: false, code: 'REASON_REQUIRED' };
    row.removed = { at: schoolNow().toISOString(), by_user_id: input.user_id, reason };
    await putJson(kv, concessionsKey(dueId), rows);
    due.concession_paise = (due.concession_paise ?? 0) - row.amount_paise;
    due.status = deriveStatus(due);
    if (due.status !== 'paid') due.settled_on_time = false;
    due.updated_at = row.removed.at;
    await saveDue(kv, due);
    return { ok: true, due: (await getDue(kv, dueId))!, concession: row };
  });
}

/**
 * - `refund`: the school gives money back. The family does not owe it again.
 * - `correction`: the money never came (a wrong entry, a bounced cheque). The whole payment stops
 *   counting and the fee is owed again.
 */
export async function returnPayment(
  kv: KVNamespace,
  paymentId: string,
  input: {
    kind: unknown;
    amount_paise: unknown;
    method: unknown;
    reason: unknown;
    user_id: string;
    idempotency_key: unknown;
    student: FeeStudent | null;
  },
): Promise<
  | { ok: true; due: FeeDueRecord; payment: FeePaymentRecord; entry: FeeReturn; replayed: boolean }
  | Fail<'NOT_FOUND' | 'VALIDATION' | 'REASON_REQUIRED' | 'ALREADY_RETURNED' | 'ONLINE_PAYMENT' | 'MORE_THAN_PAID'>
> {
  const found = await getPayment(kv, paymentId);
  if (!found) return { ok: false, code: 'NOT_FOUND' };
  return withDueLock(found.fee_due_id, async () => {
    const [due, payment] = await Promise.all([getDue(kv, found.fee_due_id), getPayment(kv, paymentId)]);
    if (!due || !payment) return { ok: false, code: 'NOT_FOUND' };
    const rows = payment.returns ?? [];
    const key = cleanText(input.idempotency_key, 100);
    const earlier = key && rows.find((r) => r.idempotency_key === key);
    if (earlier) return { ok: true, due, payment, entry: earlier, replayed: true };

    if (input.kind !== 'refund' && input.kind !== 'correction') return { ok: false, code: 'VALIDATION' };
    const reason = cleanText(input.reason, NOTE_MAX);
    if (!reason) return { ok: false, code: 'REASON_REQUIRED' };
    const left = payment.amount_paise - returnedPaise(payment);
    if (left === 0) return { ok: false, code: 'ALREADY_RETURNED' };
    let amount = left;
    let method = methodOf(payment);
    if (input.kind === 'correction') {
      // The payment company took this money, so it did come in.
      if (payment.channel === 'razorpay') return { ok: false, code: 'ONLINE_PAYMENT' };
      // Part of it was given back, so it cannot be an entry for money that never came.
      if (rows.length > 0) return { ok: false, code: 'ALREADY_RETURNED' };
    } else {
      if (!validAmount(input.amount_paise)) return { ok: false, code: 'VALIDATION' };
      if (!OFFICE_METHODS.includes(input.method as OfficeMethod)) return { ok: false, code: 'VALIDATION' };
      if (input.amount_paise > left) return { ok: false, code: 'MORE_THAN_PAID', remaining_paise: left };
      amount = input.amount_paise;
      method = input.method as OfficeMethod;
    }

    const entry: FeeReturn = {
      id: newId('ret'),
      kind: input.kind,
      amount_paise: amount,
      method,
      reason,
      on: todayIst(),
      at: schoolNow().toISOString(),
      by_user_id: input.user_id,
      idempotency_key: key,
    };
    payment.returns = [...rows, entry];
    await savePayment(kv, payment);
    if (entry.kind === 'refund') {
      due.refunded_paise = (due.refunded_paise ?? 0) + amount;
    } else {
      due.amount_paid_paise -= amount;
      due.status = deriveStatus(due);
      if (due.status !== 'paid') due.settled_on_time = false;
    }
    due.updated_at = entry.at;
    await saveDue(kv, due);
    await addToBook(kv, entry.id, {
      kind: entry.kind,
      day: entry.on,
      at: entry.at,
      payment_id: payment.id,
      receipt_no: payment.receipt_no ?? '',
      student_name: input.student?.name ?? '',
      admission_no: input.student?.admission_no ?? '',
      title: due.title,
      method,
      amount_paise: amount,
      note: reason,
    });
    // Read again: money that is owed once more can bring the late fee with it.
    return { ok: true, due: (await getDue(kv, due.id))!, payment, entry, replayed: false };
  });
}
