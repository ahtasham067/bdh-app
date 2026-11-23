// Vendored from bdh lib/__tests__/bill.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { bill, billFor, formatAdjustment, itemsSubtotal, unitPriceAfterDiscounts } from '../bill';
import { percentOffPrice } from '../discount';

describe('the bill: exact to the paisa, only the total rounded to a whole rupee', () => {
  test('the final total, nearest rupee with .50 up, and the adjustment that makes it add up', () => {
    expect(bill(500.7, 0)).toMatchObject({ exactTotal: 500.7, roundingAdjustment: 0.3, total: 501 });
    expect(bill(500.3, 0)).toMatchObject({ exactTotal: 500.3, roundingAdjustment: -0.3, total: 500 });
    expect(bill(5.07, 0)).toMatchObject({ roundingAdjustment: -0.07, total: 5 });
    expect(bill(500.49, 0)).toMatchObject({ roundingAdjustment: -0.49, total: 500 });
    expect(bill(500.5, 0)).toMatchObject({ roundingAdjustment: 0.5, total: 501 });
    expect(bill(500.51, 0)).toMatchObject({ roundingAdjustment: 0.49, total: 501 });
  });

  test('a bill in whole rupees has no adjustment (every order before paisa prices)', () => {
    expect(bill(480, 89)).toEqual({ subtotal: 480, deliveryCharges: 89, exactTotal: 569, roundingAdjustment: 0, total: 569 });
    expect(bill('200.0', '89.0')).toMatchObject({ roundingAdjustment: 0, total: 289 });
  });

  test('the delivery charge is added before rounding, never rounded on its own', () => {
    expect(bill(256.5, 89)).toMatchObject({ exactTotal: 345.5, roundingAdjustment: 0.5, total: 346 });
    // A charge by road distance to the paisa: ₨15 a km × 4.1 km.
    expect(bill(100.25, 61.5)).toMatchObject({ exactTotal: 161.75, roundingAdjustment: 0.25, total: 162 });
    expect(bill(99.6, 0)).toMatchObject({ deliveryCharges: 0, total: 100 });
  });

  test('no total until the delivery charge is known', () => {
    expect(bill(256.5, null)).toEqual({ subtotal: 256.5, deliveryCharges: null, exactTotal: null, roundingAdjustment: null, total: null });
  });

  test('bulk quantities: paisa unit prices times many pieces, not rounded per line', () => {
    const lines = [{ unitPrice: 7.6, quantity: 12 }];
    expect(itemsSubtotal(lines)).toBe(91.2);
    expect(billFor(lines, 89)).toMatchObject({ exactTotal: 180.2, roundingAdjustment: -0.2, total: 180 });
    expect(itemsSubtotal([{ unitPrice: 0.37, quantity: 1000 }])).toBe(370);
  });

  test('a mixed cart: single pieces, a pack and bulk pieces', () => {
    const lines = [
      { unitPrice: 85.5, quantity: 3 }, // single pieces, 10% off ₨95
      { unitPrice: '787.50', quantity: 1 }, // a pack, 12.5% off ₨900
      { unitPrice: 7.6, quantity: 12 }, // bulk, 5% off ₨8 each
      { unitPrice: 50, quantity: 2 }, // no discount
    ];
    expect(itemsSubtotal(lines)).toBe(1235.2);
    expect(billFor(lines, 89)).toMatchObject({ exactTotal: 1324.2, roundingAdjustment: -0.2, total: 1324 });
  });

  test('percentage discounts apply in full, to the paisa: never limited, never rounded per line', () => {
    // The product's own % off (₨8 at 5% off is ₨7.60, which used to be refused).
    const unit = percentOffPrice(8, 5);
    expect(unit).toBe(7.6);
    expect(billFor([{ unitPrice: unit, quantity: 1 }], 0)).toMatchObject({ subtotal: 7.6, roundingAdjustment: 0.4, total: 8 });
    expect(billFor([{ unitPrice: unit, quantity: 5 }], 0)).toMatchObject({ subtotal: 38, roundingAdjustment: 0, total: 38 });
    // Staff's extra % off on top: 12.5% of ₨50 is ₨6.25 off each.
    const lines = [{ unitPrice: 50, quantity: 3, extraDiscount: { type: 'percent' as const, value: 12.5 } }];
    expect(unitPriceAfterDiscounts(lines[0])).toBe(43.75);
    expect(billFor(lines, 89)).toMatchObject({ subtotal: 131.25, exactTotal: 220.25, roundingAdjustment: -0.25, total: 220 });
    // A 0% discount changes nothing.
    expect(billFor([{ unitPrice: percentOffPrice(95, 0), quantity: 1 }], 0)).toMatchObject({ subtotal: 95, total: 95 });
  });

  test('flat extra discounts with paisa, and none, and all of it', () => {
    expect(unitPriceAfterDiscounts({ unitPrice: 50, quantity: 1, extraDiscount: { type: 'flat', value: 6.25 } })).toBe(43.75);
    expect(billFor([{ unitPrice: 50, quantity: 1, extraDiscount: { type: 'flat', value: 6.25 } }], 89)).toMatchObject({
      subtotal: 43.75,
      exactTotal: 132.75,
      roundingAdjustment: 0.25,
      total: 133,
    });
    expect(unitPriceAfterDiscounts({ unitPrice: 50, quantity: 1, extraDiscount: null })).toBe(50);
    expect(billFor([{ unitPrice: 50, quantity: 2, extraDiscount: { type: 'percent', value: 100 } }], 89)).toMatchObject({ subtotal: 0, total: 89 });
  });

  test('a very small total: under ₨0.50 rounds to nothing, ₨0.50 to ₨1', () => {
    expect(bill(0.4, 0)).toMatchObject({ roundingAdjustment: -0.4, total: 0 });
    expect(bill(0.5, 0)).toMatchObject({ roundingAdjustment: 0.5, total: 1 });
    expect(bill(0.01, 0)).toMatchObject({ roundingAdjustment: -0.01, total: 0 });
    expect(bill(0, 0)).toMatchObject({ roundingAdjustment: 0, total: 0 });
  });

  test('no floating-point drift', () => {
    expect(billFor([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }], 0)).toMatchObject({ subtotal: 0.3, exactTotal: 0.3, total: 0 });
    expect(billFor([{ unitPrice: 33.33, quantity: 3 }], 0)).toMatchObject({ subtotal: 99.99, roundingAdjustment: 0.01, total: 100 });
  });

  test('the adjustment as the bill shows it', () => {
    expect(formatAdjustment(0.3)).toBe('+₨0.30');
    expect(formatAdjustment(-0.4)).toBe('−₨0.40');
    expect(formatAdjustment(0.5)).toBe('+₨0.50');
  });
});
