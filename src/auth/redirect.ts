// Where Log in and Create account go next (the website's /login?redirect=…): only the app's own paths,
// and the reason shown when a page that needs a login sent the customer there. safeRedirectPath and the
// reasons are the website's (lib/client/auth-session.ts and app/login/client.tsx at bdh faebcba; those
// files use the browser's storage and router, so they aren't vendored: keep these in step with them).
import { router, type Href } from 'expo-router';

/** The redirect when it is one of the app's own paths ("/orders"), else null (no other site, no "//"). */
export function safeRedirectPath(value: string | string[] | null | undefined): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return value;
}

const LOGIN_REASONS: Record<string, string> = {
  '/checkout': 'Please log in to place your order.',
  '/orders': 'Please log in to see your orders.',
  '/change-password': 'Please log in to change your password.',
};

/** Why the customer was sent to log in, by the page that needs it. */
export function loginReason(redirect: string): string {
  return LOGIN_REASONS[redirect.split('?')[0]] ?? 'Please log in to continue.';
}

/** The Log in screen for a page that needs it: `/login?redirect=/orders`. */
export function loginHref(redirect: string): Href {
  return `/login?redirect=${encodeURIComponent(redirect)}` as Href;
}

/**
 * Once logged in (or registered): the forms leave the Account tab's stack, then the page that asked
 * opens (checkout, My orders, an order). With no such page the customer is back on Account, now logged
 * in (the website goes to its product list; on the phone the Account tab is where they started).
 */
export function afterSignIn(redirect: string | null): void {
  router.dismissTo('/account');
  if (redirect) router.navigate(redirect as Href);
}
