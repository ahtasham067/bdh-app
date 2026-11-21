// Vendored from bdh lib/__tests__/money.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { fromPaisa, hasPaisa, lineTotal, percentOf, roundToRupee, sumMoney, toMoney, toPaisa } from '../money';

describe('money in whole paisa', () => {
  test('rupees as paisa, from numbers and decimal strings, without floating-point drift', () => {
    expect(toPaisa(7.6)).toBe(760);
    expect(toPaisa('7.60')).toBe(760);
    expect(toPaisa('150.0')).toBe(15000);
    expect(toPaisa(0.1 + 0.2)).toBe(30);
    expect(toPaisa(1.005)).toBe(101); // 100.49999999999999 in floating point
    expect(toPaisa(-0.4)).toBe(-40);
    expect(toPaisa(null)).toBe(0);
    expect(toPaisa('')).toBe(0);
    expect(toPaisa('abc')).toBeNaN();
    expect(fromPaisa(760)).toBe(7.6);
    expect(Object.is(fromPaisa(-0), 0)).toBe(true);
    expect(toMoney(7.599999999)).toBe(7.6);
  });

  test('whether an amount has paisa', () => {
    expect(hasPaisa(7.6)).toBe(true);
    expect(hasPaisa(76)).toBe(false);
    expect(hasPaisa(76.000000001)).toBe(false);
    expect(hasPaisa(Number.NaN)).toBe(false);
  });

  test('a percentage of an amount, to the paisa, half up', () => {
    expect(percentOf(800, 5)).toBe(40); // 5% of ₨8 is ₨0.40
    expect(percentOf(5000, 12.5)).toBe(625); // ₨6.25
    expect(percentOf(45, 10)).toBe(5); // 4.5 paisa
    expect(percentOf(9900, 33.33)).toBe(3300); // 3299.67 paisa
    expect(percentOf(10000, 0)).toBe(0);
    expect(percentOf(10000, 100)).toBe(10000);
    expect(percentOf(800, 100 - 5)).toBe(760);
  });

  test('lines and sums to the paisa', () => {
    expect(lineTotal(7.6, 12)).toBe(91.2);
    expect(lineTotal('85.50', 3)).toBe(256.5);
    expect(lineTotal(0.1, 3)).toBe(0.3);
    expect(sumMoney([0.1, 0.2, '0.30'])).toBe(0.6);
    expect(sumMoney([])).toBe(0);
  });

  test('a total rounded to the nearest whole rupee, .50 up', () => {
    expect(roundToRupee(50049)).toBe(50000);
    expect(roundToRupee(50050)).toBe(50100);
    expect(roundToRupee(50051)).toBe(50100);
    expect(roundToRupee(50070)).toBe(50100);
    expect(roundToRupee(50030)).toBe(50000);
    expect(roundToRupee(507)).toBe(500);
    expect(roundToRupee(40)).toBe(0);
    expect(roundToRupee(50)).toBe(100);
    expect(roundToRupee(0)).toBe(0);
  });
});
