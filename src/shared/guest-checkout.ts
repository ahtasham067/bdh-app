// Vendored from bdh lib/guest-checkout.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { normalizePakistaniMobile } from './phone';

// Guest checkout (an order without an account): the contact details a guest must give, checked the
// same way by the checkout page and by the backend (lib/server/backend/controllers/orders.ts). A
// logged-in customer's order (validateCustomerContact, the mobile app's contract M0b) needs the same
// phone and an address, and no email either.

export const GUEST_LIMITS = {
  nameMin: 2,
  nameMax: 100,
  addressMin: 10,
  addressMax: 500,
  emailMax: 254,
} as const;

export const GUEST_MESSAGES = {
  name: 'Please enter your full name.',
  phone: 'Please enter a valid Pakistani mobile number, like 0300 1234567.',
  address: 'Please enter your full address: house number, street, area and a nearby landmark.',
  email: 'Please enter a valid email address, or leave it empty.',
} as const;

export interface GuestContact {
  name: string;
  /** Normalized: 03XXXXXXXXX. */
  phone: string;
  email: string | null;
  address: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

/** The guest's details, cleaned up, or the messages for what is missing or invalid (in form order). */
export function validateGuestContact(input: { name?: unknown; phone?: unknown; email?: unknown; address?: unknown } | null | undefined): {
  contact: GuestContact | null;
  errors: string[];
} {
  const name = text(input?.name);
  const phone = normalizePakistaniMobile(input?.phone);
  const email = text(input?.email);
  const address = typeof input?.address === 'string' ? input.address.trim() : '';
  const errors: string[] = [];
  if (name.length < GUEST_LIMITS.nameMin || name.length > GUEST_LIMITS.nameMax) errors.push(GUEST_MESSAGES.name);
  if (!phone) errors.push(GUEST_MESSAGES.phone);
  if (email && (email.length > GUEST_LIMITS.emailMax || !EMAIL.test(email))) errors.push(GUEST_MESSAGES.email);
  if (address.length < GUEST_LIMITS.addressMin || address.length > GUEST_LIMITS.addressMax) errors.push(GUEST_MESSAGES.address);
  if (errors.length > 0 || !phone) return { contact: null, errors };
  return { contact: { name, phone, email: email || null, address }, errors };
}

export interface CustomerContact {
  name: string;
  /** Normalized: 03XXXXXXXXX. */
  phone: string;
  email: string | null;
  address: string;
}

const given = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/**
 * A logged-in customer's details for an order: a name and an address (kept as given), a Pakistani mobile
 * (normalized) and, optionally, an email (none when blank). Their account already holds them, so only
 * what an order can't do without is checked. Null and the messages (in form order) when one is missing.
 */
export function validateCustomerContact(input: { name?: unknown; phone?: unknown; email?: unknown; address?: unknown } | null | undefined): {
  contact: CustomerContact | null;
  errors: string[];
} {
  const { name, email, address } = input ?? {};
  const phone = normalizePakistaniMobile(input?.phone);
  const errors: string[] = [];
  if (!given(name)) errors.push(GUEST_MESSAGES.name);
  if (!phone) errors.push(GUEST_MESSAGES.phone);
  if (!given(address)) errors.push(GUEST_MESSAGES.address);
  if (!given(name) || !phone || !given(address)) return { contact: null, errors };
  return { contact: { name, phone, email: given(email) ? email : null, address }, errors };
}
