// Vendored from bdh lib/__tests__/tracking-stages.test.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { orderStatusFor, stageOf, stepIndex, trackHref, TIMELINE_STEPS } from '../tracking-stages';

// A parcel's step on /track from the courier's words, and the order status it moves the order to.
describe('tracking stages', () => {
  test("the courier's words name the step, case and punctuation aside", () => {
    expect(stageOf('Booked')).toBe('booked');
    expect(stageOf('Pickup Request Sent')).toBe('picked_up');
    expect(stageOf('Shipment Picked')).toBe('picked_up');
    expect(stageOf('Arrived at Station')).toBe('in_transit');
    expect(stageOf('Dispatched to LAHORE')).toBe('in_transit');
    expect(stageOf('In Transit')).toBe('in_transit');
    expect(stageOf('Out for Delivery')).toBe('out_for_delivery');
    expect(stageOf('Assigned to Courier')).toBe('out_for_delivery');
    expect(stageOf('Delivered')).toBe('delivered');
    expect(stageOf('DV')).toBe('delivered');
    expect(stageOf('Returned to Shipper')).toBe('returned');
    expect(stageOf('Being Return')).toBe('returned');
    expect(stageOf('Delivered to Vendor')).toBe('returned');
    expect(stageOf('Cancelled')).toBe('cancelled');
    expect(stageOf('')).toBe('booked');
    expect(stageOf(null)).toBe('booked');
    expect(stageOf('Something new')).toBe('booked');
  });

  test("the courier adapter's own delivered reading wins over the words", () => {
    expect(stageOf('Consignment closed', true)).toBe('delivered');
  });

  test('steps run forward; returned and cancelled are off the line', () => {
    expect(TIMELINE_STEPS.map((step) => step.label)).toEqual(['Booked', 'Picked up', 'In transit', 'Out for delivery', 'Delivered']);
    expect(stepIndex('in_transit')).toBe(2);
    expect(stepIndex('returned')).toBe(-1);
  });

  test('on the way once picked up; delivered is delivered; the rest leave the order alone', () => {
    expect(orderStatusFor('booked')).toBeNull();
    expect(orderStatusFor('picked_up')).toBe('on-the-way');
    expect(orderStatusFor('in_transit')).toBe('on-the-way');
    expect(orderStatusFor('out_for_delivery')).toBe('on-the-way');
    expect(orderStatusFor('delivered')).toBe('delivered');
    expect(orderStatusFor('returned')).toBeNull();
    expect(orderStatusFor('cancelled')).toBeNull();
  });

  test('the tracking page link', () => {
    expect(trackHref('LE 12/3')).toBe('/track?cn=LE%2012%2F3');
    expect(trackHref(null)).toBe('/track');
  });
});
