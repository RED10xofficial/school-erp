import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const text = res.status === 204 ? '' : await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {};
    }
  }
  const body = parsed as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function post<T>(path: string, body: unknown, headers: Record<string, string> = {}) {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

export type FeeDueStatus = 'open' | 'partial' | 'paid' | 'cancelled';
export type FeeChannel = 'razorpay' | 'cash';

export type FeeDue = {
  id: string;
  student_id: string;
  title: string;
  amount_paise: number;
  fine_paise: number;
  total_paise: number;
  amount_paid_paise: number;
  remaining_paise: number;
  status: FeeDueStatus;
  due_date: string | null;
  /** Added on its own once due_date passes with money still owed. */
  late_fee_paise: number | null;
  late_fee_applied: boolean;
  source_type: 'manual' | 'service';
  source_id: string | null;
  last_channel: FeeChannel | null;
  created_at: string;
  updated_at: string | null;
};

export type AdminFeeDue = FeeDue & {
  student_name: string;
  admission_no: string;
  class_label: string;
  /** Days past the due date with money still owed; 0 when not overdue. */
  days_overdue: number;
};

export type FeePayment = {
  id: string;
  amount_paise: number;
  channel: FeeChannel;
  payer_linked_contact_id: string | null;
  external_ref: string | null;
  note: string | null;
  recorded_at: string;
};

export type AdminFeesPage = {
  data: AdminFeeDue[];
  totals: { outstanding_paise: number; paid_paise: number; open_count: number };
  refunds_pending: Array<{
    order_id: string;
    due_id: string;
    student_id: string;
    refund_paise: number;
    payment_ref: string | null;
    created_at: string;
  }>;
  online_payment: { available: boolean; provider: string | null };
};

export type AdminFeeDueDetail = {
  due: FeeDue & { student_name: string };
  payments: FeePayment[];
  fines: Array<{ id: string; amount_paise: number; reason: string | null; added_at: string; late_fee?: boolean }>;
};

export const feesApi = {
  list() {
    return request<AdminFeesPage>('/v1/admin/fees/dues');
  },
  get(dueId: string) {
    return request<AdminFeeDueDetail>(`/v1/admin/fees/dues/${dueId}`);
  },
  create(input: {
    student_id: string;
    title: string;
    amount_paise: number;
    due_date?: string | null;
    late_fee_paise?: number | null;
  }) {
    return post<FeeDue>('/v1/admin/fees/dues', input);
  },
  addFine(dueId: string, input: { amount_paise: number; reason?: string }) {
    return post<FeeDue>(`/v1/admin/fees/dues/${dueId}/fines`, input);
  },
  recordCash(dueId: string, input: { amount_paise: number; note?: string }, idempotencyKey: string) {
    return post<{ due: FeeDue; payment: FeePayment; replayed: boolean }>(
      `/v1/admin/fees/dues/${dueId}/payments`,
      input,
      { 'Idempotency-Key': idempotencyKey },
    );
  },
  cancel(dueId: string) {
    return post<FeeDue>(`/v1/admin/fees/dues/${dueId}/cancel`, {});
  },
};

/** ₹1,234.50 — Indian digit grouping; whole rupees drop the paise. */
export function formatInr(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/** "1,250.50" / "1250" → paise, or null when it is not a positive amount with at most 2 decimals. */
export function parseRupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

export function statusTone(status: FeeDueStatus): 'success' | 'warning' | 'error' | 'muted' {
  if (status === 'paid') return 'success';
  if (status === 'partial') return 'warning';
  if (status === 'cancelled') return 'muted';
  return 'error';
}
