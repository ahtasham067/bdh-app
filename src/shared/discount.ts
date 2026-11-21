// Vendored from bdh lib/discount.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { fromPaisa, percentOf, toPaisa } from './money';

// Discounts given as a percentage (added after the port): the admin may set a product's (or size's)
// single piece or pack discount as "% off" instead of a discounted price. The discounted price then
// follows the percentage exactly, to the paisa (8 at 5% off is 7.60): worked out by the backend on
// every save, and again by the database (trigger apply_discount_percent, 20261115000007) when only the
// price changes. Only a bill's final total is rounded to whole rupees (lib/bill.ts).

export const PERCENT_DECIMALS = 2;

/** The price after `percent` off, to the paisa (half up), as the database rounds it. */
export function percentOffPrice(price: number, percent: number): number {
  return fromPaisa(percentOf(toPaisa(price), 100 - percent));
}

/** A percentage as typed; null for an empty one. */
export function parsePercent(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().replace(/%$/, '').trim();
  if (text === '') return null;
  return Number(text);
}

/**
 * The problem with a percentage off (lower case, without the field's name), or null: more than 0, less
 * than 100, at most 2 decimal places, and enough to lower `price` by a paisa at least (only a
 * percentage of a few paisa, such as 0.5% of ₨0.50, is too small).
 */
export function percentProblem(percent: number | null, price?: number | null): string | null {
  if (percent === null) return null;
  if (!Number.isFinite(percent)) return 'must be a number';
  if (!(percent > 0 && percent < 100)) return 'must be more than 0 and less than 100';
  if (Math.round(percent * 10 ** PERCENT_DECIMALS) / 10 ** PERCENT_DECIMALS !== percent) return `can have at most ${PERCENT_DECIMALS} decimal places`;
  if (price !== null && price !== undefined && price > 0 && percentOffPrice(price, percent) >= price) return 'is too small to lower the price';
  return null;
}
