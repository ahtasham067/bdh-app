// Leaving the app: the website's own pages in the in-app browser (help pages, until their screens
// exist), and the phone's apps for calls, WhatsApp and maps.
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { env } from '@/config/env';

/** The website's help pages, opened in the in-app browser (FEATURES "Wishlist, help and info"). */
export const SITE_PAGES = {
  howToOrder: '/how-to-order',
  faq: '/faq',
  returnPolicy: '/return-policy',
  privacyPolicy: '/privacy-policy',
  contact: '/contact',
} as const;

/** A page of the website (`/faq`, `/products/…`): on the website's address, which may differ from the API's. */
export function siteUrl(path: string): string | null {
  return env.siteUrl ? `${env.siteUrl}${path}` : null;
}

export async function openSitePage(path: string): Promise<void> {
  const url = siteUrl(path);
  if (!url) return;
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    // No browser could open: nothing else to do.
  }
}

/** A tel:, wa.me or Google Maps link, in the phone's own app. */
export function openExternal(url: string): void {
  Linking.openURL(url).catch(() => {
    // No app for it on this phone.
  });
}
