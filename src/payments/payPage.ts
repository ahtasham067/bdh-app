// PayFast's page, opened from the phone (docs/plans/payfast.md): the website's own page
// /payment/open?s=…, in the in-app browser, posts the customer on to PayFast. No WebView, so nothing the
// customer types there passes through the app.
// - Only that page is ever opened, and only on the app's own website address (EXPO_PUBLIC_SITE_URL): the
//   link's path and query are taken, its host is not.
// - How the browser closed is no answer. On Android it resolves as "dismiss" as soon as the app is in
//   front again, even with PayFast's page still open behind it; the return link (bdh://payment/<id>) can
//   be opened by anything. So nothing is returned: the caller asks the server.
// - iOS: a private session (preferEphemeralSession), so the system doesn't ask whether BDH may "sign in".
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { UnexpectedResponseError } from '@/api/errors';
import { siteUrl } from '@/navigation/links';

/** Where the website's return page sends the customer: bdh://payment/<order id>. */
export const PAYMENT_RETURN_URL = 'bdh://payment';

/** The phone has no app that can open a web page. */
export class NoBrowserError extends Error {
  constructor() {
    super('No browser could open the payment page');
    this.name = 'NoBrowserError';
  }
}

/** The page to open for a start's link: the website's payment page on the app's own website address, else null. */
export function payPageUrl(redirectUrl: string): string | null {
  const page = /^https?:\/\/[^/?#\s]+(\/payment\/open\?s=[\w.-]+)$/.exec(redirectUrl);
  return page ? siteUrl(page[1]) : null;
}

/** Opens PayFast's page; resolves once the customer is back in the app, whatever happened there. */
export async function openPayPage(redirectUrl: string): Promise<void> {
  const url = payPageUrl(redirectUrl);
  if (!url) throw new UnexpectedResponseError('/api/payments/start', 'not the website’s payment page');
  try {
    await WebBrowser.openAuthSessionAsync(url, PAYMENT_RETURN_URL, { preferEphemeralSession: true });
  } catch {
    // No browser that works inside the app (or one still open): the phone's own browser.
    try {
      await Linking.openURL(url);
    } catch {
      throw new NoBrowserError();
    }
  }
}
