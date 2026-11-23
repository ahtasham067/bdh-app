// Vendored from bdh lib/payments.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Online payments (docs/PAYMENTS.md), shared by the browser and the server: the ways to pay, their
// labels, and an order's payment statuses. Nothing here is secret: the keys live in server-only
// environment variables (lib/server/payments/).

/** Cash on delivery: the default, and the only way for staff's phone orders. */
export const COD = 'cod';

/** The online ways to pay, through PayFast's hosted page (no card or wallet detail ever reaches BDH). */
export const ONLINE_METHODS = [
  {
    value: 'payfast_card',
    method: 'card',
    label: 'Bank card or bank account',
    hint: 'Visa, Mastercard, UnionPay or your bank account, on PayFast’s secure page.',
  },
  { value: 'payfast_easypaisa', method: 'easypaisa', label: 'Easypaisa', hint: 'Pay from your Easypaisa wallet, on PayFast’s secure page.' },
  { value: 'payfast_jazzcash', method: 'jazzcash', label: 'JazzCash', hint: 'Pay from your JazzCash wallet, on PayFast’s secure page.' },
] as const;

export type OnlineMethodValue = (typeof ONLINE_METHODS)[number]['value'];
/** The attempt's method as payments.method stores it. */
export type OnlineMethod = (typeof ONLINE_METHODS)[number]['method'];

export function isOnlineMethod(value: unknown): value is OnlineMethodValue {
  return ONLINE_METHODS.some((entry) => entry.value === value);
}

/** The payments.method of an order's payment_method ("payfast_card" → "card"); null for cash. */
export function onlineMethodOf(value: unknown): OnlineMethod | null {
  return ONLINE_METHODS.find((entry) => entry.value === value)?.method ?? null;
}

/** An order's payment status (orders.payment_status); null for cash on delivery and phone orders. */
export type PaymentStatus = 'pending_payment' | 'paid' | 'failed' | 'cancelled' | 'expired';

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending_payment: 'Awaiting payment',
  paid: 'Paid',
  failed: 'Payment failed',
  cancelled: 'Payment cancelled',
  expired: 'Payment expired',
};

/** The statuses whose order was released: its stock given back, nothing to deliver. */
export const RELEASED_PAYMENT_STATUSES: readonly PaymentStatus[] = ['failed', 'cancelled', 'expired'];

export function paymentStatusLabel(status: string | null | undefined): string | null {
  return status && Object.hasOwn(PAYMENT_STATUS_LABELS, status) ? PAYMENT_STATUS_LABELS[status as PaymentStatus] : null;
}

/** How long an online order waits for its payment before its stock goes back (minutes). */
export const DEFAULT_PAYMENT_TIMEOUT_MINUTES = 30;

/** The most payment attempts one order may start (each a new PayFast basket). */
export const MAX_PAYMENT_ATTEMPTS = 5;

/** The result pages PayFast sends the customer back to: /payment/success, /payment/failed, /payment/cancelled. */
export const PAYMENT_RESULT_PATH = '/payment';
