# Plan: orders as on the website (A5)

## Context

The parity backlog's orders gaps, checked against the website's `main` `0edb15e`:

- the order page `app/order-confirmation/[orderId]/client.tsx` (the website has one page for a new order and an old one);
- the list `app/orders/client.tsx`;
- the pills `components/ink/pill.tsx`;
- the labels `lib/payments.ts` (vendored here as `src/shared/payments.ts`).

The spec sections are SCREENS_AND_FLOWS "Order confirmation", "My orders and Order details" and the deep-link table (`/order-confirmation/<id>#t=<token>`), plus NON_FUNCTIONAL "Offline and cache".

Already as the website, so not changed here:

- the email step in "What happens next?";
- the refetch when the app comes to the front (`focusManager` on AppState);
- the refresh when a push is tapped (PushObserver invalidates `my-order`, `order` and `orders`);
- "No orders yet" with Start shopping.

## Changes

### 1. A website order link opens the order (`#t=` read)

**The gap.** The website's guest link `/order-confirmation/<id>#t=<token>` is listed in the spec's deep links: "The guest token is saved on the device, never logged". The app never reads it today. A guest who opens their link (from the website, a message, or Copy link on another phone) gets "Please log in to see this order."

**The change.** A new `app/+native-intent.tsx` exports `redirectSystemPath` from `src/navigation/incomingLink.ts`. Expo Router 58 passes every incoming URL to it, the first one and later ones, fragment included (`getLinkingConfig.js`, `link/linking.js`).

- **Which URLs.** Any URL whose fragment carries a `t` comes back without its fragment, whatever its path. A near miss such as `/Order-Confirmation/1` or `/order-confirmation/1/extra` would otherwise take the token to the not-found screen's params, because the router turns `#…` into a `'#'` route param (`getStateFromPath-forks.js`). So the token never reaches the router's state, a breadcrumb or a log. The token is read with `URLSearchParams(fragment)`, as the website's `guestToken()` does. It is saved only for the order page's own path (`/order-confirmation/<id>` after `https://<host>` or `bdh://`), a real order id, and the website's exact token format `^[A-Za-z0-9_-]{43}$` (`lib/server/backend/guest-token.ts`). Every other URL is returned unchanged.
- **A token from this phone's own checkout is never replaced**, so a crafted link can't take a guest's order away from this phone. A token from an earlier link may be replaced; otherwise a wrong one would stay for good.
- **Not added to the push list.** The new `saveGuestToken(id, token, { push: false })` keeps the token without adding the order to the list that push registration sends. Pushes go to the phone the order was placed on (BUSINESS_RULES).
- **Bounded wait.** The save is awaited for at most 1.5 s, so a slow keystore never holds up the first screen. When it lands, a listener tells an open confirmation screen to read the token again.
- **Never throws.** The Expo docs warn that a throw there can crash the app. A failed save leaves the order page asking to log in, as today.
- **Platform.** `+native-intent` is native only. https links open the app only once `APP_LINKS_HOST` is set (`app.config.ts`). In a development build, check with direct `bdh://order-confirmation/<id>#t=…` links: the dev client's wrapped launch URLs are unwrapped after this function runs.

### 2. The confirmation screen keeps the token per order

**The gap.** Expo Router reuses a confirmation screen already in the cart stack when a link arrives (`NAVIGATE_TO_HREF`, `pop`), and this breaks two cases:

- **The same order:** the screen stays on "Please log in" after the link saved the token.
- **Another order:** the first request uses the previous order's token, and the 404 is cached under the new order's key.

**The change.**

- The token is held as `{ id, token }`. It counts only for the order on screen: `undefined`, so still being read, when the ids differ.
- The read runs again when a link reports a token (a `useSyncExternalStore` on the link listener).
- When the token for the same order changes, the guest query for it (`['order', id, true]`) is removed first, so a cached refusal doesn't stay.

### 3. The status on the confirmation

**The gap.** Spec: confirmation shows "… the delivery choice and the status". The website shows its status pill there; the app shows it only in Order details.

**The change.** The confirmation gets the same pill under "Thank you for your order · Order #id". The status pills get an accessible name, "Order status: Pending", on the confirmation, the details and My orders.

### 4. The address card and instructions, as the website's

**The website** (`client.tsx` "Shipping address" / "Pickup from shop") shows:

- the name in bold;
- the address, for a delivery only, as `address, city zip`;
- for a guest order (`order.guest`): "Phone: …" from the address and "Email: …" when there is one;
- for a customer: "Phone: …" (the account's number, when known) and "Email: …".

**The app today** has one line `name · phone`, then the address joined with ", ", even for a pickup. It never shows the email.

**The change.**

- The same lines as the website. The email line shows only when there is an email, where the website prints an empty "Email:".
- The instructions get their own card, "Your order instructions", as the website's.

### 5. Offline: a customer's confirmation shows from the cache

**The gap.** Spec: "offline, an order opened before shows from the cache with the banner". The confirmation's query `['order', id, guest]` belongs to no saved family. So it is never kept, and offline it shows "You're offline", even right after the order was placed.

**The change.** A customer's confirmation reads its order with `useMyOrder` (`['my-order', id]`, the Order details' query: same endpoint, same type). That query is already saved:

- the 20 newest orders, for 3 days;
- cleared on logout;
- invalidated by a push tap.

A guest's order keeps `useOrder` with its token and stays in memory only: the spec's cache table has no row for a guest's order, which holds their name, phone and address. Recorded for the docs follow-up (A10): a guest's confirmation needs a connection after the app restarts.

### 6. Pull to refresh, and My orders after a new order

**Pull to refresh.** NON_FUNCTIONAL says: "Pull to refresh forces a refetch"; "data refreshes on foreground and pull to refresh only". My orders, Order details and the confirmation get a `RefreshControl` (navy, as Home and Categories). Its spinner shows for a pull only (`usePullToRefresh`), not while the app refetches by itself: coming to the front, a push, or stale data on opening.

- It is attached only while its query is enabled. TanStack's `refetch()` ignores `enabled`, so it would otherwise send a request before the token is read, or while logged out.
- "Show more orders" is disabled while the list refreshes, so it doesn't cancel the refresh.

**After a new order.** Placing a customer's order invalidates My orders (`['orders']`). Then "View my orders" shows the new order, even within a minute of the last load.

### 7. Crash reports

Sentry's URL scrubber also cuts `bdh://…` URLs after their path (`?…`, `#…`), as it already does for https URLs.

## Tests

- **`src/navigation/__tests__/incomingLink.test.ts`:**
  - https and `bdh://` order links: the token is saved (secure-store mock) without joining the push list (`listGuestOrders` stays empty), and the URL comes back without its fragment;
  - an existing different token is kept;
  - other URLs are unchanged;
  - a missing or bad `t`, or a bad id: nothing saved, fragment dropped;
  - a store that throws: the stripped URL still comes back;
  - a store slower than 1.5 s: the URL comes back first, and the listener fires when the save lands;
  - the route file re-exports the function.
- **Confirmation screen:**
  - the status pill and its name;
  - a link arriving while the screen shows "Please log in" for that order shows the order;
  - the screen reused for another order never sends the first order's token (asserted on the request body);
  - a customer's order shows offline from a saved `my-order` copy, through a real dehydrate → serialize → deserialize → hydrate round trip with the app's persist options;
  - pull to refresh sends a second request, and there is no `RefreshControl` while logged out with no token.
- **Order details:**
  - the delivery address card (name, `address, city zip`, "Phone: …", "Email: …");
  - a pickup without the address line;
  - a guest order's phone from the address;
  - the instructions card;
  - pull to refresh.
- **My orders:**
  - pull to refresh refetches;
  - "Show more orders" is disabled while refreshing.
- **Checkout:** a customer's order invalidates `['orders']`.
- **Sentry:** a `bdh://order-confirmation/1#t=…` string is cut.
- **Checks:**
  - `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`;
  - `npm run e2e:api` against the local test stack;
  - gitleaks.

## Review

The independent plan review (2 must-fix, 7 should-fix, nits) is folded in:

- **Token:** a reused screen keeping the wrong token; the website's exact token format; never replacing a token; link tokens kept off the push list; the fragment dropped on every order link; a bounded wait.
- **Payment display:** dropped (see below).
- **Cache:** the offline confirmation through `my-order`, with no new family; a real round trip in the cache test.
- **Screens:** pull to refresh only while enabled; My orders invalidated after an order; the address format; pill names; the scrubber's scheme.

## Code review

The independent code review found no must-fix. Its 2 should-fix and 6 nits are folded in:

- a token kept in near-miss order URLs;
- a wrong link token that could never be replaced;
- the spinner without a pull;
- `removeQueries` now reachable and tested;
- tests that waited one tick;
- the https path read from a query;
- a fallback scrub for a bare `#t=`;
- tests for a customer opening a guest link, for the screen reused by a push (no link), and for no timer left behind.

## Not in this change

- **The payment's status** (the website's payment pill, its "Order awaiting payment" / "Order cancelled" title and line, the paid step, "Pay ₨X now"):
  - the spec has online payment "later, behind `onlinePayments`";
  - it shows `cancelled` as "Payment expired" and the provider's cancelled as "Payment not completed".
  - These are dormant until online payments are switched on, so they come with that work (owner-gated, PayFast).
- **The website's list layout** (date with time, "Phone:" prefix, a static COD pill, `#` + 8 characters): the app's card follows design 22.
- **A "Go to my orders" button on the confirmation's error state:** the spec's states are followed.
- **A list of guest orders:** decided, none (the website has none).
