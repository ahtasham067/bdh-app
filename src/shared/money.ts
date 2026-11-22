// Vendored from bdh lib/money.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Money in whole paisa (₨1 = 100 paisa). Prices, discounts, lines and delivery charges are kept to
// the paisa (the database's numeric(10,2)) and added up as integers, never as floating-point rupees,
// so 0.1 + 0.2 is 0.30 and ₨1.005 is ₨1.01. Only a bill's final total is rounded to a whole rupee
// (lib/bill.ts). Shared by the browser and the server.

/**
 * An amount in rupees (a number, or a decimal string such as "7.60") as whole paisa, rounded half away
 * from zero like Postgres' numeric. null, undefined and '' are 0; anything else that isn't a number is NaN.
 */
export function toPaisa(value: number | string | null | undefined): number {
  const amount = typeof value === 'number' ? value : value === null || value === undefined || value === '' ? 0 : Number(value);
  if (!Number.isFinite(amount)) return Number.NaN;
  // toFixed(4) first: 1.005 × 100 is 100.49999999999999 in floating point, and must count as 100.5.
  const paisa = Math.round(Number((Math.abs(amount) * 100).toFixed(4)));
  return amount < 0 ? -paisa : paisa;
}

/** Whole paisa as rupees (760 → 7.6). */
export function fromPaisa(paisa: number): number {
  return paisa === 0 ? 0 : paisa / 100;
}

/** An amount in rupees kept to the paisa (7.599999 → 7.6). */
export function toMoney(value: number | string | null | undefined): number {
  return fromPaisa(toPaisa(value));
}

/** Whether an amount has paisa (7.60 has, 76 hasn't). */
export function hasPaisa(value: number | string | null | undefined): boolean {
  const paisa = toPaisa(value);
  return Number.isFinite(paisa) && paisa % 100 !== 0;
}

/**
 * `percent` of an amount in paisa, to the paisa, half up. Percentages have at most 2 decimal places,
 * so this is exact integer math: 12.5% of ₨0.50 is 6.25 paisa, 6 paisa; 10% of ₨0.45 is 4.5, 5 paisa.
 */
export function percentOf(paisa: number, percent: number): number {
  const basisPoints = Math.round(percent * 100);
  return Math.floor((paisa * basisPoints + 5000) / 10000);
}

/** What `quantity` units at `unitPrice` come to, to the paisa. */
export function lineTotal(unitPrice: number | string, quantity: number): number {
  return fromPaisa(toPaisa(unitPrice) * quantity);
}

/** Amounts added up to the paisa (order totals for a report, a cart's lines). */
export function sumMoney(values: Iterable<number | string | null | undefined>): number {
  let paisa = 0;
  for (const value of values) paisa += toPaisa(value);
  return fromPaisa(paisa);
}

/** Paisa rounded to the nearest whole rupee, half up: 50 040 → 50 000, 50 050 → 50 100. */
export function roundToRupee(paisa: number): number {
  return Math.floor((paisa + 50) / 100) * 100;
}
