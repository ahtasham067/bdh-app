// A guest's details remembered on this phone after an order (the website's lib/client/guest-details.ts),
// so a returning guest doesn't type them again; "Not you? Clear saved details" forgets them. The same
// shape and key as the website's, in secure-store (personal data, this phone only, no backups) instead
// of localStorage. Failing to keep them (iOS can refuse a large value) only means not remembered this time.
import * as SecureStore from 'expo-secure-store';

import { SECURE_STORE_OPTIONS } from '@/auth/session';

export interface GuestDetails {
  name: string;
  phone: string;
  email: string;
  address: string;
  /** The delivery city last chosen; '' for none. */
  city: string;
}

export const GUEST_DETAILS_KEY = 'guestCheckout';

const asText = (value: unknown) => (typeof value === 'string' ? value : '');

export async function readGuestDetails(): Promise<GuestDetails | null> {
  try {
    const parsed = JSON.parse((await SecureStore.getItemAsync(GUEST_DETAILS_KEY, SECURE_STORE_OPTIONS)) ?? 'null') as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      name: asText(parsed.name),
      phone: asText(parsed.phone),
      email: asText(parsed.email),
      address: asText(parsed.address),
      city: asText(parsed.city),
    };
  } catch {
    return null;
  }
}

export async function saveGuestDetails(details: GuestDetails): Promise<void> {
  try {
    await SecureStore.setItemAsync(GUEST_DETAILS_KEY, JSON.stringify(details), SECURE_STORE_OPTIONS);
  } catch {
    // Not remembered this time.
  }
}

export async function forgetGuestDetails(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(GUEST_DETAILS_KEY, SECURE_STORE_OPTIONS);
  } catch {
    // Nothing to forget.
  }
}
