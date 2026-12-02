// Vendored from bdh lib/__tests__/guest-checkout.test.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { CITY_MESSAGES, type DeliveryCity } from '../delivery-cities';
import { GUEST_MESSAGES, validateCustomerContact, validateGuestContact } from '../guest-checkout';

// This test's own stub of the shop's city list (in the app it comes from Leopards only).
const CITIES: DeliveryCity[] = [
  { name: 'Sahiwal', id: '1' },
  { name: 'D.G. Khan', id: '9' },
];
const delivery = { cities: CITIES };
const pickup = { pickup: true, cities: CITIES };

const valid = { name: '  Walk   In ', phone: '+92 300 1234567', email: '', address: 'House 4, Street 9, Farid Town', city: ' sahiwal ' };

test('a complete guest is cleaned up: spaces, a normalized phone, the city as the list names it, no email', () => {
  expect(validateGuestContact(valid, delivery)).toEqual({
    contact: { name: 'Walk In', phone: '03001234567', email: null, address: 'House 4, Street 9, Farid Town', city: 'Sahiwal' },
    errors: [],
  });
  expect(validateGuestContact({ ...valid, email: ' guest@example.com ' }, delivery).contact?.email).toBe('guest@example.com');
});

test('each missing or invalid field has its message, in form order', () => {
  expect(validateGuestContact({}, delivery).errors).toEqual([GUEST_MESSAGES.name, GUEST_MESSAGES.phone, GUEST_MESSAGES.city, GUEST_MESSAGES.address]);
  expect(validateGuestContact(null, delivery).contact).toBeNull();
  expect(validateGuestContact({ ...valid, name: 'A' }, delivery).errors).toEqual([GUEST_MESSAGES.name]);
  expect(validateGuestContact({ ...valid, phone: '040 4221234' }, delivery).errors).toEqual([GUEST_MESSAGES.phone]);
  expect(validateGuestContact({ ...valid, email: 'not-an-email' }, delivery).errors).toEqual([GUEST_MESSAGES.email]);
  expect(validateGuestContact({ ...valid, address: 'Sahiwal' }, delivery).errors).toEqual([GUEST_MESSAGES.address]);
  expect(validateGuestContact({ ...valid, address: 'x'.repeat(501) }, delivery).errors).toEqual([GUEST_MESSAGES.address]);
  expect(validateGuestContact({ ...valid, name: 'x'.repeat(101) }, delivery).errors).toEqual([GUEST_MESSAGES.name]);
});

test('a delivery needs a city from the list', () => {
  expect(GUEST_MESSAGES.city).toBe(CITY_MESSAGES.required);
  for (const city of ['', undefined, 'Atlantis', 'Lahore', 42])
    expect(validateGuestContact({ ...valid, city }, delivery).errors).toEqual([GUEST_MESSAGES.city]);
  expect(validateGuestContact({ ...valid, city: 'dg khan' }, delivery).contact?.city).toBe('D.G. Khan');
});

test('with no cities on the list, a delivery is not available and the message says pickup', () => {
  expect(validateGuestContact(valid, { cities: [] }).errors).toEqual([CITY_MESSAGES.unavailable]);
  expect(validateCustomerContact({ name: 'Ali', phone: '03001234567', address: 'House 1', city: 'Sahiwal' }, { cities: [] }).errors).toEqual([
    CITY_MESSAGES.unavailable,
  ]);
  expect(validateGuestContact({ name: 'Walk In', phone: '03001234567' }, { pickup: true, cities: [] }).errors).toEqual([]);
});

test('no city given (the server then reads no list): the city is missing, whatever the list', () => {
  expect(validateGuestContact({ ...valid, city: '' }, { cities: null }).errors).toEqual([GUEST_MESSAGES.city]);
  expect(validateGuestContact({ ...valid, city: 'Sahiwal' }, { cities: null }).errors).toEqual([GUEST_MESSAGES.city]);
});

test('a pickup needs neither a city nor an address', () => {
  expect(validateGuestContact({ name: 'Walk In', phone: '03001234567' }, pickup)).toEqual({
    contact: { name: 'Walk In', phone: '03001234567', email: null, address: null, city: null },
    errors: [],
  });
  expect(validateGuestContact({}, pickup).errors).toEqual([GUEST_MESSAGES.name, GUEST_MESSAGES.phone]);
});

test('values that are not text count as missing', () => {
  expect(validateGuestContact({ name: 42, phone: ['03001234567'], address: { street: 'x' }, city: 'Sahiwal' }, delivery).errors).toEqual([
    GUEST_MESSAGES.name,
    GUEST_MESSAGES.phone,
    GUEST_MESSAGES.address,
  ]);
});

describe("a logged-in customer's order (M0b)", () => {
  const customer = { name: 'Ali Customer', phone: '+92 300 1234567', email: 'ali@example.com', address: 'House 1, Street 2, Sahiwal', city: 'Sahiwal' };
  const contact = { name: 'Ali Customer', phone: '03001234567', email: 'ali@example.com', address: 'House 1, Street 2, Sahiwal', city: 'Sahiwal' };

  test('the phone is required and stored normalized; name, email and address are kept as given', () => {
    expect(validateCustomerContact(customer, delivery)).toEqual({ contact, errors: [] });
    for (const phone of ['0300 1234567', '0300-1234567', '923001234567', '0092 300 1234567']) {
      expect(validateCustomerContact({ ...customer, phone }, delivery).contact?.phone).toBe('03001234567');
    }
  });

  test('the email is optional: blank or missing is none', () => {
    for (const email of ['', '   ', undefined, null]) {
      expect(validateCustomerContact({ ...customer, email }, delivery)).toEqual({ contact: { ...contact, email: null }, errors: [] });
    }
  });

  test("a missing or invalid phone has the guest's message; a landline is refused", () => {
    for (const phone of ['', undefined, '12345', '040 4221234', '03001234567890', 3001234567]) {
      expect(validateCustomerContact({ ...customer, phone }, delivery)).toEqual({ contact: null, errors: [GUEST_MESSAGES.phone] });
    }
    expect(GUEST_MESSAGES.phone).toBe('Please enter a valid Pakistani mobile number, like 0300 1234567.');
  });

  test('a name, a city and an address are required for a delivery, without the guest limits', () => {
    expect(validateCustomerContact({}, delivery).errors).toEqual([GUEST_MESSAGES.name, GUEST_MESSAGES.phone, GUEST_MESSAGES.city, GUEST_MESSAGES.address]);
    expect(validateCustomerContact(null, delivery).contact).toBeNull();
    expect(validateCustomerContact({ ...customer, name: '  ' }, delivery).errors).toEqual([GUEST_MESSAGES.name]);
    expect(validateCustomerContact({ ...customer, address: '' }, delivery).errors).toEqual([GUEST_MESSAGES.address]);
    expect(validateCustomerContact({ ...customer, city: 'Nowhere' }, delivery).errors).toEqual([GUEST_MESSAGES.city]);
    // Short ones are the customer's own (a guest would need 2 and 10 characters).
    expect(validateCustomerContact({ ...customer, name: 'A', address: 'Flat 5' }, delivery).contact).toMatchObject({ name: 'A', address: 'Flat 5' });
  });

  test('a pickup keeps the name, phone and email only', () => {
    expect(validateCustomerContact({ name: 'Ali', phone: '03001234567' }, pickup)).toEqual({
      contact: { name: 'Ali', phone: '03001234567', email: null, address: null, city: null },
      errors: [],
    });
  });
});
