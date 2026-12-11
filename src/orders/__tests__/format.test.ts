import { formatOrderDay, formatOrderTime, normalizeOrderStatus, parcelLine, paymentMethodLabel, statusPill } from '../format';
import { compareVersions, isOlderThan } from '../version';

test('statuses as the website stores them, and their pills', () => {
  expect(normalizeOrderStatus('on_the_way')).toBe('on-the-way');
  expect(normalizeOrderStatus(null)).toBe('pending');
  expect(statusPill('pending')).toEqual({ label: 'Pending', tone: 'amber' });
  expect(statusPill('approved')).toEqual({ label: 'Approved', tone: 'violet' });
  expect(statusPill('ON_THE_WAY')).toEqual({ label: 'On the way', tone: 'blue' });
  expect(statusPill('delivered')).toEqual({ label: 'Delivered', tone: 'green' });
  expect(statusPill('cancelled')).toEqual({ label: 'Payment expired', tone: 'rose' });
  expect(statusPill('returned')).toEqual({ label: 'returned', tone: 'neutral' });
});

test('payment methods and the shop’s clock', () => {
  expect(paymentMethodLabel('cod')).toBe('Cash on delivery');
  expect(paymentMethodLabel('payfast_card')).toBe('Card / bank account (PayFast)');
  expect(paymentMethodLabel(null)).toBe('Not specified');
  expect(formatOrderDay('2026-11-19T20:30:00Z')).toBe('20 Nov 2026');
  expect(formatOrderTime('2026-01-05T10:00:00Z')).toBe('5 Jan 2026, 3:00 pm');
  expect(parcelLine({ courier: 'Leopards Courier', trackingNumber: 'LE123', status: 'In transit' })).toBe('Leopards Courier · CN LE123 · In transit');
});

test('app versions', () => {
  expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
  expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
  expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
  expect(compareVersions('1.0', '1.0.0')).toBeNull();
  expect(isOlderThan('1.0.0', '1.2.0')).toBe(true);
  expect(isOlderThan('1.0.0', undefined)).toBe(false);
});
