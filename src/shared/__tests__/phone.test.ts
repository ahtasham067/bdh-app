// Vendored from bdh lib/__tests__/phone.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { normalizePakistaniMobile } from '../phone';

test('Pakistani mobile numbers in the ways people type them become 03XXXXXXXXX', () => {
  for (const typed of ['03001234567', '0300 1234567', '0300-1234567', '+92 300 1234567', '+923001234567', '923001234567', '0092 300 1234567', ' (0300) 123-4567 ']) {
    expect(normalizePakistaniMobile(typed)).toBe('03001234567');
  }
  expect(normalizePakistaniMobile('0345 9876543')).toBe('03459876543');
});

test('landlines, short or long numbers and anything else are refused', () => {
  for (const typed of ['040 4221234', '0300123456', '030012345678', '+93 300 1234567', '3001234567', 'phone', '', '0300 12345x7']) {
    expect(normalizePakistaniMobile(typed)).toBeNull();
  }
  expect(normalizePakistaniMobile(3001234567)).toBeNull();
  expect(normalizePakistaniMobile(null)).toBeNull();
});
