// Vendored from bdh lib/__tests__/discount.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { parsePercent, percentOffPrice, percentProblem } from '../discount';

describe('percentage discounts', () => {
  test('the price after the percentage, to the paisa, rounded half up', () => {
    expect(percentOffPrice(100, 10)).toBe(90);
    expect(percentOffPrice(1800, 12.5)).toBe(1575);
    expect(percentOffPrice(55, 10)).toBe(49.5);
    expect(percentOffPrice(99, 33.33)).toBe(66); // 66.00327
    expect(percentOffPrice(45, 50)).toBe(22.5);
    expect(percentOffPrice(8, 5)).toBe(7.6); // less than a rupee off
    expect(percentOffPrice(95, 10)).toBe(85.5);
    expect(percentOffPrice(900, 12.5)).toBe(787.5);
    expect(percentOffPrice(7, 33.33)).toBe(4.67); // 4.6669
    expect(percentOffPrice(0.45, 10)).toBe(0.41); // 40.5 paisa rounds up
    expect(percentOffPrice(89.99, 0.01)).toBe(89.98); // 89.981
  });

  test('a percentage as typed', () => {
    expect(parsePercent('15')).toBe(15);
    expect(parsePercent(' 12.5 % ')).toBe(12.5);
    expect(parsePercent('')).toBeNull();
    expect(parsePercent(null)).toBeNull();
    expect(parsePercent('abc')).toBeNaN();
  });

  test('a percentage is above 0, below 100, with 2 decimals at most, and lowers the price', () => {
    expect(percentProblem(null)).toBeNull();
    expect(percentProblem(10, 100)).toBeNull();
    expect(percentProblem(Number.NaN)).toBe('must be a number');
    expect(percentProblem(0)).toBe('must be more than 0 and less than 100');
    expect(percentProblem(100)).toBe('must be more than 0 and less than 100');
    expect(percentProblem(12.345)).toBe('can have at most 2 decimal places');
    // Less than a rupee off is fine (₨20 at 1% is ₨19.80); only a cut of under half a paisa is refused.
    expect(percentProblem(1, 20)).toBeNull();
    expect(percentProblem(5, 8)).toBeNull();
    expect(percentProblem(0.01, 1)).toBe('is too small to lower the price');
    expect(percentProblem(0.5, 0.5)).toBe('is too small to lower the price');
  });
});
