import { apiFetch } from './http';

export type FeeDueStatus = 'open' | 'partial' | 'paid' | 'cancelled';
export type FeeChannel = 'razorpay' | 'cash';

export type ParentFeeDue = {
  id: string;
  title: string;
  amount_paise: number;
  fine_paise: number;
  total_paise: number;
  amount_paid_paise: number;
  remaining_paise: number;
  status: FeeDueStatus;
  due_date: string | null;
  late_fee_paise: number | null;
  late_fee_applied: boolean;
  source_type: 'manual' | 'service';
  last_channel: FeeChannel | null;
  payments: Array<{ id: string; amount_paise: number; channel: FeeChannel; recorded_at: string; paid_by_me: boolean }>;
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

export { formatInr } from '../lib/money';
