// Vendored from bdh lib/extra-discount.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// A manual (phone) order's extra discount on a line (added after the port): staff may take rupees off
// each unit, or a percentage, on top of the product's own discount. Only the admin's manual order page
// offers it and only the admin's order page shows it; the price customers see on their order is the
// one charged. Shared by that page and the server, which checks and applies it again. Worked out to the
// paisa (12.5% of ₨50 is ₨6.25 off); only the order's final total is rounded (lib/bill.ts).

import { fromPaisa, percentOf, toPaisa } from './money';

export type ExtraDiscountType = 'flat' | 'percent';

export interface ExtraDiscount {
  type: ExtraDiscountType;
  /** Rupees off each unit, or a percentage. */
  value: number;
}

const DECIMALS = 2;
const roundTo = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/** The rupees the discount takes off one unit of `unitPrice`: flat as given, a percentage to the paisa (half up); never more than the price. */
export function extraDiscountAmount(unitPrice: number, discount: ExtraDiscount): number {
  const price = toPaisa(unitPrice);
  const amount = discount.type === 'flat' ? toPaisa(discount.value) : percentOf(price, discount.value);
  return fromPaisa(Math.min(price, Math.max(0, amount)));
}

/** What one unit costs after the discount, to the paisa. */
export function priceAfterExtraDiscount(unitPrice: number, discount: ExtraDiscount | null): number {
  return discount ? fromPaisa(toPaisa(unitPrice) - toPaisa(extraDiscountAmount(unitPrice, discount))) : unitPrice;
}

/** The problem with a discount (a sentence without its line), or null: more than 0, at most the price or 100%, 2 decimals. */
export function extraDiscountProblem(discount: ExtraDiscount, unitPrice: number | null = null): string | null {
  if (!Number.isFinite(discount.value) || !(discount.value > 0)) return 'the extra discount must be more than 0';
  if (roundTo(discount.value, DECIMALS) !== discount.value) return `the extra discount can have at most ${DECIMALS} decimal places`;
  if (discount.type === 'percent' && discount.value > 100) return 'the extra discount can be at most 100%';
  if (discount.type === 'flat' && unitPrice !== null && discount.value > unitPrice) return 'the extra discount can be at most the price';
  return null;
}

/** `{ type, value }` as sent; null when there is none (no value), an error when it can't be read. */
export function parseExtraDiscount(raw: unknown): { discount: ExtraDiscount | null; error: string | null } {
  if (raw === null || raw === undefined || raw === '') return { discount: null, error: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { discount: null, error: 'the extra discount could not be read' };
  const { type, value } = raw as Record<string, unknown>;
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim().replace(/,/g, '') : '';
  if (text === '') return { discount: null, error: null };
  if (type !== 'flat' && type !== 'percent') return { discount: null, error: 'the extra discount must be in rupees or a percentage' };
  return { discount: { type, value: Number(text) }, error: null };
}
