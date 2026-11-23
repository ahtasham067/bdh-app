// Vendored from bdh lib/__tests__/minimum-order.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { minimumOrderHint, minimumOrderMessage, minimumOrderShortfall } from '../minimum-order';

describe('minimumOrderShortfall', () => {
  test('below the minimum: what is missing', () => {
    expect(minimumOrderShortfall(800, 1000)).toBe(200);
  });

  test('exactly the minimum, or more: nothing', () => {
    expect(minimumOrderShortfall(1000, 1000)).toBe(0);
    expect(minimumOrderShortfall(1250, 1000)).toBe(0);
  });

  test('no minimum (0, null, missing or not a number): nothing', () => {
    expect(minimumOrderShortfall(0, 0)).toBe(0);
    expect(minimumOrderShortfall(10, null)).toBe(0);
    expect(minimumOrderShortfall(10, undefined)).toBe(0);
    expect(minimumOrderShortfall(10, Number.NaN)).toBe(0);
    expect(minimumOrderShortfall(10, -5)).toBe(0);
  });

  test('prices with paisa: no floating-point leftovers', () => {
    expect(minimumOrderShortfall(0.1 + 0.2, 0.3)).toBe(0);
    expect(minimumOrderShortfall(999.5, 1000)).toBe(0.5);
  });
});

describe('messages', () => {
  test('the order refusal names the minimum and what to add', () => {
    expect(minimumOrderMessage(1000, 800)).toBe('The minimum order is ₨1,000 (items, before delivery). Add ₨200 more to place your order.');
  });

  test('a part of a rupee missing is shown as a whole rupee, never less than needed', () => {
    expect(minimumOrderHint(1000, 999.5)).toBe('Add ₨1 more to reach the minimum order of ₨1,000.');
  });
});
