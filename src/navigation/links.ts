// Leaving the app: the website's own pages in the in-app browser (help pages, until their screens
// exist), and the phone's apps for calls, WhatsApp and maps.
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { env } from '@/config/env';
import { FAQ_PATH } from '@/lib/faq';
import { ORDER_TUTORIAL_PATH } from '@/lib/order-tutorial';
import { RETURN_POLICY_PATH } from '@/lib/return-policy';
import { TRACK_PATH } from '@/lib/tracking-stages';

/** The website's help pages, opened in the in-app browser (FEATURES "Wishlist, help and info"). */
export const SITE_PAGES = {
  howToOrder: ORDER_TUTORIAL_PATH,
  track: TRACK_PATH,
  faq: FAQ_PATH,
  shippingPolicy: '/shipping-policy',
  returnPolicy: RETURN_POLICY_PATH,
  privacyPolicy: '/privacy-policy',
  terms: '/terms',
  contact: '/contact',
} as const;

export type HelpPage = Exclude<keyof typeof SITE_PAGES, 'contact'>;

/** The website footer's "Help" column (components/ink/footer.tsx), in its order and with its labels. */
export const HELP_PAGES: readonly { page: HelpPage; label: string }[] = [
  { page: 'howToOrder', label: 'How to order' },
  { page: 'track', label: 'Track your order' },
  { page: 'faq', label: 'FAQ' },
  { page: 'shippingPolicy', label: 'Shipping policy' },
  { page: 'returnPolicy', label: 'Return & refund policy' },
  { page: 'privacyPolicy', label: 'Privacy policy' },
  { page: 'terms', label: 'Terms & conditions' },
];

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
