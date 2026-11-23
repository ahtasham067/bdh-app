// Vendored from bdh lib/phone.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Pakistani mobile numbers, as guests type them at checkout. Shared by the checkout page, the backend
// and the order rate limiter, so all three agree on what one number is.

/**
 * A Pakistani mobile number as `03XXXXXXXXX`, from forms like `0300 1234567`, `0300-1234567`,
 * `+92 300 1234567`, `923001234567` or `0092 300 1234567`; null when it isn't one (landlines too).
 */
export function normalizePakistaniMobile(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const compact = value.replace(/[\s\-().]/g, '');
  const match = /^(?:\+92|0092|92|0)(3\d{9})$/.exec(compact);
  return match ? `0${match[1]}` : null;
}
