// The customer's data on the phone follows the session: when it ends (logout, a closed account, a
// refresh the server refused) the profile, saved addresses and orders are forgotten, in memory and in
// the saved cache; the cart, the wishlist and the catalog stay (DATA_AND_SECURITY "Logout"). When a
// session is there (at launch, or after logging in), GET /api/me checks it: a closed account's 401 ends it.
import type { QueryClient } from '@tanstack/react-query';

import { fetchMe } from '@/api/checkout';
import { sessionStatus, subscribeSession } from '@/auth/session';
import { forgetCustomerPayments } from '@/payments/pending';

/** The query families that hold the customer's own data. */
export const ACCOUNT_FAMILIES = ['me', 'addresses', 'orders', 'my-order', 'order', 'payment'] as const;

export function forgetAccountData(client: QueryClient): void {
  forgetCustomerPayments();
  for (const family of ACCOUNT_FAMILIES) client.removeQueries({ queryKey: [family] });
}

/** Watches the session for the app's life; returns the unsubscribe. */
export function watchSession(client: QueryClient): () => void {
  let last = sessionStatus();
  return subscribeSession(() => {
    const now = sessionStatus();
    if (now === last) return;
    if (now === 'signedOut') forgetAccountData(client);
    if (now === 'signedIn') void client.prefetchQuery({ queryKey: ['me'], queryFn: ({ signal }) => fetchMe({ signal }) });
    last = now;
  });
}
