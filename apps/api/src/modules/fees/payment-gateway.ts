import type { Env } from '../../env';

/**
 * F14 — online payment gateway seam.
 *
 * Razorpay is NOT connected yet (no account / keys). Until it is, a dummy gateway stands in:
 * it creates a fake order and the parent app shows a dummy checkout popup that reports
 * success or failure. The dummy is refused in production, so no fake payment can ever be
 * recorded there; admin cash payments work everywhere.
 *
 * To connect Razorpay: add a `razorpay` gateway here that calls the Orders API in
 * `createOrder`, verifies `razorpay_signature` (HMAC-SHA256 of `order_id|payment_id` with the
 * key secret) in `verifyPayment`, add a webhook route for `payment.captured`, and return it
 * from `paymentGateway()` when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are set.
 */

export type GatewayName = 'dummy';

export type GatewayOrder = { order_id: string; amount_paise: number; currency: 'INR' };

export type VerifyInput = { order_id: string; outcome?: unknown };

export type VerifyResult =
  | { ok: true; payment_ref: string }
  | { ok: false; reason: 'DECLINED' | 'INVALID' };

export type PaymentGateway = {
  name: GatewayName;
  createOrder(input: { amount_paise: number; receipt: string }): Promise<GatewayOrder>;
  verifyPayment(input: VerifyInput): Promise<VerifyResult>;
};

const dummyGateway: PaymentGateway = {
  name: 'dummy',
  async createOrder({ amount_paise }) {
    return {
      order_id: `order_dummy_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      amount_paise,
      currency: 'INR',
    };
  },
  async verifyPayment({ outcome }) {
    if (outcome === 'success') {
      return { ok: true, payment_ref: `pay_dummy_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}` };
    }
    if (outcome === 'failure') return { ok: false, reason: 'DECLINED' };
    return { ok: false, reason: 'INVALID' };
  },
};

/** The gateway for this environment, or null when online payment is unavailable. */
export function paymentGateway(env: Pick<Env, 'ENVIRONMENT'>): PaymentGateway | null {
  if ((env.ENVIRONMENT ?? 'dev') === 'production') return null;
  return dummyGateway;
}
