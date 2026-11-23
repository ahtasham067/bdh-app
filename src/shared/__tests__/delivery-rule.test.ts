// Vendored from bdh lib/__tests__/delivery-rule.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { distanceRate, distanceRuleText } from '../delivery-rule';

test('the distance rule in words', () => {
  expect(distanceRate({ deliveryBaseCharge: 50, deliveryRatePerKm: 25, deliveryMinCharge: 70 })).toBe('₨50 + ₨25 per km (minimum ₨70)');
  expect(distanceRate({ deliveryBaseCharge: null, deliveryRatePerKm: 25, deliveryMinCharge: 0 })).toBe('₨25 per km');
  expect(distanceRuleText({ deliveryRatePerKm: 25, deliveryMaxKm: 9 })).toBe('₨25 per km within 9 km of our shop; farther, the shop confirms the charge');
  expect(distanceRuleText({ deliveryRatePerKm: null, deliveryMaxKm: 9 })).toBeNull();
  expect(distanceRuleText({ deliveryRatePerKm: 25, deliveryMaxKm: null })).toBeNull();
});
