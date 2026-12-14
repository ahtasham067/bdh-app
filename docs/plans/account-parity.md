# Plan: account as the spec has it (A6)

## Context

The parity backlog's account gaps, checked against the spec (FEATURES, SCREENS_AND_FLOWS "Account" and "Every form that sends") and the website's `main` `0edb15e`.

## Changes

### 1. Notifications only while the server sends pushes

**The gap.** FEATURES: "Push notifications: `GET /api/app/config` → `flags.push` … [off:] No permission prompt, no notification settings". The notification settings row "Exists … while `flags.push`". API_CONTRACT: "`flags.push: false`: the app then doesn't ask for the permission". Today Account shows **Notifications**, logged in and logged out, even when the server says pushes are off (`EXPO_ACCESS_TOKEN` unset). Its switch can then ask for the permission.

**The change.** A new `usePushOffered()` (`src/update/appConfig.ts`) gives the server's `flags.push`, and keeps its last answer on the phone (`appStore`, not a secret, like `push.enabled`). So Account and Notifications still know it offline, or when the config can't be loaded. It is off until the first answer ever arrives. Account asks for the config itself (10 minutes fresh), as Home and Checkout do.

- **Account** shows the Notifications row, logged in and logged out, only while it is on.
- **The Notifications screen**, opened while it is off (a `bdh://notifications` link), goes back to Account (`router.dismissTo('/account')`, so Account isn't stacked twice) and shows no switch. While the first answer ever is awaited, only its header (with Back) shows.
- The answer is kept by the config query itself, wherever it was asked (Home, Checkout, Account), with the in-memory value winning over a store that opened late.
- **Registration is unchanged.** With the permission already granted, the phone still registers its token (`syncPush`). The website's server stores it whatever the flag (`lib/server/push.ts` gates only sending), so pushes reach it as soon as the owner switches them on. Registration never prompts.
- The explainer keeps its own rule, a fresh `flags.push === true`.

### 2. Every form that sends says it is offline

**The gap.** SCREENS_AND_FLOWS: "Every form that sends (log in, register, forgot and reset password, change password, contact, delete account, checkout): … offline, the button is disabled with 'You're offline. Connect to the internet and try again.'" The app's forms disable the button when offline, but say nothing about why. Checkout already has its own line (the cart's, NON_FUNCTIONAL).

**The change.** A new `OfflineFormNote` (`src/components/ui/States.tsx`):

- it shows the line as the cart and checkout show theirs: the WifiOff icon with small bold text `OFFLINE_NOTHING` ("You're offline. Connect to the internet and try again.");
- it shows only when `useOnline()` is false;
- it goes just above the send button of log in, register, forgot password, reset password, change password, contact (Send message) and delete account.

Reset password once it has succeeded (its button stays, disabled, until Log in opens) and delete account once the account is closed show no note. The note is a polite live region.

### 3. Account's profile when `/api/me` fails

**The gap.** The logged-in Account shows the customer's name and contact details (`GET /api/me`). When that fails, `Profile` renders nothing, with no message and no retry. Offline with nothing loaded, it shows the loading skeleton for good: `me` isn't saved, and a paused query stays pending.

**The change.** In place of the profile card, the compact `LoadError` (message and **Try again**), checked in the order screens' order:

- **Offline, not fetching, nothing loaded:** `OFFLINE_NOTHING`.
- **Failed:** `userMessage(error, { action: 'load your details' })`. A 401 while the session is still signed in means the token refresh couldn't reach the server (`client.ts` keeps the session then). So it reads the "couldn't reach the shop" wording, not "Please log in".
- The rest of Account (rows, Log out) works as before.
- The address stays out of the profile card. FEATURES lists "name, email, phone, address", but design 28, and the website's account menu, show name and contact only. Recorded for the docs follow-up (A10).

## Tests

- **Account:**
  - The Notifications row (logged in and logged out):
    - shows once `flags.push: true` has been served (`findByRole`);
    - is absent after `false` has been served (asserted after the config request has finished, not while loading);
    - is absent with no answer ever;
    - shows offline from the last kept answer.
  - **The profile:**
    - a `/api/me` 500 shows its message and Try again, and Try again loads the profile;
    - a 401 with the session still on shows the "couldn't reach" wording;
    - offline before rendering shows the offline card with no skeleton, and Log out is still there;
    - back online, Try again loads the profile.
- **Notifications screen:** with `flags.push` off it goes back to Account and never asks for the permission.
- **Forms** (log in, register, forgot, reset, change password, contact, delete account): the exact note is absent online, shows offline, and goes away when back online.
- **Existing tests to update:** `auth.test.tsx` (the two that press Notifications) now serve `flags.push: true`.
- **Checks:**
  - `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`;
  - `npm run e2e:api`;
  - gitleaks.

## Review

The independent plan review (no must-fix, 5 should-fix, 4 nits) is folded in:

- `flags.push` is kept on the phone, so an unknown answer doesn't hide a setting that works offline;
- the Notifications screen is gated too;
- the compact offline card, in the order screens' order;
- the 401 wording;
- tests that would have passed without the change;
- the done states named;
- the cart's offline line;
- the profile's address recorded.

## Code review

The independent code review found no must-fix. Its 4 should-fix and the useful nits are folded in:

- `dismissTo` in place of `replace`;
- the header while the first answer is awaited;
- the answer kept wherever the config is asked;
- tests that check an "off" answer is kept and wait for the answer rather than the request;
- the store's merge rule;
- the profile's comment;
- no note after a reset;
- the live region.

## Not in this change

- **A saved-addresses screen:** the website has none, and the spec has none.
- **Deleting an account while logged out:** the spec only allows it while logged in.
