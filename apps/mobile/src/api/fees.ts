import { apiFetch } from './http';

export type FeeDueStatus = 'open' | 'partial' | 'paid' | 'cancelled';
export type FeeChannel = 'razorpay' | 'cash';
export type ConcessionKind = 'sibling' | 'scholarship' | 'staff_child' | 'financial_help' | 'waiver' | 'other';

export type ParentFeePayment = {
  id: string;
  amount_paise: number;
  channel: FeeChannel;
  method: 'cash' | 'upi' | 'cheque' | 'bank' | 'online';
  recorded_at: string;
  /** The day in India the money came in. */
  received_on: string;
  receipt_no: string | null;
  returns: { id: string; kind: 'refund' | 'correction'; amount_paise: number; reason: string; on: string }[];
  paid_by_me: boolean;
};

export type ParentFeeDue = {
  id: string;
  title: string;
  amount_paise: number;
  fine_paise: number;
  /** Taken off what is owed. */
  concession_paise: number;
  /** Given back out of what was paid. */
  refunded_paise: number;
  total_paise: number;
  amount_paid_paise: number;
  remaining_paise: number;
  status: FeeDueStatus;
  due_date: string | null;
  late_fee_paise: number | null;
  late_fee_applied: boolean;
  source_type: 'manual' | 'service';
  last_channel: FeeChannel | null;
  concessions: { id: string; kind: ConcessionKind; amount_paise: number }[];
  payments: ParentFeePayment[];
};

export type ParentFeesPage = {
  data: ParentFeeDue[];
  totals: { outstanding_paise: number; paid_paise: number; open_count: number };
  /** `provider: 'dummy'` until Razorpay is connected (F14 on hold). */
  online_payment: { available: boolean; provider: 'dummy' | null };
};

export type CheckoutOrder = { order_id: string; amount_paise: number; currency: 'INR'; provider: 'dummy' };

export type CheckoutResult = {
  status: 'paid' | 'refund_required';
  refund_paise: number;
};

export function listParentFeesMobile(token: string) {
  return apiFetch('/v1/linked-contact/fees', { method: 'GET' }, token);
}

export function startFeeCheckoutMobile(token: string, dueId: string) {
  return apiFetch(`/v1/linked-contact/fees/dues/${dueId}/checkout`, { method: 'POST' }, token);
}

/** Dummy gateway: the test popup reports `success` or `failure`. */
export function confirmFeeCheckoutMobile(token: string, orderId: string, outcome: 'success' | 'failure') {
  return apiFetch(
    `/v1/linked-contact/fees/orders/${orderId}/confirm`,
    { method: 'POST', body: JSON.stringify({ outcome }) },
    token,
  );
}

/** The receipt as a page, to turn into a PDF. */
export function getFeeReceiptMobile(token: string, paymentId: string, language: string) {
  const lang = language === 'ml' ? 'ml' : 'en';
  return apiFetch(`/v1/linked-contact/fees/payments/${encodeURIComponent(paymentId)}/receipt?lang=${lang}`, { method: 'GET' }, token);
}

export { formatInr } from '../lib/money';
