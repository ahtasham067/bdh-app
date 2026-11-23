// Vendored from bdh lib/__tests__/guest-checkout.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { GUEST_MESSAGES, validateCustomerContact, validateGuestContact } from '../guest-checkout';

const valid = { name: '  Walk   In ', phone: '+92 300 1234567', email: '', address: 'House 4, Street 9, Farid Town' };

test('a complete guest is cleaned up: spaces, a normalized phone, no email', () => {
  expect(validateGuestContact(valid)).toEqual({
    contact: { name: 'Walk In', phone: '03001234567', email: null, address: 'House 4, Street 9, Farid Town' },
    errors: [],
  });
  expect(validateGuestContact({ ...valid, email: ' guest@example.com ' }).contact?.email).toBe('guest@example.com');
});

test('each missing or invalid field has its message, in form order', () => {
  expect(validateGuestContact({}).errors).toEqual([GUEST_MESSAGES.name, GUEST_MESSAGES.phone, GUEST_MESSAGES.address]);
  expect(validateGuestContact(null).contact).toBeNull();
  expect(validateGuestContact({ ...valid, name: 'A' }).errors).toEqual([GUEST_MESSAGES.name]);
  expect(validateGuestContact({ ...valid, phone: '040 4221234' }).errors).toEqual([GUEST_MESSAGES.phone]);
  expect(validateGuestContact({ ...valid, email: 'not-an-email' }).errors).toEqual([GUEST_MESSAGES.email]);
  expect(validateGuestContact({ ...valid, address: 'Sahiwal' }).errors).toEqual([GUEST_MESSAGES.address]);
  expect(validateGuestContact({ ...valid, address: 'x'.repeat(501) }).errors).toEqual([GUEST_MESSAGES.address]);
  expect(validateGuestContact({ ...valid, name: 'x'.repeat(101) }).errors).toEqual([GUEST_MESSAGES.name]);
});

test('values that are not text count as missing', () => {
  expect(validateGuestContact({ name: 42, phone: ['03001234567'], address: { street: 'x' } }).errors).toEqual([
    GUEST_MESSAGES.name,
    GUEST_MESSAGES.phone,
    GUEST_MESSAGES.address,
  ]);
});

describe("a logged-in customer's order (M0b)", () => {
  const customer = { name: 'Ali Customer', phone: '+92 300 1234567', email: 'ali@example.com', address: 'House 1, Street 2, Sahiwal' };

  test('the phone is required and stored normalized; name, email and address are kept as given', () => {
    expect(validateCustomerContact(customer)).toEqual({
      contact: { name: 'Ali Customer', phone: '03001234567', email: 'ali@example.com', address: 'House 1, Street 2, Sahiwal' },
      errors: [],
    });
    for (const phone of ['0300 1234567', '0300-1234567', '923001234567', '0092 300 1234567']) {
      expect(validateCustomerContact({ ...customer, phone }).contact?.phone).toBe('03001234567');
    }
  });

  test('the email is optional: blank or missing is none', () => {
    for (const email of ['', '   ', undefined, null]) {
      expect(validateCustomerContact({ ...customer, email })).toEqual({
        contact: { name: 'Ali Customer', phone: '03001234567', email: null, address: 'House 1, Street 2, Sahiwal' },
        errors: [],
      });
    }
  });

  test("a missing or invalid phone has the guest's message; a landline is refused", () => {
    for (const phone of ['', undefined, '12345', '040 4221234', '03001234567890', 3001234567]) {
      expect(validateCustomerContact({ ...customer, phone })).toEqual({ contact: null, errors: [GUEST_MESSAGES.phone] });
    }
    expect(GUEST_MESSAGES.phone).toBe('Please enter a valid Pakistani mobile number, like 0300 1234567.');
  });

  test('a name and an address are required, without the guest limits', () => {
    expect(validateCustomerContact({}).errors).toEqual([GUEST_MESSAGES.name, GUEST_MESSAGES.phone, GUEST_MESSAGES.address]);
    expect(validateCustomerContact(null).contact).toBeNull();
    expect(validateCustomerContact({ ...customer, name: '  ' }).errors).toEqual([GUEST_MESSAGES.name]);
    expect(validateCustomerContact({ ...customer, address: '' }).errors).toEqual([GUEST_MESSAGES.address]);
    // Short ones are the customer's own (a guest would need 2 and 10 characters).
    expect(validateCustomerContact({ ...customer, name: 'A', address: 'Flat 5' }).contact).toMatchObject({ name: 'A', address: 'Flat 5' });
  });
});
