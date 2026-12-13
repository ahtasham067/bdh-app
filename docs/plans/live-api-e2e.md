# Plan: live end-to-end runs of the app's API layer against the website's test stack

## Context

TEST_PLAN asks for contract tests against the test stack ("Contract tests", "Release gate"). The owner also asks for live end-to-end runs of the app's own API layer covering: register, login, catalog, cart, checkout, orders, tracking, change password, account deletion, push device registration, config and update prompts.

Today only `scripts/push-check.mjs` runs against the stack. It uses plain `fetch`, not the app's code, and covers push only. Nothing checks a real answer against `openapi.yaml`.

## Design

**A second Jest configuration.**

- `jest.live.config.js`: jest-expo, the same setup files plus `e2e/live/setup.ts`.
- Tests live in `e2e/live/*.live.test.ts`, run in band, 60 s per test.
- Run it with `npm run e2e:api`. Plain `npm test` ignores `e2e/`.

**Real network inside jest-expo.**

- Expo's runtime replaces `fetch`, `Request`, `Response` and `Headers` with stand-ins: lazy getters, and the stand-in `fetch` never sends anything.
- `e2e/live/environment.js` extends jest-expo's native environment. Before any setup file runs, it keeps Node's own four.
- `e2e/live/setup.ts` puts them back.
- Probed on 13 Dec 2026: with this setup, the app's `fetchSettings()` reads the stack's `/api/settings`. POST and DELETE with bodies are covered by the account and deletion files.
- Everything else stays mocked as in the unit tests: secure store, MMKV, Sentry, notifications.

**The app's own modules make the calls.**

- `src/auth/account.ts` and `session.ts`;
- `src/api/catalog.ts`, `checkout.ts` and `contact.ts`; `src/cart/cart.ts`;
- `src/checkout/placeOrder.ts` (`newAttempt`, `sendAttempt`);
- `src/push/register.ts`;
- `src/update/appConfig.ts`.

The exceptions are tracking (the app opens the website's `/track` page, so the test calls `POST /api/track` the way that page does) and the checks that an ended session or a closed account's token is refused (a plain request with the old token).

**`e2e/live/stack.ts`:**

- The stack must answer `GET /api/health` as "Stationery Store API", and both the API and the control server must be on this computer (127.0.0.1 or localhost); otherwise the run stops with the command that starts the stack. Nothing is ever reset elsewhere.
- `LIVE_API_BASE_URL` and `LIVE_CONTROL_URL` point the run at a stack on other ports (`e2e/live/env.ts`, a setup file that runs before the app reads its settings).
- Each test file starts from the seed: `POST /reset`, then its test cities, then a flat delivery charge (in that order: the reset empties the city list). The last step of the run (`globalTeardown`) resets once more, so no test city or flat charge is left for the website's own flows.
- The reset empties the website's local Supabase, which the stack shares with local development. The README says so.
- Names follow the stack's rules: city names are letters and spaces only, ids letters, digits and dashes. Emails carry a run stamp. Phones are real-looking mobile numbers (`03` and 9 digits), because guest orders, tracking and the guest-order limit read them as Pakistani mobiles.

**Self-contained files, in any order, one at a time.** Jest gives every file its own modules and mocks and may reorder files, so no file depends on another: each registers its own accounts and places its own orders. The configuration runs one file at a time (`maxWorkers: 1`), however Jest is started, since each file resets the stack.

**This computer only.** The restored `fetch` refuses any host but 127.0.0.1 and localhost, so a live test can never reach a real service. The final reset runs only when a file of this run reset the stack (a marker file), with the API still local and answering as the store's.

**Contract check.**

- Every answer from the API is recorded: method, path, status and JSON.
- After each file, each JSON answer is checked against `openapi.yaml` with Ajv (`src/test/contract.ts`). The URL is mapped to its path template. A status whose answer is a shared `$ref` (`components/responses/...`) is resolved and checked too.
- A status, method or path missing from the contract is reported, and so is an answer that isn't JSON where the contract promises JSON (a route gone from the website answers Next's HTML 404).
- `/api/track` isn't in the app's contract (the app opens the website's `/track` page), so it is left out.
- A mismatch found here is the website's to fix (`docs/APP/openapi.yaml`, then a new pin), never silenced in the app.

**Things the stack does after answering.** The WhatsApp confirmation and the order push are sent after the 201, so their mocks are polled until a deadline; "still one message after the replay" waits a fixed settle time. Resend emails go before the answer.

**Rate limits.** The stack scales the per-address limits by 100 and `/reset` empties the counters. The per-account and per-phone limits are not scaled: at most a few failed logins per account, one forgot-password per email, at most 4 guest orders per phone. No test retries on 429.

**Files:**

1. **`catalog.live.test.ts`: config, update prompts, catalog, contact.**
   - `fetchAppConfig` (Jest runs as iOS: the stack's iOS minimum and latest exist; asserted before use), then `updateState` with explicit builds: forced below the minimum, soft below the latest, none at it.
   - Settings, hours, the ordering status; categories, brands (the seed's brands are shown through the control server) and one brand; products by category, brand, sort (products without sizes) and page; by ids, suggestions, by slug, by id, related; an unknown product is a 404; the cities (the test cities the run listed).
   - The contact form: `sendContactMessage`, and the store's email reaches the Resend mock.
2. **`account.live.test.ts`:**
   - register with a fresh email and phone; the session is saved; `fetchMe`;
   - a stale access token is refreshed once with the refresh token (rotated), and the request succeeds;
   - log out: the server ends the session (the old refresh token is refused) and the phone forgets it;
   - log in by email and by phone; a wrong password is a 401 with the website's words;
   - forgot password: the email reaches the Resend mock; its link's token resets the password once (a second use is refused); the new password logs in;
   - change password: a wrong current password is a 401 that keeps the session; then the change, and the new password logs in;
   - saved addresses: save, set the city, list, remove.
3. **`checkout.live.test.ts`:**
   - the cart through the app's own cart module (`addToCart`, `setLineQuantity`, `removeLine`, `readCart`, `orderItem`), then quotes for delivery to a test city (flat charge, not free: the lines stay under the free-delivery amount) and for pickup; a changed price is flagged;
   - the ordering status is open (else the file stops with a clear message);
   - a customer order through `newAttempt` and `sendAttempt`; the same attempt again gives the same order; My orders has 1 order and the WhatsApp mock 1 message;
   - its details; another customer can't open it (404);
   - a guest order, `saveGuestToken`, `fetchGuestOrder`; a wrong token is a 404;
   - a stale delivery charge is refused with a 422, the website's words ("The delivery charge to … is now …") and no code;
   - tracking (`POST /api/track`, as the website's page sends it): the order and its phone give "not booked yet"; a wrong phone is a 404.
4. **`push.live.test.ts`:** the permission granted in the notifications mock and a stand-in token (`EXPO_PUBLIC_PUSH_TEST_TOKEN`); a guest's `syncPush` registers the phone with its guest orders; after login the phone belongs to the customer (`userId`); logging out unsubscribes it.
5. **`deletion.live.test.ts`:** a customer with a registered phone closes the account; the old token is refused; logging in fails; the phone is no longer registered; the same email and phone register again as a new customer.

**Not in CI.** The stack lives in the website's private repository, and CI would need a token to check it out. That is the owner's choice (docs/YOU_MUST_DO.md). The README says how to run it.

## Exit checks

- `npm run e2e:api` is green against a freshly started stack on website `main`.
- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check`.

## Review

An independent review of this plan (19 findings: 2 blockers, 15 should-fix, 2 nits) is folded in above: the permission and stand-in token for push, self-contained files, the `$ref` answers in the contract check, the control server's real shapes (`orders`, `userId`), the reset order and the final reset, mobile-number phones, what tracking can show for an unbooked order, the iOS versions, polling the mocks, the reset token from the email, the rate limits, the stale-charge refusal without a code, keeping the old tokens before deletion, the change-password rules, the loopback guard and port overrides, the cart module, refresh, logout, authorization and contact.

## Code review

An independent review of the code (5 should-fix, 9 nits, all fixed):

- answers that aren't JSON where the contract promises JSON are reported;
- the stale-charge refusal is checked by its words and the absence of a code;
- the brand, category-brand and related checks can fail;
- one file at a time in the configuration itself;
- the final reset only after this run's own reset;
- the app's headers on the few direct requests;
- the contract hook's order documented;
- templates ranked by their fixed segments;
- the closed account's phone checked by its token;
- the refresh counted;
- the brands helper described;
- the plan aligned;
- `<rootDir>` in the unit tests' ignore pattern;
- jest-expo's environment found through its preset;
- `fetch` limited to this computer.
