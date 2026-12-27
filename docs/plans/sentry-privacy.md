# Sentry privacy after the website's policy (A9b)

## Why

The website's privacy policy (PR #39 in the website repo, live since 28 December 2026) now describes the app's
crash reports:

- a report carries what went wrong, the app's version and the kind of phone;
- email addresses, phone numbers, passwords, login tokens, and the request's contents, headers and query are
  removed;
- a report from the app can carry a random number that Sentry gives that installation, never the name or the
  customer number;
- the app tells Sentry each time it is used whether it crashed, and sends timing data for about 1 in 10 uses;
- Sentry is set not to store the app's IP addresses.

Reading the app's code against those words found three gaps.

1. **Timing data is not scrubbed.** `tracesSampleRate: 0.1` sends transactions, and `beforeSend` never sees
   them (Sentry calls `beforeSendTransaction` for those, which the app doesn't set). Sentry's fetch
   instrumentation (`@sentry/core` 10.75.2, `fetch.js` `getFetchSpanAttributes`) records each request's span
   with:
   - the name `GET https://…/api/products` (no query) and the attributes `url`, `http.url` and `url.full` with
     the query;
   - `http.query` and `http.fragment`.

   With `sendDefaultPii: false`, Sentry only filters query parameters whose names look sensitive
   (`defaultPiiToCollectionOptions`), so `?search=<what the customer typed>` stays. The push token sits in a
   path (`DELETE /api/push/devices/<token>`), so it is in the span's name and URLs.

2. **`scrubUrl` keeps push tokens.** `scrubValue` cleans any `url` key with `scrubUrl`, which cuts the query
   and fragment but not a push token in the path. Sentry's own fetch breadcrumbs carry the full URL under
   `url`.
3. **`setReportedCustomer` is unused** (nothing calls it). The policy now promises that reports never carry
   the customer number, and the file's header comment says the customer is known by the internal id. Both
   must agree with the code.

## Changes

1. **`src/observability/sentry.ts`:**
   - `scrubUrl` also masks push tokens (`withoutPushTokens`), so every `url` value loses them.
   - A new `scrubTransaction(event)`, set as `beforeSendTransaction`. It applies to the transaction what
     `scrubEvent` applies to an error:
     - its name (`transaction`) through `scrubText`;
     - `user`, `request`, `extra`, `contexts` and `breadcrumbs`, as `scrubEvent` does;
     - each span:
       - `description` through `scrubText`;
       - `data`: `http.query` and `http.fragment` dropped, `url`, `http.url` and `url.full` through
         `scrubUrl`, and the rest through `scrubValue`.
     - The SDK's own `trace` context is kept: it holds ids and the operation, not personal data.
   - `scrubEvent` and `scrubTransaction` share their common part.
   - `setReportedCustomer` is removed. The header comment says what a report carries: Sentry's random
     installation id at most (the React Native SDK copies the native user, and the scrubber keeps
     `user.id`), never the customer.
2. **Tests (`src/observability/__tests__/sentry.test.ts`):**
   - a transaction with fetch spans for `?search=pen`, a push token in the path, `#t=<guest token>`, an
     email address in a description and a body in `data`: none survive; the method, status and timing stay;
   - `scrubUrl` masks a push token;
   - `initSentry` passes `beforeSendTransaction` (the Sentry mock records the options);
   - nothing in `app/` or `src/` calls `Sentry.setUser` (a source scan), so the policy's "never your customer
     number" can't drift silently;
   - the existing test's name says "the user id (Sentry's installation id)".
3. **`docs/release/PRIVACY_ANSWERS.md`:**
   - the policy's date (28 December 2026);
   - the Meta section becomes a decision made and done: the website sends Meta nothing for the app's orders
     (`X-App-Platform`), deployed; the "with Meta" lines go;
   - the Sentry row: scrubbed errors and traces, Sentry's random installation id, a session note per use,
     IP addresses not stored (the project setting);
   - App Store: Crash Data and Performance Data **not linked** to the user (no account id; the installation
     id is Sentry's own and never joined to the account). Device ID: not collected (no advertising or vendor
     identifier).
   - Play: "Device or other IDs" also covers Sentry's installation id (Play names the Firebase installation
     id as an example), collected automatically, for Analytics; "Diagnostics" is each use's session note plus
     10% of traces;
   - "what the policy still needs" becomes what the live policy says, with the Pixel on the website pages the
     app opens.
4. **`docs/YOU_MUST_DO.md`:**
   - §1 step 4: turn on "Prevent Storing of IP Addresses" (and the data scrubber) in the `bdh-app` Sentry
     project **before** `EXPO_PUBLIC_SENTRY_DSN` is set: the policy relies on it;
   - §3: the policy item is done (W3); read the live wording before the store forms;
   - a decision: website pages the app opens (help, tracking, the policy, terms) run the website's Meta
     Pixel, and the policy says so. Keep that, or ask for a website change that leaves the Pixel out of
     pages opened from the app. Recommended: keep (they open in the phone's browser, outside the app).
5. **`docs/AUTOPILOT_STATE.md`:** A9 merged (#17 `185d8fb`), W3 merged (website #39 `e5d2f3a`, Deploy
   green), this change's row, and the next action.

## Not changed

- No code IP override: the app's scrubber keeps only `user.id`, guests have no user, and session envelopes
  skip both hooks. Sentry's project setting covers all of them, and it is the owner's launch gate.
- Sessions stay on: the release plan's crash-free gate (99.5%) needs them. The policy says so.
- `tracesSampleRate` stays 0.1.

## Checks

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check`, and
  `npm run shared:check`.
- A mutation check: without `beforeSendTransaction`, or with `scrubUrl` not masking push tokens, the new
  tests fail.
- No device and no DSN here: nothing is sent to Sentry. The scrubbers are tested on event objects shaped like
  the SDK's (`@sentry/core` `fetch.js`).
