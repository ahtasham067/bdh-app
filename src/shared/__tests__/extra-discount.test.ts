// Vendored from bdh lib/__tests__/extra-discount.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { extraDiscountAmount, extraDiscountProblem, parseExtraDiscount, priceAfterExtraDiscount } from '../extra-discount';

describe("a manual order's extra discount", () => {
  test('flat rupees off each unit, or a percentage to the paisa; never below 0', () => {
    expect(extraDiscountAmount(100, { type: 'flat', value: 15 })).toBe(15);
    expect(extraDiscountAmount(100, { type: 'percent', value: 12.5 })).toBe(12.5);
    expect(extraDiscountAmount(45, { type: 'percent', value: 10 })).toBe(4.5);
    expect(extraDiscountAmount(50, { type: 'percent', value: 12.5 })).toBe(6.25);
    expect(extraDiscountAmount(7.6, { type: 'percent', value: 33.33 })).toBe(2.53); // 2.53308
    expect(extraDiscountAmount(0.45, { type: 'percent', value: 10 })).toBe(0.05); // 4.5 paisa rounds up
    expect(extraDiscountAmount(100, { type: 'flat', value: 0.3 })).toBe(0.3);
    expect(priceAfterExtraDiscount(50, { type: 'percent', value: 12.5 })).toBe(43.75);
    expect(priceAfterExtraDiscount(0.3, { type: 'flat', value: 0.1 })).toBe(0.2); // not 0.19999999999999998
    expect(extraDiscountAmount(20, { type: 'flat', value: 50 })).toBe(20);
    expect(priceAfterExtraDiscount(100, { type: 'percent', value: 10 })).toBe(90);
    expect(priceAfterExtraDiscount(100, null)).toBe(100);
    expect(priceAfterExtraDiscount(100, { type: 'percent', value: 100 })).toBe(0);
  });

  test('checked: above 0, at most the price or 100%, 2 decimals', () => {
    expect(extraDiscountProblem({ type: 'flat', value: 10 }, 100)).toBeNull();
    expect(extraDiscountProblem({ type: 'flat', value: 0 })).toBe('the extra discount must be more than 0');
    expect(extraDiscountProblem({ type: 'flat', value: 120 }, 100)).toBe('the extra discount can be at most the price');
    expect(extraDiscountProblem({ type: 'percent', value: 101 })).toBe('the extra discount can be at most 100%');
    expect(extraDiscountProblem({ type: 'percent', value: 1.234 })).toBe('the extra discount can have at most 2 decimal places');
  });

  test('read as sent: none without a value, a problem for an unknown type', () => {
    expect(parseExtraDiscount(undefined)).toEqual({ discount: null, error: null });
    expect(parseExtraDiscount({ type: 'percent', value: '' })).toEqual({ discount: null, error: null });
    expect(parseExtraDiscount({ type: 'percent', value: '10' })).toEqual({ discount: { type: 'percent', value: 10 }, error: null });
    expect(parseExtraDiscount({ type: 'flat', value: 1500 })).toEqual({ discount: { type: 'flat', value: 1500 }, error: null });
    expect(parseExtraDiscount({ type: 'half', value: 5 }).error).toBe('the extra discount must be in rupees or a percentage');
    expect(parseExtraDiscount('10').error).toBe('the extra discount could not be read');
  });
});
