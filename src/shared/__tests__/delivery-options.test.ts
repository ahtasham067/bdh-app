// Vendored from bdh lib/__tests__/delivery-options.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { deliveryOptionLabel, NORMAL_DELIVERY_NOTE, NORMAL_DELIVERY_SLOT, parseDeliveryOption } from '@/lib/delivery-options';

describe('delivery options', () => {
  it('reads normal and urgent; nothing named is an older page', () => {
    expect(parseDeliveryOption('normal')).toBe('normal');
    expect(parseDeliveryOption('urgent')).toBe('urgent');
    expect(parseDeliveryOption(undefined)).toBeNull();
    expect(parseDeliveryOption(null)).toBeNull();
    expect(parseDeliveryOption('')).toBeNull();
  });

  it('refuses anything else', () => {
    for (const value of ['express', 'Urgent', 1, true, {}]) expect(parseDeliveryOption(value)).toBe('invalid');
  });

  it("uses the client's words", () => {
    expect(NORMAL_DELIVERY_NOTE).toBe('Delivery will be available within 7 days');
    expect(NORMAL_DELIVERY_SLOT).toBe('Normal delivery (within 7 days)');
    expect(deliveryOptionLabel('normal')).toBe('Normal delivery');
    expect(deliveryOptionLabel('urgent')).toBe('Urgent delivery');
  });
});
