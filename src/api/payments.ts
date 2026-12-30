// An online order's payment (PayFast), through the website's API only (openapi "Payments";
// docs/plans/payfast.md): start an attempt (the answer is a link to a page of the website that opens
// PayFast's), ask where the payment stands, give the order up. The payer proves the order is theirs: a
// customer with their session, a guest with the order's token in the body (never in a URL).
import { api, authApi, call } from '@/api/client';
import { UnexpectedResponseError } from '@/api/errors';
import { paymentStatusLabel, type PaymentStatus } from '@/lib/payments';

type Options = { signal?: AbortSignal };

export interface Payer {
  orderId: string;
  /** A guest's order: its token, from the secure store. Null: the logged-in customer's order. */
  guestToken: string | null;
}

/** Where an order's payment stands: the only answer the app believes about a payment. */
export interface PaymentState {
  orderId: string;
  paymentStatus: PaymentStatus;
  total: number;
  /** Until when an unpaid order is held. */
  expiresAt: string | null;
  /** Another attempt may be started (awaiting payment, and fewer than 5 attempts). */
  canRetry: boolean;
  lastAttempt: { status: string } | null;
  /** The bank hasn't finished the last attempt: no second payment is offered. */
  processing: boolean;
  /** What PayFast said, when it was asked: paid, open, unpaid, or error (it couldn't be asked). */
  outcome?: string;
}

const bodyOf = ({ orderId, guestToken }: Payer) => ({ orderId, ...(guestToken && { guestToken }) });
const clientFor = (payer: Payer) => (payer.guestToken ? api : authApi);

/** The answer, when it says a payment status the app knows; anything else is never shown as paid or unpaid. */
function stateOf(data: unknown, path: string): PaymentState {
  const answer = (data ?? {}) as Partial<PaymentState>;
  if (!paymentStatusLabel(answer.paymentStatus)) throw new UnexpectedResponseError(path, 'no payment status');
  return {
    orderId: String(answer.orderId ?? ''),
    paymentStatus: answer.paymentStatus as PaymentStatus,
    total: Number(answer.total ?? 0),
    expiresAt: answer.expiresAt ?? null,
    canRetry: answer.canRetry === true,
    lastAttempt: answer.lastAttempt ? { status: String(answer.lastAttempt.status) } : null,
    processing: answer.processing === true,
    ...(typeof answer.outcome === 'string' && { outcome: answer.outcome }),
  };
}

/**
 * Where the payment stands. The server first asks PayFast about an attempt that is still open, so a
 * payment made just before the browser (or the app) was closed is found.
 */
export async function fetchPayment(payer: Payer, { signal }: Options = {}): Promise<PaymentState> {
  return stateOf(await call(clientFor(payer).POST('/api/payments/status', { body: { ...bodyOf(payer), check: true }, signal })), '/api/payments/status');
}

/**
 * Starts an attempt: the link that opens PayFast's page. The same key sent again (a retry of the same
 * tap) gets the first link back, never a second attempt.
 */
export async function postPaymentStart(payer: Payer, key: string): Promise<{ redirectUrl: string }> {
  const data = (await call(clientFor(payer).POST('/api/payments/start', { params: { header: { 'Idempotency-Key': key } }, body: bodyOf(payer) }))) as {
    redirectUrl?: unknown;
  };
  if (typeof data?.redirectUrl !== 'string') throw new UnexpectedResponseError('/api/payments/start', 'no link');
  return { redirectUrl: data.redirectUrl };
}

/** Gives up an order that isn't paid. The answer says how it ended: one paid meanwhile stays paid. */
export async function cancelPayment(payer: Payer): Promise<PaymentState> {
  return stateOf(await call(clientFor(payer).POST('/api/payments/cancel', { body: bodyOf(payer) })), '/api/payments/cancel');
}
