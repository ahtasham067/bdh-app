// Links that open the app (Expo Router's `+native-intent`: app/+native-intent.tsx). The router hands every
// incoming URL, the first one and later ones, to `redirectSystemPath`, fragment included.
//
// The website's guest order link `/order-confirmation/<id>#t=<token>` (SCREENS_AND_FLOWS "Deep links":
// "The guest token is saved on the device, never logged"): the token goes to the secure store and the URL
// goes on without its fragment, so the token never reaches the router's state (which would make `#…` a
// route param), a navigation breadcrumb or a log. The confirmation screen then reads the token, as after
// the app's own checkout.
// - Any URL whose fragment carries a `t` goes on without its fragment, whatever its path (a near miss such
//   as `/Order-Confirmation/1` would otherwise take the token to the not-found screen's params).
// - Only the website's own tokens (`randomBytes(32)` as base64url: 43 characters) for a real order id on
//   the order page's path are saved.
// - A token from this phone's own checkout is never replaced, so a crafted link can't take a guest's order
//   away from this phone. A token from an earlier link may be (a wrong one would otherwise stay for good).
// - A link's token doesn't join the orders this phone's pushes follow: they go to the phone the order was
//   placed on (BUSINESS_RULES "Push notifications").
// - The save is awaited for at most LINK_SAVE_WAIT_MS, so a slow keystore never holds up the first screen.
//   When it lands, `subscribeToGuestLinks` listeners hear of it (an open confirmation reads it again).
// - It never throws: the Expo docs warn that a throw here can crash the app.
// Native only (`+native-intent` isn't used on the web). https links reach it once app links are set up
// (APP_LINKS_HOST); in a development build, test with direct `bdh://order-confirmation/<id>#t=…` links.
import { getGuestToken, guestOrderPlacedHere, saveGuestToken } from '@/auth/session';

export const LINK_SAVE_WAIT_MS = 1500;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const ORDER_ID = /^[1-9]\d{0,17}$/;
/** A fragment with a `t` in it (`#t=…`, `#x=1&t=…`). */
const CARRIES_TOKEN = /(?:^|&)t(?:=|&|$)/;

let version = 0;
const listeners = new Set<() => void>();

/** Calls `listener` whenever an order link has been handled (its token saved, kept or refused). */
export function subscribeToGuestLinks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes each time an order link has been handled (for `useSyncExternalStore`). */
export function guestLinkVersion(): number {
  return version;
}

function handled(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}

/** The order id in an order page's URL (`https://<host>/order-confirmation/<id>`, `bdh://order-confirmation/<id>`, or the path), or null. */
function orderLinkId(base: string): string | null {
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(base);
  let rest = scheme ? base.slice(scheme[0].length) : base;
  // A web address's host comes first (its path starts at the first "/" before any "?"); an app scheme's
  // "host" is the first part of the path.
  if (scheme && /^https?$/i.test(scheme[1])) {
    const end = rest.search(/[/?]/);
    rest = end !== -1 && rest[end] === '/' ? rest.slice(end) : '/';
  }
  const match = /^\/?order-confirmation\/([^/?]+)\/?(?:\?.*)?$/.exec(rest);
  return match ? match[1] : null;
}

async function keepToken(id: string, token: string): Promise<void> {
  try {
    const kept = await getGuestToken(id);
    if (kept !== token && !(kept && (await guestOrderPlacedHere(id)))) await saveGuestToken(id, token, { push: false });
  } catch {
    // Not saved: the order page asks to log in, as without the link.
  } finally {
    handled();
  }
}

export async function redirectSystemPath({ path }: { path: string; initial: boolean }): Promise<string | null> {
  try {
    const hash = path.indexOf('#');
    if (hash === -1) return path;
    const base = path.slice(0, hash);
    const id = orderLinkId(base);
    if (id === null) return CARRIES_TOKEN.test(path.slice(hash + 1)) ? base : path;
    const token = new URLSearchParams(path.slice(hash + 1)).get('t');
    if (token && TOKEN.test(token) && ORDER_ID.test(id)) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([keepToken(id, token), new Promise<void>((resolve) => (timer = setTimeout(resolve, LINK_SAVE_WAIT_MS)))]);
      clearTimeout(timer);
    }
    return base;
  } catch {
    // Whatever went wrong (a malformed fragment), an order link never goes on with its token.
    const [base, ...fragment] = path.split('#');
    return orderLinkId(base) === null && !CARRIES_TOKEN.test(fragment.join('#')) ? path : base;
  }
}
