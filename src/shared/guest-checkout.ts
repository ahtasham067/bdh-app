// Vendored from bdh lib/guest-checkout.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { CITY_MESSAGES, listedCity, type DeliveryCity } from './delivery-cities';
import { normalizePakistaniMobile } from './phone';

// Guest checkout (an order without an account): the contact details a guest must give, checked the
// same way by the checkout page and by the backend (lib/server/backend/controllers/orders.ts). A
// logged-in customer's order (validateCustomerContact, the mobile app's contract M0b) needs the same
// phone, and no email either. A delivery needs the city, one of the shop's city list (Leopards' own
// cities, lib/delivery-cities.ts: the courier prices and delivers by it), and the address; a pickup from
// the shop needs neither. With no cities on the list, delivery is not available at all.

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
  city: CITY_MESSAGES.required,
} as const;

/** The details an order form sends; `city` and `address` only matter for a delivery. */
export interface ContactInput {
  name?: unknown;
  phone?: unknown;
  email?: unknown;
  address?: unknown;
  city?: unknown;
}

/** A delivery's city as the list names it, or null when it isn't one of the listed cities (or none was given). */
export function deliveryCity(value: unknown, cities: readonly DeliveryCity[] | null): string | null {
  return cities ? (listedCity(value, cities)?.name ?? null) : null;
}

/** What to tell a customer whose delivery has no listed city: choose one, or (an empty list) choose pickup. */
export function cityMessage(cities: readonly DeliveryCity[] | null): string {
  return cities !== null && cities.length === 0 ? CITY_MESSAGES.unavailable : CITY_MESSAGES.required;
}

/**
 * How a form is checked: a pickup or a delivery, and the shop's city list (lib/delivery-cities.ts). The
 * server passes null when no city was given (it reads the list only for one): the city is then missing.
 */
export interface ContactRules {
  pickup?: boolean;
  cities: readonly DeliveryCity[] | null;
}

export interface GuestContact {
  name: string;
  /** Normalized: 03XXXXXXXXX. */
  phone: string;
  email: string | null;
  /** The delivery address and city; null for a pickup. */
  address: string | null;
  city: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

/**
 * The guest's details, cleaned up, or the messages for what is missing or invalid (in form order). A
 * delivery needs a city of the list and the full address; a pickup (`pickup: true`) neither.
 */
export function validateGuestContact(
  input: ContactInput | null | undefined,
  { pickup = false, cities }: ContactRules,
): {
  contact: GuestContact | null;
  errors: string[];
} {
  const name = text(input?.name);
  const phone = normalizePakistaniMobile(input?.phone);
  const email = text(input?.email);
  const address = typeof input?.address === 'string' ? input.address.trim() : '';
  const city = deliveryCity(input?.city, cities);
  const errors: string[] = [];
  if (name.length < GUEST_LIMITS.nameMin || name.length > GUEST_LIMITS.nameMax) errors.push(GUEST_MESSAGES.name);
  if (!phone) errors.push(GUEST_MESSAGES.phone);
  if (email && (email.length > GUEST_LIMITS.emailMax || !EMAIL.test(email))) errors.push(GUEST_MESSAGES.email);
  if (!pickup && !city) errors.push(cityMessage(cities));
  if (!pickup && (address.length < GUEST_LIMITS.addressMin || address.length > GUEST_LIMITS.addressMax)) errors.push(GUEST_MESSAGES.address);
  if (errors.length > 0 || !phone) return { contact: null, errors };
  return { contact: { name, phone, email: email || null, address: pickup ? null : address, city: pickup ? null : city }, errors };
}

export interface CustomerContact {
  name: string;
  /** Normalized: 03XXXXXXXXX. */
  phone: string;
  email: string | null;
  /** The delivery address and city; null for a pickup. */
  address: string | null;
  city: string | null;
}

const given = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/**
 * A logged-in customer's details for an order: a name and, for a delivery, a listed city and an address
 * (kept as given), a Pakistani mobile (normalized) and, optionally, an email (none when blank). Their
 * account already holds them, so only what an order can't do without is checked. Null and the messages
 * (in form order) when one is missing.
 */
export function validateCustomerContact(
  input: ContactInput | null | undefined,
  { pickup = false, cities }: ContactRules,
): {
  contact: CustomerContact | null;
  errors: string[];
} {
  const { name, email, address } = input ?? {};
  const phone = normalizePakistaniMobile(input?.phone);
  const city = deliveryCity(input?.city, cities);
  const errors: string[] = [];
  if (!given(name)) errors.push(GUEST_MESSAGES.name);
  if (!phone) errors.push(GUEST_MESSAGES.phone);
  if (!pickup && !city) errors.push(cityMessage(cities));
  if (!pickup && !given(address)) errors.push(GUEST_MESSAGES.address);
  if (errors.length > 0 || !given(name) || !phone) return { contact: null, errors };
  return {
    contact: { name, phone, email: given(email) ? email : null, address: pickup ? null : (address as string), city: pickup ? null : city },
    errors,
  };
}
