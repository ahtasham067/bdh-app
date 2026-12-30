// The online orders placed on this phone whose payment isn't settled yet (docs/plans/payfast.md "Kept on
// the phone"): the order's number, whether a guest placed it, and the cart as it was, to give it back
// when the order is released. An app that was killed while the customer paid finds its order here.
// Never the payment's state (the server is always asked), a link or a token: a guest order's token is in
// the secure store. A customer's entries go at logout (src/auth/accountData.ts).
import { restoreCart, type CartLine } from '@/cart/cart';
import { appStore } from '@/storage/kv';

export const PENDING_KEY = 'payments.pending';
/** More unsettled orders than this on one phone: the oldest is forgotten (it stays in My orders). */
export const MAX_PENDING = 5;

export interface PendingPayment {
  orderId: string;
  guest: boolean;
  lines: CartLine[];
}

const ORDER_ID = /^[1-9]\d{0,17}$/;

function parse(text: string | undefined): PendingPayment[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry: Partial<PendingPayment> | null) =>
      entry && typeof entry.orderId === 'string' && ORDER_ID.test(entry.orderId)
        ? [{ orderId: entry.orderId, guest: entry.guest === true, lines: Array.isArray(entry.lines) ? entry.lines : [] }]
        : [],
    );
  } catch {
    return [];
  }
}

const newestFirst = (entries: PendingPayment[]) =>
  entries.filter((entry, at) => entries.findIndex((other) => other.orderId === entry.orderId) === at).slice(0, MAX_PENDING);

// A store that opened late: what was remembered meanwhile is newer than what it held.
appStore.setMerge(PENDING_KEY, (stored, memory) => JSON.stringify(newestFirst([...parse(memory), ...parse(stored)])));

const write = (entries: PendingPayment[]) =>
  entries.length > 0 ? appStore.set(PENDING_KEY, JSON.stringify(newestFirst(entries))) : appStore.remove(PENDING_KEY);

/** The orders still to be settled, newest first. */
export const pendingPayments = (): PendingPayment[] => parse(appStore.getString(PENDING_KEY));

/** Called when an online order is placed (with its cart), and when a payment is started for any order. */
export function rememberPayment({ orderId, guest, lines }: Omit<PendingPayment, 'lines'> & { lines?: CartLine[] }): void {
  const known = pendingPayments().find((entry) => entry.orderId === orderId);
  write([{ orderId, guest, lines: lines ?? known?.lines ?? [] }, ...pendingPayments()]);
}

/** The order's payment is settled (or the customer logged out of it). */
export function forgetPayment(orderId: string): void {
  write(pendingPayments().filter((entry) => entry.orderId !== orderId));
}

/** Logging out: a customer's orders are theirs, a guest's stay with the phone. */
export function forgetCustomerPayments(): void {
  write(pendingPayments().filter((entry) => entry.guest));
}

// --- The Payment screen in view -------------------------------------------------------------------

let shown: string | null = null;

/** The order whose Payment screen is open (an effect: the result closes it). */
export function showPayment(orderId: string): () => void {
  shown = orderId;
  return () => {
    if (shown === orderId) shown = null;
  };
}

export const paymentShown = (): string | null => shown;

// --- The cart, given back ------------------------------------------------------------------------

const givenBack = new Set<string>();

/**
 * The order was released (given up, or its time ran out): the items it was placed with go back into the
 * cart, once, except those the customer has put there again meanwhile.
 */
export function giveCartBack(orderId: string): void {
  const entry = pendingPayments().find((payment) => payment.orderId === orderId);
  if (!entry) return;
  forgetPayment(orderId);
  if (entry.lines.length === 0) return;
  restoreCart(entry.lines);
  givenBack.add(orderId);
}

/** Whether this order's items went back into the cart since the app was opened (what the screen says). */
export const cartGivenBack = (orderId: string): boolean => givenBack.has(orderId);
