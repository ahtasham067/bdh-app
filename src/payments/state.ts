// What the Payment screen shows for the server's answer (docs/plans/payfast.md "What the screen shows").
// Only the answer counts: never how the browser closed, nor anything kept on the phone.
import type { PaymentState } from '@/api/payments';

export type PaymentView =
  /** PayFast confirmed it: the order is approved. */
  | 'paid'
  /** The bank hasn't finished: no second payment is offered. */
  | 'processing'
  /** PayFast couldn't be asked: the payment may or may not have gone through, so none is offered either. */
  | 'unconfirmed'
  /** Held, nothing tried yet. */
  | 'toPay'
  /** Held, and the last attempt didn't go through. */
  | 'notCompleted'
  /** Released: nothing is owed. */
  | 'cancelled'
  | 'failed'
  | 'expired';

export function paymentView(state: PaymentState): PaymentView {
  if (state.paymentStatus !== 'pending_payment') return state.paymentStatus;
  if (state.processing) return 'processing';
  if (!state.lastAttempt) return 'toPay';
  // An attempt nothing final was heard of: only PayFast's own "no such payment" lets another one start.
  if (state.lastAttempt.status === 'initiated' && state.outcome !== 'unpaid') return 'unconfirmed';
  return 'notCompleted';
}

/** Settled: nothing will change any more, so the phone may forget it. */
export const isSettled = (state: PaymentState): boolean => state.paymentStatus !== 'pending_payment';

/** The order was given up or its time ran out: cancelled, nothing charged, its stock given back. */
export const isReleased = (state: PaymentState): boolean => isSettled(state) && state.paymentStatus !== 'paid';

/** Whether a payment may be started now: the order waits for one, and none is under way. */
export const mayStart = (state: PaymentState): boolean => state.canRetry && ['toPay', 'notCompleted'].includes(paymentView(state));

/** A payment that may have gone through: the screen asks again by itself, and offers no second one. */
export const isUnderWay = (state: PaymentState): boolean => ['processing', 'unconfirmed'].includes(paymentView(state));

export const RECHECK_DELAYS_MS = [5_000, 10_000, 20_000, 40_000] as const;
export const RECHECK_LAST_MS = 120_000;

/**
 * When the screen asks again by itself, in ms (false: not at all): while a payment is under way after 5,
 * 10, 20 and 40 s, then every 2 minutes (`answers`: how many in a row have said so); and once an unpaid
 * order's time is up, when the server releases it. Past that time and still not released (a phone's
 * clock that is ahead), every 2 minutes.
 */
export function nextCheck(state: PaymentState, answers: number, now = Date.now()): number | false {
  if (isSettled(state)) return false;
  const left = Date.parse(state.expiresAt ?? '') - now;
  const deadline = Number.isNaN(left) ? Infinity : left > 0 ? left + 1_000 : RECHECK_LAST_MS;
  const underWay = isUnderWay(state) ? (RECHECK_DELAYS_MS[Math.max(0, answers - 1)] ?? RECHECK_LAST_MS) : Infinity;
  const next = Math.min(deadline, underWay);
  return Number.isFinite(next) ? next : false;
}

const HELD_UNTIL = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' });

/** "3:05 pm", in the shop's time zone; null without a readable time. */
export function heldUntil(expiresAt: string | null): string | null {
  const date = new Date(expiresAt ?? '');
  return Number.isNaN(date.getTime()) ? null : HELD_UNTIL.format(date);
}
