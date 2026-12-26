/**
 * F14 — fee ledger (KV).
 *
 * A due is what a student owes (amount + fines). Payments are separate rows on the due;
 * "paid" is derived: sum(payments) >= amount + fine. Cash (admin) and online (parent)
 * payments share this one ledger.
 *
 * Money is always integer paise. A payment is never larger than what is still owed, so a
 * late online capture after cash (AC 7) or two parents paying at once (AC 4) cannot push a
 * due past paid: the second one is refused and flagged for a refund instead.
 *
 * F56 — a payment is never edited or deleted. What goes wrong is added to it (`returns`), and a
 * reduction is a row of its own (fees-adjust.ts).
 *
 * ponytail: KV has no transactions. Every write to one due runs under `withDueLock`, which
 * serialises requests inside one Worker isolate (the common case at single-school scale).
 * Two isolates can still race; move dues/payments to D1 (or a Durable Object per due)
 * before real money flows — recorded in project-status F14 notes.
 */
import { withKeyLock } from '../../lib/key-lock';
import { addToBook, OFFICE_METHODS, takeReceiptNo, type FeeStudent, type OfficeMethod, type PaymentMethod } from './fees-book';

export type FeeDueSourceType = 'manual' | 'service';
export type FeeDueStatus = 'open' | 'partial' | 'paid' | 'cancelled';
export type FeePaymentChannel = 'razorpay' | 'cash';

export type FeeDueRecord = {
  id: string;
  student_id: string;
  title: string;
  amount_paise: number;
  fine_paise: number;
  amount_paid_paise: number;
  /** F56 — reductions that count now; they lower what is owed. */
  concession_paise?: number;
  /** F56 — of the paid amount, what the school gave back. It is not owed again. */
  refunded_paise?: number;
  status: FeeDueStatus;
  due_date: string | null;
  /** Late fee that applies on its own once `due_date` passes with money still owed. */
  late_fee_paise?: number | null;
  /** Day (YYYY-MM-DD, India time) the late fee was added; null while not applied. */
  late_fee_applied_on?: string | null;
  /** Fully paid on or before the due date — the late fee can never apply. */
  settled_on_time?: boolean;
  source_type: FeeDueSourceType;
  source_id: string | null;
  created_at: string;
  created_by_user_id: string;
  updated_at: string | null;
  last_channel: FeePaymentChannel | null;
};

export type FeePaymentRecord = {
  id: string;
  fee_due_id: string;
  student_id: string;
  amount_paise: number;
  channel: FeePaymentChannel;
  payer_linked_contact_id: string | null;
  external_ref: string | null;
  note: string | null;
  recorded_by_user_id: string | null;
  recorded_at: string;
  /** F56 — how the family paid at the office; older rows are cash. */
  method?: OfficeMethod;
  /** F56 — the day in India the money came in, which can be before it was entered. */
  received_on?: string;
  /** F56 — older rows get a number when the receipt is first opened. */
  receipt_no?: string;
  /** F56 — the class on the day of the payment. */
  class_label?: string;
  returns?: FeeReturn[];
};

/** F56 — money given back, or an entry that was wrong (or a cheque that bounced). */
export type FeeReturn = {
  id: string;
  kind: 'refund' | 'correction';
  amount_paise: number;
  method: PaymentMethod;
  reason: string;
  /** The day in India. */
  on: string;
  at: string;
  by_user_id: string;
  idempotency_key: string | null;
};

export type FeeFineRecord = {
  id: string;
  fee_due_id: string;
  amount_paise: number;
  reason: string | null;
  added_by_user_id: string;
  added_at: string;
};

const P = {
  due: (id: string) => `fees:due:${id}`,
  allDueIds: 'fees:all-due-ids',
  studentDueIds: (studentId: string) => `fees:student:${studentId}:due-ids`,
  duePaymentIds: (dueId: string) => `fees:due:${dueId}:payment-ids`,
  dueFines: (dueId: string) => `fees:due:${dueId}:fines`,
  payment: (id: string) => `fees:payment:${id}`,
  paymentByRef: (channel: FeePaymentChannel, ref: string) => `fees:payment-ref:${channel}:${ref}`,
  cashIdem: (dueId: string, key: string) => `fees:cash-idem:${dueId}:${key}`,
  serviceDue: (studentId: string, serviceId: string) => `fees:service-due:${studentId}:${serviceId}`,
};

export const TITLE_MAX = 120;
export const NOTE_MAX = 300;
/** How far back the office can date a payment. */
const BACKDATE_DAYS = 366;
/** ₹10,00,000 — a sanity cap, not a business rule. */
export const AMOUNT_MAX_PAISE = 100_000_000;

/** Run work after any earlier write to the same due has finished (AC 4: no double-pay). */
export const withDueLock = withKeyLock;

/**
 * Ledger reads skip the per-request KV cache (middleware/kv-request-cache passes typed reads
 * through), so a write that waited on `withDueLock` sees what the previous request wrote.
 */
function freshGet(kv: KVNamespace, key: string): Promise<string | null> {
  return kv.get(key, { type: 'text' });
}

export async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await freshGet(kv, key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function validAmount(value: unknown, { allowZero = false } = {}): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= (allowZero ? 0 : 1) &&
    value <= AMOUNT_MAX_PAISE
  );
}

export function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

let clock: () => number = () => Date.now();
/** Tests move the clock to check late fees. */
export function setFeesClock(fn: (() => number) | null): void {
  clock = fn ?? (() => Date.now());
}

/** This moment. */
export const schoolNow = (): Date => new Date(clock());

/** The time in India (school time zone), YYYY-MM-DDTHH:MM. */
export function nowIst(): string {
  return new Date(clock() + 330 * 60_000).toISOString().slice(0, 16);
}

/** Today's date in India, YYYY-MM-DD. */
export function todayIst(): string {
  return nowIst().slice(0, 10);
}

/**
 * Late-fee rule: when the due date has passed (India time), the due has a late fee, the fee
 * was not settled on time and money is still owed, add the late fee to the fine. Works on the
 * record in memory; write paths save it inside the due's lock, so a read never races a payment.
 */
function withLateFee(due: FeeDueRecord): FeeDueRecord {
  if (!due.late_fee_paise || !due.due_date || due.late_fee_applied_on || due.settled_on_time) return due;
  if (due.status !== 'open' && due.status !== 'partial') return due;
  const today = todayIst();
  if (today <= due.due_date) return due;
  due.fine_paise += due.late_fee_paise;
  due.late_fee_applied_on = today;
  due.status = deriveStatus(due);
  return due;
}

/** Whole days past the due date (India time) while money is still owed; 0 when not overdue. */
export function daysOverdue(due: FeeDueRecord): number {
  if (!due.due_date || remainingPaise(due) === 0) return 0;
  return Math.max(0, Math.round((Date.parse(todayIst()) - Date.parse(due.due_date)) / 86_400_000));
}

export function totalOwedPaise(due: Pick<FeeDueRecord, 'amount_paise' | 'fine_paise' | 'concession_paise'>): number {
  return due.amount_paise + due.fine_paise - (due.concession_paise ?? 0);
}

export function remainingPaise(due: FeeDueRecord): number {
  if (due.status === 'cancelled') return 0;
  return Math.max(0, totalOwedPaise(due) - due.amount_paid_paise);
}

/** What the school has kept of the payments. */
export function netPaidPaise(due: FeeDueRecord): number {
  return due.amount_paid_paise - (due.refunded_paise ?? 0);
}

export const methodOf = (row: FeePaymentRecord): PaymentMethod => (row.channel === 'razorpay' ? 'online' : (row.method ?? 'cash'));

/** The day in India the money came in. */
export const receivedOn = (row: FeePaymentRecord): string =>
  row.received_on ?? new Date(Date.parse(row.recorded_at) + 330 * 60_000).toISOString().slice(0, 10);

export const isCorrected = (row: FeePaymentRecord): boolean => (row.returns ?? []).some((r) => r.kind === 'correction');

export const returnedPaise = (row: FeePaymentRecord): number =>
  (row.returns ?? []).reduce((sum, r) => sum + r.amount_paise, 0);

export function deriveStatus(due: FeeDueRecord): FeeDueStatus {
  if (due.status === 'cancelled') return 'cancelled';
  if (due.amount_paid_paise >= totalOwedPaise(due)) return 'paid';
  return due.amount_paid_paise > 0 ? 'partial' : 'open';
}

export function dueSummary(due: FeeDueRecord) {
  return {
    id: due.id,
    student_id: due.student_id,
    title: due.title,
    amount_paise: due.amount_paise,
    fine_paise: due.fine_paise,
    concession_paise: due.concession_paise ?? 0,
    refunded_paise: due.refunded_paise ?? 0,
    total_paise: totalOwedPaise(due),
    amount_paid_paise: due.amount_paid_paise,
    remaining_paise: remainingPaise(due),
    status: due.status,
    due_date: due.due_date,
    late_fee_paise: due.late_fee_paise ?? null,
    late_fee_applied: Boolean(due.late_fee_applied_on),
    late_fee_applied_on: due.late_fee_applied_on ?? null,
    source_type: due.source_type,
    source_id: due.source_id,
    last_channel: due.last_channel,
    created_at: due.created_at,
    updated_at: due.updated_at,
  };
}

export function paymentSummary(row: FeePaymentRecord) {
  return {
    id: row.id,
    fee_due_id: row.fee_due_id,
    amount_paise: row.amount_paise,
    channel: row.channel,
    payer_linked_contact_id: row.payer_linked_contact_id,
    external_ref: row.external_ref,
    note: row.note,
    recorded_at: row.recorded_at,
    method: methodOf(row),
    received_on: receivedOn(row),
    receipt_no: row.receipt_no ?? null,
    returns: (row.returns ?? []).map(({ id, kind, amount_paise, method, reason, on }) => ({ id, kind, amount_paise, method, reason, on })),
  };
}

export async function getDue(kv: KVNamespace, dueId: string): Promise<FeeDueRecord | null> {
  const due = await getJson<FeeDueRecord>(kv, P.due(dueId));
  return due ? withLateFee(due) : null;
}

export async function getPayment(kv: KVNamespace, paymentId: string): Promise<FeePaymentRecord | null> {
  return getJson<FeePaymentRecord>(kv, P.payment(paymentId));
}

export async function savePayment(kv: KVNamespace, row: FeePaymentRecord): Promise<void> {
  await putJson(kv, P.payment(row.id), row);
}

export async function saveDue(kv: KVNamespace, due: FeeDueRecord): Promise<void> {
  await putJson(kv, P.due(due.id), due);
}

export async function createDue(
  kv: KVNamespace,
  input: {
    student_id: string;
    title: unknown;
    amount_paise: unknown;
    fine_paise?: unknown;
    due_date?: unknown;
    late_fee_paise?: unknown;
    source_type?: FeeDueSourceType;
    source_id?: string | null;
    created_by_user_id: string;
  },
): Promise<{ ok: true; due: FeeDueRecord } | { ok: false; code: 'VALIDATION'; message: string }> {
  const title = cleanText(input.title, TITLE_MAX);
  if (!title) return { ok: false, code: 'VALIDATION', message: 'Title is required' };
  if (!validAmount(input.amount_paise)) {
    return { ok: false, code: 'VALIDATION', message: 'amount_paise must be a positive whole number of paise' };
  }
  const fine = input.fine_paise ?? 0;
  if (!validAmount(fine, { allowZero: true })) {
    return { ok: false, code: 'VALIDATION', message: 'fine_paise must be zero or more paise' };
  }
  if (input.due_date != null && input.due_date !== '' && !validDate(input.due_date)) {
    return { ok: false, code: 'VALIDATION', message: 'due_date must be YYYY-MM-DD' };
  }
  const lateFee = input.late_fee_paise ?? null;
  if (lateFee != null && lateFee !== 0) {
    if (!validAmount(lateFee)) {
      return { ok: false, code: 'VALIDATION', message: 'late_fee_paise must be a positive whole number of paise' };
    }
    if (!validDate(input.due_date)) {
      return { ok: false, code: 'VALIDATION', message: 'A late fee needs a due date' };
    }
  }

  const due: FeeDueRecord = {
    id: newId('due'),
    student_id: input.student_id,
    title,
    amount_paise: input.amount_paise,
    fine_paise: fine,
    amount_paid_paise: 0,
    status: 'open',
    due_date: validDate(input.due_date) ? input.due_date : null,
    late_fee_paise: validAmount(lateFee) ? lateFee : null,
    late_fee_applied_on: null,
    settled_on_time: false,
    source_type: input.source_type ?? 'manual',
    source_id: input.source_id ?? null,
    created_at: new Date().toISOString(),
    created_by_user_id: input.created_by_user_id,
    updated_at: null,
    last_channel: null,
  };
  await saveDue(kv, due);
  const all = (await getJson<string[]>(kv, P.allDueIds)) ?? [];
  all.unshift(due.id);
  await putJson(kv, P.allDueIds, all);
  const mine = (await getJson<string[]>(kv, P.studentDueIds(due.student_id))) ?? [];
  mine.unshift(due.id);
  await putJson(kv, P.studentDueIds(due.student_id), mine);
  return { ok: true, due };
}

export async function listStudentDues(kv: KVNamespace, studentId: string): Promise<FeeDueRecord[]> {
  const ids = (await getJson<string[]>(kv, P.studentDueIds(studentId))) ?? [];
  const rows = await Promise.all(ids.map((id) => getDue(kv, id)));
  return rows.filter((row): row is FeeDueRecord => row != null);
}

export async function listAllDues(kv: KVNamespace): Promise<FeeDueRecord[]> {
  const ids = (await getJson<string[]>(kv, P.allDueIds)) ?? [];
  const rows = await Promise.all(ids.map((id) => getDue(kv, id)));
  return rows.filter((row): row is FeeDueRecord => row != null);
}

/** F25 — students with at least one due that is `minDays` or more days overdue right now. */
export async function listOverdueStudentIds(kv: KVNamespace, minDays = 1): Promise<string[]> {
  const dues = await listAllDues(kv);
  return [...new Set(dues.filter((d) => daysOverdue(d) >= minDays).map((d) => d.student_id))];
}

/** F25 AC6 — an empty ledger means the school is not using fees yet. */
export async function hasAnyDues(kv: KVNamespace): Promise<boolean> {
  return ((await getJson<string[]>(kv, P.allDueIds)) ?? []).length > 0;
}

export async function listDuePayments(kv: KVNamespace, dueId: string): Promise<FeePaymentRecord[]> {
  const ids = (await getJson<string[]>(kv, P.duePaymentIds(dueId))) ?? [];
  const rows = await Promise.all(ids.map((id) => getJson<FeePaymentRecord>(kv, P.payment(id))));
  return rows
    .filter((row): row is FeePaymentRecord => row != null)
    .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));
}

export async function listDueFines(kv: KVNamespace, dueId: string): Promise<FeeFineRecord[]> {
  return (await getJson<FeeFineRecord[]>(kv, P.dueFines(dueId))) ?? [];
}

/** AC 8 — a fine raises what is owed; a paid due with a new fine goes back to partial. */
export async function addFine(
  kv: KVNamespace,
  dueId: string,
  input: { amount_paise: unknown; reason?: unknown; added_by_user_id: string },
): Promise<
  | { ok: true; due: FeeDueRecord; fine: FeeFineRecord }
  | { ok: false; code: 'NOT_FOUND' | 'VALIDATION' | 'CANCELLED'; message?: string }
> {
  return withDueLock(dueId, async () => {
    const due = await getDue(kv, dueId);
    if (!due) return { ok: false, code: 'NOT_FOUND' };
    if (due.status === 'cancelled') return { ok: false, code: 'CANCELLED' };
    if (!validAmount(input.amount_paise)) {
      return { ok: false, code: 'VALIDATION', message: 'amount_paise must be a positive whole number of paise' };
    }
    if (due.fine_paise + input.amount_paise > AMOUNT_MAX_PAISE) {
      return { ok: false, code: 'VALIDATION', message: 'Fine too large' };
    }
    const fine: FeeFineRecord = {
      id: newId('fine'),
      fee_due_id: dueId,
      amount_paise: input.amount_paise,
      reason: cleanText(input.reason, NOTE_MAX),
      added_by_user_id: input.added_by_user_id,
      added_at: new Date().toISOString(),
    };
    const fines = await listDueFines(kv, dueId);
    fines.push(fine);
    await putJson(kv, P.dueFines(dueId), fines);

    due.fine_paise += input.amount_paise;
    due.status = deriveStatus(due);
    due.updated_at = fine.added_at;
    await saveDue(kv, due);
    return { ok: true, due, fine };
  });
}

/** Admin cancels a due while the school holds no money for it. */
export async function cancelDue(
  kv: KVNamespace,
  dueId: string,
): Promise<{ ok: true; due: FeeDueRecord } | { ok: false; code: 'NOT_FOUND' | 'HAS_PAYMENTS' | 'CANCELLED' }> {
  return withDueLock(dueId, async () => {
    const due = await getDue(kv, dueId);
    if (!due) return { ok: false, code: 'NOT_FOUND' };
    if (due.status === 'cancelled') return { ok: false, code: 'CANCELLED' };
    if (netPaidPaise(due) > 0) return { ok: false, code: 'HAS_PAYMENTS' };
    due.status = 'cancelled';
    due.updated_at = new Date().toISOString();
    await saveDue(kv, due);
    return { ok: true, due };
  });
}

export type RecordPaymentResult =
  | { ok: true; due: FeeDueRecord; payment: FeePaymentRecord; replayed: boolean }
  | {
      ok: false;
      code: 'NOT_FOUND' | 'VALIDATION' | 'CANCELLED' | 'ALREADY_PAID' | 'OVERPAY';
      message?: string;
      remaining_paise?: number;
    };

/**
 * Write one payment row against a due. Idempotent:
 * - online: the gateway payment id (external_ref) is unique per channel (AC 7);
 * - cash: an optional idempotency key per due (AC 3), so a double-clicked "Record" is one row.
 */
export async function recordPayment(
  kv: KVNamespace,
  dueId: string,
  input: {
    amount_paise: unknown;
    channel: FeePaymentChannel;
    payer_linked_contact_id?: string | null;
    external_ref?: unknown;
    note?: unknown;
    recorded_by_user_id?: string | null;
    idempotency_key?: unknown;
    /** Online capture: apply only what is still owed (the rest is refunded by the office). */
    cap_to_remaining?: boolean;
    method?: unknown;
    received_on?: unknown;
    /** The child, for the day book. */
    student: FeeStudent | null;
  },
): Promise<RecordPaymentResult> {
  return withDueLock(dueId, async () => {
    const externalRef = cleanText(input.external_ref, 100);
    const idemKey = cleanText(input.idempotency_key, 100);

    if (externalRef && input.channel === 'razorpay') {
      const existingId = await freshGet(kv, P.paymentByRef('razorpay', externalRef));
      if (existingId) {
        const existing = await getJson<FeePaymentRecord>(kv, P.payment(existingId));
        const due = await getDue(kv, dueId);
        if (existing && due) return { ok: true, due, payment: existing, replayed: true };
      }
    }
    if (idemKey && input.channel === 'cash') {
      const existingId = await freshGet(kv, P.cashIdem(dueId, idemKey));
      if (existingId) {
        const existing = await getJson<FeePaymentRecord>(kv, P.payment(existingId));
        const due = await getDue(kv, dueId);
        if (existing && due) return { ok: true, due, payment: existing, replayed: true };
      }
    }

    const due = await getDue(kv, dueId);
    if (!due) return { ok: false, code: 'NOT_FOUND' };
    if (due.status === 'cancelled') return { ok: false, code: 'CANCELLED' };
    if (!validAmount(input.amount_paise)) {
      return { ok: false, code: 'VALIDATION', message: 'amount_paise must be a positive whole number of paise' };
    }
    const today = todayIst();
    const day = input.received_on == null || input.received_on === '' ? today : input.received_on;
    if (!validDate(day) || day > today || Date.parse(today) - Date.parse(day) > BACKDATE_DAYS * 86_400_000) {
      return { ok: false, code: 'VALIDATION', message: 'received_on must be a day in the last year, not in the future' };
    }
    const method = input.method ?? 'cash';
    if (!OFFICE_METHODS.includes(method as OfficeMethod)) {
      return { ok: false, code: 'VALIDATION', message: 'Unknown payment method' };
    }
    await dropLateFeeIfPaidOnTime(kv, due, input.amount_paise, day);
    const remaining = remainingPaise(due);
    if (remaining === 0) return { ok: false, code: 'ALREADY_PAID', remaining_paise: 0 };
    const amount = input.cap_to_remaining ? Math.min(input.amount_paise, remaining) : input.amount_paise;
    if (amount > remaining) {
      return { ok: false, code: 'OVERPAY', message: 'Amount is more than what is owed', remaining_paise: remaining };
    }

    const id = newId('pay');
    const payment: FeePaymentRecord = {
      id,
      fee_due_id: dueId,
      student_id: due.student_id,
      amount_paise: amount,
      channel: input.channel,
      payer_linked_contact_id: input.payer_linked_contact_id ?? null,
      external_ref: externalRef,
      note: cleanText(input.note, NOTE_MAX),
      recorded_by_user_id: input.recorded_by_user_id ?? null,
      recorded_at: schoolNow().toISOString(),
      ...(input.channel === 'cash' ? { method: method as OfficeMethod } : {}),
      received_on: day,
      receipt_no: await takeReceiptNo(kv, today, id),
      class_label: input.student?.class_label ?? '',
    };
    await savePayment(kv, payment);
    const ids = (await getJson<string[]>(kv, P.duePaymentIds(dueId))) ?? [];
    ids.push(payment.id);
    await putJson(kv, P.duePaymentIds(dueId), ids);
    if (externalRef && input.channel === 'razorpay') {
      await kv.put(P.paymentByRef('razorpay', externalRef), payment.id);
    }
    if (idemKey && input.channel === 'cash') {
      await kv.put(P.cashIdem(dueId, idemKey), payment.id);
    }

    due.amount_paid_paise += payment.amount_paise;
    due.status = deriveStatus(due);
    if (due.status === 'paid' && !due.late_fee_applied_on && due.due_date && day <= due.due_date) {
      due.settled_on_time = true;
    }
    due.last_channel = payment.channel;
    due.updated_at = payment.recorded_at;
    await saveDue(kv, due);
    await addToBook(kv, payment.id, {
      kind: 'payment',
      day,
      at: payment.recorded_at,
      payment_id: payment.id,
      receipt_no: payment.receipt_no!,
      student_name: input.student?.name ?? '',
      admission_no: input.student?.admission_no ?? '',
      title: due.title,
      method: methodOf(payment),
      amount_paise: payment.amount_paise,
      note: externalRef ?? '',
    });
    return { ok: true, due, payment, replayed: false };
  });
}

/**
 * F56 — the office enters a payment after the due date that came in on or before it. When the fee was
 * paid in full by then, the late fee that was added in the meantime goes away. Changes `due` in memory.
 */
async function dropLateFeeIfPaidOnTime(kv: KVNamespace, due: FeeDueRecord, amount: number, day: string): Promise<void> {
  if (!due.late_fee_applied_on || !due.late_fee_paise || !due.due_date || day > due.due_date) return;
  const owed = totalOwedPaise(due) - due.late_fee_paise;
  if (due.amount_paid_paise + amount > owed) return;
  const lastDay = due.due_date;
  const onTime = (await listDuePayments(kv, due.id))
    .filter((p) => !isCorrected(p) && receivedOn(p) <= lastDay)
    .reduce((sum, p) => sum + p.amount_paise, amount);
  if (onTime < owed) return;
  due.fine_paise -= due.late_fee_paise;
  due.late_fee_applied_on = null;
}

/** F56 — the number of a payment, given now when it was recorded before there were receipts. */
export async function withReceiptNo(kv: KVNamespace, payment: FeePaymentRecord): Promise<FeePaymentRecord> {
  if (payment.receipt_no) return payment;
  return withDueLock(payment.fee_due_id, async () => {
    const row = (await getPayment(kv, payment.id)) ?? payment;
    if (!row.receipt_no) {
      row.receipt_no = await takeReceiptNo(kv, todayIst(), row.id);
      await savePayment(kv, row);
    }
    return row;
  });
}

// --- F13 linkage (AC 10–12) ---

/** AC 10 — one due per (student, paid service). Safe to call on every enrolment path. */
export async function ensureServiceDue(
  kv: KVNamespace,
  input: { student_id: string; service_id: string; title: string; fee_amount_paise: number; created_by_user_id: string },
): Promise<FeeDueRecord | null> {
  if (!validAmount(input.fee_amount_paise)) return null;
  const existingId = await freshGet(kv, P.serviceDue(input.student_id, input.service_id));
  if (existingId) {
    const existing = await getDue(kv, existingId);
    if (existing && existing.status !== 'cancelled') return existing;
  }
  const created = await createDue(kv, {
    student_id: input.student_id,
    title: input.title,
    amount_paise: input.fee_amount_paise,
    source_type: 'service',
    source_id: input.service_id,
    created_by_user_id: input.created_by_user_id,
  });
  if (!created.ok) return null;
  await kv.put(P.serviceDue(input.student_id, input.service_id), created.due.id);
  return created.due;
}

/** AC 11 — payment state for an enrolment comes from its linked due. */
export async function serviceDueFor(
  kv: KVNamespace,
  studentId: string,
  serviceId: string,
): Promise<FeeDueRecord | null> {
  const id = await freshGet(kv, P.serviceDue(studentId, serviceId));
  return id ? getDue(kv, id) : null;
}
