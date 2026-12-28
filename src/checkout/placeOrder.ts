// One "Place order" tap (NON_FUNCTIONAL "Ordering needs the internet"; API_CONTRACT §1 "Idempotent order
// placement"): the tap makes one Idempotency-Key (a UUID v4) and one body, and every retry of that tap
// sends both unchanged, so the server answers a retry with the first order (same orderId, the guest's
// token again) and never places a second one. A time-out or no connection is retried 3 times (after
// 1 s, 3 s and 9 s); still unknown, or the server still working on the key (409), the customer is told
// to check before trying again, and Try again sends the same attempt. A 201 or a refusal ends the
// attempt; a server error keeps it for Try again. The attempt lives in memory only (it holds the
// customer's address), never on the phone's storage.
import { uuid } from 'expo';

import { postOrder, type OrderBody, type PlacedOrder } from '@/api/checkout';
import { ApiError, NetworkError } from '@/api/errors';

export const RETRY_DELAYS_MS = [1_000, 3_000, 9_000] as const;

export const UNCONFIRMED_MESSAGE = 'We couldn’t confirm your order. Check My orders before trying again.';

export interface OrderAttempt {
  /** The Idempotency-Key of this tap. */
  key: string;
  body: OrderBody;
  /** A customer's order (sent with the token); a guest's otherwise. */
  customer: boolean;
}

export type AttemptResult =
  | ({ kind: 'placed' } & PlacedOrder)
  /** No answer after the retries, or the server still working on the key: the order may exist. */
  | { kind: 'unknown' }
  /** A final refusal (4xx): the attempt is over; a new tap makes a new key. */
  | { kind: 'refused'; error: ApiError }
  /** A server error: kept, Try again sends the same attempt. */
  | { kind: 'failed'; error: ApiError };

/** A random UUID v4 from the platform (expo-modules-core), for one tap. */
export const newKey = (): string => uuid.v4();

export function newAttempt(body: OrderBody, customer: boolean): OrderAttempt {
  return { key: newKey(), body, customer };
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Sends the attempt, retrying only what never got an answer, always with the same key and body. */
export async function sendAttempt(attempt: OrderAttempt, sleep: (ms: number) => Promise<void> = wait): Promise<AttemptResult> {
  for (let tries = 0; ; tries += 1) {
    try {
      const placed = await postOrder(attempt.body, attempt.key, { customer: attempt.customer });
      return { kind: 'placed', ...placed };
    } catch (error) {
      if (error instanceof NetworkError) {
        if (tries >= RETRY_DELAYS_MS.length) return { kind: 'unknown' };
        await sleep(RETRY_DELAYS_MS[tries]);
        continue;
      }
      if (error instanceof ApiError) {
        if (error.status === 409 && error.code === 'idempotency_in_progress') return { kind: 'unknown' };
        if (error.status >= 500) return { kind: 'failed', error };
        return { kind: 'refused', error };
      }
      return { kind: 'unknown' };
    }
  }
}
