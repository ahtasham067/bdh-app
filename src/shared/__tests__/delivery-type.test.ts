// Vendored from bdh lib/__tests__/delivery-type.test.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import {
  deliveryOptionLabel,
  NORMAL_DELIVERY_NOTE,
  NORMAL_DELIVERY_SLOT,
  parseDeliveryOption,
  parseDeliveryType,
  PICKUP_OUTLET,
  PICKUP_SLOT,
  pickupAddress,
} from '@/lib/delivery-type';

describe('delivery types', () => {
  it('reads delivery and pickup; nothing named is an older page', () => {
    expect(parseDeliveryType('delivery')).toBe('delivery');
    expect(parseDeliveryType('pickup')).toBe('pickup');
    expect(parseDeliveryType(undefined)).toBeNull();
    expect(parseDeliveryType(null)).toBeNull();
    expect(parseDeliveryType('')).toBeNull();
  });

  it('refuses anything else', () => {
    for (const value of ['express', 'Pickup', 'urgent', 1, true, {}]) expect(parseDeliveryType(value)).toBe('invalid');
  });

  it('collects pickup orders from Outlet 1 in Urdu Bazar', () => {
    expect(PICKUP_OUTLET.name).toBe('Outlet 1');
    expect(PICKUP_OUTLET.area).toBe('Urdu Bazar');
    expect(pickupAddress()).toContain('Urdu Bazar, Sahiwal');
    expect(PICKUP_SLOT).toBe('Pickup from shop');
  });
});

describe('older delivery options', () => {
  it('still reads normal and urgent from an older page', () => {
    expect(parseDeliveryOption('normal')).toBe('normal');
    expect(parseDeliveryOption('urgent')).toBe('urgent');
    expect(parseDeliveryOption(undefined)).toBeNull();
    expect(parseDeliveryOption('express')).toBe('invalid');
  });

  it("keeps the client's words and older orders' labels", () => {
    expect(NORMAL_DELIVERY_NOTE).toBe('Delivery will be available within 7 days');
    expect(NORMAL_DELIVERY_SLOT).toBe('Normal delivery (within 7 days)');
    expect(deliveryOptionLabel('normal')).toBe('Normal delivery');
    expect(deliveryOptionLabel('urgent')).toBe('Urgent delivery');
  });
});
