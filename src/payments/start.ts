// Starting a payment (docs/plans/payfast.md): one tap is one attempt at PayFast, however often its
// request is sent. The tap's Idempotency-Key goes with every retry (no answer, or the server still
// working on the key: again after 1, 3 and 9 s, as placing an order does), and with the next tap too
// when no answer ever came, for as long as the first link would still open: an order has 5 attempts, and
// a poor connection shouldn't use them up.
// "Place order and pay" and "Pay ₨X now" only ask for a payment (requestStart); the Payment screen starts
// it, once the server has said that none is under way.
import { ApiError, NetworkError } from '@/api/errors';
import { postPaymentStart, type Payer } from '@/api/payments';
import { newKey, RETRY_DELAYS_MS } from '@/checkout/placeOrder';

/** The website's link opens for 10 minutes: a kept key is sent again only well within that. */
export const KEEP_KEY_MS = 5 * 60 * 1000;

let unanswered: { orderId: string; key: string; at: number } | null = null;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const noAnswerYet = (error: unknown) =>
  error instanceof NetworkError || (error instanceof ApiError && error.status === 409 && error.code === 'idempotency_in_progress');

/** The link to PayFast's page for a new attempt; throws the server's refusal, or the last failure to reach it. */
export async function startPayment(payer: Payer, sleep: (ms: number) => Promise<void> = wait): Promise<string> {
  const kept = unanswered?.orderId === payer.orderId && Date.now() - unanswered.at < KEEP_KEY_MS ? unanswered : null;
  const tap = kept ?? { orderId: payer.orderId, key: newKey(), at: Date.now() };
  unanswered = tap;
  for (let tries = 0; ; tries += 1) {
    try {
      const { redirectUrl } = await postPaymentStart(payer, tap.key);
      unanswered = null;
      return redirectUrl;
    } catch (error) {
      if (!noAnswerYet(error)) {
        unanswered = null;
        throw error;
      }
      if (tries >= RETRY_DELAYS_MS.length) throw error;
      await sleep(RETRY_DELAYS_MS[tries]);
    }
  }
}

// --- "Pay" pressed on another screen -------------------------------------------------------------
// In memory only, and never from a link: opening bdh://payment/<id> shows the payment, it starts none.

const requested = new Set<string>();

/** Checkout or an order's page: the Payment screen it opens next should start the payment. */
export function requestStart(orderId: string): void {
  requested.add(orderId);
}

export const startRequested = (orderId: string): boolean => requested.has(orderId);

/** The Payment screen takes the request, once. */
export const takeStartRequest = (orderId: string): boolean => requested.delete(orderId);

/** Tests only. */
export function __resetStartsForTests(): void {
  unanswered = null;
  requested.clear();
}
