// Vendored from bdh lib/__tests__/payments.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { isOnlineMethod, onlineMethodOf, paymentStatusLabel } from '../payments';

test('the online ways to pay', () => {
  expect(isOnlineMethod('payfast_card')).toBe(true);
  expect(isOnlineMethod('payfast_easypaisa')).toBe(true);
  expect(isOnlineMethod('payfast_jazzcash')).toBe(true);
  expect(isOnlineMethod('cod')).toBe(false);
  expect(isOnlineMethod('card')).toBe(false);
  expect(isOnlineMethod(undefined)).toBe(false);
  expect(onlineMethodOf('payfast_jazzcash')).toBe('jazzcash');
  expect(onlineMethodOf('cod')).toBeNull();
});

test('payment status labels', () => {
  expect(paymentStatusLabel('pending_payment')).toBe('Awaiting payment');
  expect(paymentStatusLabel('paid')).toBe('Paid');
  expect(paymentStatusLabel('expired')).toBe('Payment expired');
  expect(paymentStatusLabel(null)).toBeNull();
  expect(paymentStatusLabel('constructor')).toBeNull();
});
