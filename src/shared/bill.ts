// Vendored from bdh lib/bill.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { formatCurrency } from './currency';
import { priceAfterExtraDiscount, type ExtraDiscount } from './extra-discount';
import { fromPaisa, roundToRupee, toPaisa } from './money';

// The bill rule, the one place a cart, a checkout, an order and a manual (phone) order are totalled,
// in the browser and on the server alike. Everything is worked out exactly, to the paisa (lib/money.ts):
// each unit price after its discounts (a % off may leave paisa, ₨7.60), each line, the items and the
// delivery charge. Only the final total is rounded, to the nearest whole rupee with .50 going up, and
// the difference is its own line on the bill, the rounding adjustment, so the bill always adds up:
// subtotal + delivery + rounding adjustment = total. Orders store it (orders.rounding_adjustment).

export const ROUNDING_LABEL = 'Rounding adjustment';

export interface BillLine {
  /** Per unit (a piece or a whole pack), after the product's own discount. */
  unitPrice: number | string;
  quantity: number;
  /** Staff's extra discount on a manual order's line, if any. */
  extraDiscount?: ExtraDiscount | null;
}

export interface Bill {
  /** The items, exactly (to the paisa), after every discount and before delivery. */
  subtotal: number;
  /** null while it isn't known yet (a pin still to drop): then there is no total either. */
  deliveryCharges: number | null;
  /** subtotal + delivery, exactly. */
  exactTotal: number | null;
  /** total − exactTotal: between −₨0.49 and +₨0.50. */
  roundingAdjustment: number | null;
  /** What the customer pays, in whole rupees. */
  total: number | null;
}

/** One unit's price once a line's extra discount is off, to the paisa. */
export function unitPriceAfterDiscounts(line: BillLine): number {
  const unit = fromPaisa(toPaisa(line.unitPrice));
  return line.extraDiscount ? priceAfterExtraDiscount(unit, line.extraDiscount) : unit;
}

/** What the lines come to, to the paisa: each unit after its discounts, times its quantity. No rounding. */
export function itemsSubtotal(lines: readonly BillLine[]): number {
  return fromPaisa(lines.reduce((sum, line) => sum + toPaisa(unitPriceAfterDiscounts(line)) * line.quantity, 0));
}

/**
 * The bill for items worth `subtotal` and a delivery charge: added exactly, then only the total is
 * rounded to a whole rupee (nearest, .50 up). Without a delivery charge yet there is no total.
 */
export function bill(subtotal: number | string, deliveryCharges: number | string | null): Bill {
  const items = toPaisa(subtotal);
  if (deliveryCharges === null) {
    return { subtotal: fromPaisa(items), deliveryCharges: null, exactTotal: null, roundingAdjustment: null, total: null };
  }
  const delivery = toPaisa(deliveryCharges);
  const exact = items + delivery;
  const total = roundToRupee(exact);
  return {
    subtotal: fromPaisa(items),
    deliveryCharges: fromPaisa(delivery),
    exactTotal: fromPaisa(exact),
    roundingAdjustment: fromPaisa(total - exact),
    total: fromPaisa(total),
  };
}

/** The bill for some lines and a delivery charge (itemsSubtotal, then bill). */
export function billFor(lines: readonly BillLine[], deliveryCharges: number | string | null): Bill {
  return bill(itemsSubtotal(lines), deliveryCharges);
}

/** A rounding adjustment as the bill shows it: "+₨0.30", "−₨0.40". */
export function formatAdjustment(amount: number): string {
  const paisa = toPaisa(amount);
  const sign = paisa < 0 ? '−' : '+';
  return `${sign}${formatCurrency(fromPaisa(Math.abs(paisa)), { decimals: 2 })}`;
}
