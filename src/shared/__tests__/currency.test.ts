// Vendored from bdh lib/__tests__/currency.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { formatCurrency } from '../currency';

describe('formatCurrency', () => {
  test('whole rupees as before', () => {
    expect(formatCurrency(76)).toBe('₨76');
    expect(formatCurrency(1234)).toBe('₨1,234');
    expect(formatCurrency(0)).toBe('₨0');
    expect(formatCurrency(Number.NaN)).toBe('₨0');
    expect(formatCurrency(76.000000001)).toBe('₨76');
  });

  test('paisa shown, 2 places, only when an amount has them', () => {
    expect(formatCurrency(7.6)).toBe('₨7.60');
    expect(formatCurrency(1234.5)).toBe('₨1,234.50');
    expect(formatCurrency(0.4)).toBe('₨0.40');
    expect(formatCurrency(1.005)).toBe('₨1.01');
    expect(formatCurrency(0.1 + 0.2)).toBe('₨0.30');
  });

  test('explicit decimals still win', () => {
    expect(formatCurrency(7.6, { decimals: 0 })).toBe('₨8');
    expect(formatCurrency(76, { decimals: 2 })).toBe('₨76.00');
    expect(formatCurrency(7.6, { format: 'text', spaceBefore: true })).toBe('Rs 7.60');
  });
});
