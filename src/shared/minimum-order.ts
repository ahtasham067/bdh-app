// Vendored from bdh lib/minimum-order.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { formatCurrency } from '@/lib/currency';

// The minimum order amount the admin sets (store_settings.minimum_order_amount, 0 = none). It is
// measured on the items' subtotal as the server prices it (lib/server/backend/pricing.ts): discounted
// prices of pieces and packs, before delivery, so a delivery charge never helps an order reach it.
// Online orders (a customer's or a guest's) need it; staff's phone orders don't. The cart and checkout
// show it, and the backend refuses an order below it.

/** How much more the items must come to; 0 when there is no minimum or it is met. */
export function minimumOrderShortfall(subtotal: number, minimum: number | null | undefined): number {
  if (!minimum || !Number.isFinite(minimum) || minimum <= 0) return 0;
  const missing = Math.round((minimum - subtotal) * 100) / 100;
  return missing > 0 ? missing : 0;
}

/** The shortfall as people read it: whole rupees, rounded up, so adding it is always enough. */
const rupeesUp = (amount: number) => formatCurrency(Math.ceil(amount));

/** "The minimum order is ₨1,000 (items, before delivery). Add ₨200 more to place your order." */
export function minimumOrderMessage(minimum: number, subtotal: number): string {
  return `The minimum order is ${formatCurrency(minimum)} (items, before delivery). Add ${rupeesUp(
    minimumOrderShortfall(subtotal, minimum),
  )} more to place your order.`;
}

/** "Add ₨200 more to reach the minimum order of ₨1,000.": for the cart and checkout summaries. */
export function minimumOrderHint(minimum: number, subtotal: number): string {
  return `Add ${rupeesUp(minimumOrderShortfall(subtotal, minimum))} more to reach the minimum order of ${formatCurrency(minimum)}.`;
}
