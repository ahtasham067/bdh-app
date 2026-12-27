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
     - The SDK's own `trace` context keeps its ids and operation; its `data` is scrubbed (see "Plan review").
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
- Timing data stays at about 1 use in 10 (as a per-launch decision since the plan review, not `tracesSampleRate`).

## Checks

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check`, and
  `npm run shared:check`.
- A mutation check: without `beforeSendTransaction`, or with `scrubUrl` not masking push tokens, the new
  tests fail.
- No device and no DSN here: nothing is sent to Sentry. The scrubbers are tested on event objects shaped like
  the SDK's (`@sentry/core` `fetch.js`).

## Plan review

An independent review (read-only, against the code and the SDK's source in `node_modules`) confirmed the three
gaps. It found 2 must-fix and 5 should-fix items, plus nits. All are folded in below. Where this section and
"Changes" differ, this section wins.

- **Must-fix:**
  - **Touch breadcrumbs carry on-screen text.** `Sentry.wrap` wraps the app in `TouchEventBoundary` with
    `extractTextFromChildren: true` (`touchevents.js` defaults). Each touch records `Touch event within
element: <label>`, and `data.path[].label`. The label is the `sentry-label`, the accessibility label, the
    test id or up to 64 characters of the touched element's text, such as the name on an address card.
    Rage taps (`ui.multiClick`) record the same, plus a `node`. Fix:
    - `Sentry.wrap(component, { touchEventBoundaryProps: { extractTextFromChildren: false } })`;
    - `scrubBreadcrumb` rewrites `touch` and `ui.multiClick` breadcrumbs. The message names only the touched
      component (its name and file, as the SDK writes it without a label). The path keeps each entry's
      `name`, `element` and `file`, without its `label`. A rage tap keeps `clickCount` and `route`, without
      its `node`.
  - **"About 1 in 10 uses" is not what `tracesSampleRate: 0.1` does.** Each screen and the app start begin
    a new trace with its own random draw, so a use with 7 screens sends timing about half the time. Fix:
    the decision is made once per launch: `tracesSampler: () => (traced ? 1 : 0)`, with `traced` drawn when
    Sentry starts. The policy's words then hold.
- **Should-fix:**
  - **Native crashes never pass the JS hooks.** The SDK strips `beforeSend`, `beforeSendTransaction` and
    `beforeBreadcrumb` before starting the native SDK. A native crash carries the native scope: the JS
    breadcrumbs (already scrubbed, as they are synced after `beforeBreadcrumb`), native breadcrumbs, tags
    and the installation id. Recorded under "Not changed". The owner's Sentry settings (the data scrubber,
    the default scrubbers, "Prevent Storing of IP Addresses", the additional sensitive fields) are what
    covers them. `docs/YOU_MUST_DO.md` lists all four, as the spec's YOU_MUST_DO §6 does. The comment in
    `sentry.ts` points to the spec's file.
  - **`http.query` and `http.fragment` are dropped everywhere** (in `scrubValue`), not only in span data:
    iOS network breadcrumbs are merged into JS events.
  - **The `trace` context isn't just ids.** `contexts.trace.data` holds the root span's attributes. It goes
    through the same scrubber in errors and transactions.
  - **"Guests have no user" is wrong.** The SDK copies the native user (Sentry's installation id on iOS;
    probably on Android too, unverified here) into every event. The existing test's name changes.
  - **Store forms:**
    - Play's "Device or other IDs" is collected automatically for everyone (Sentry's installation id),
      not only with notifications on;
    - App Store adds "Other Diagnostic Data" (session health, device context), not linked;
    - "Not linked" holds only once the touch labels are gone and nothing calls `setUser`;
    - the reasoning behind "Device ID: not collected" on Apple next to "Device or other IDs" on Play goes
      into the doc;
    - whether to declare Device ID on Apple anyway (not linked) is the owner's call.
- **Nits:**
  - **Trace headers:** `tracePropagationTargets: []`. The website doesn't trace, so no API call needs the
    `sentry-trace` and `baggage` headers.
  - **Tests and checks:**
    - the source scan catches any `setUser(` and an `initialScope`;
    - the new tests cover the touch and rage-tap scrubbing, the per-launch sampler, `http.query` in
      breadcrumbs, `contexts.trace.data`, and that `traceLifecycle` (span streaming) is not set;
    - the mutation check covers the touch scrubbing and the sampler too.
  - **README:**
    - "10% of sessions" (line 609) follows the new sampler;
    - the manual check (line 539) adds: touch your name and address on Order and Account, then read the
      touch breadcrumbs.
  - **YOU_MUST_DO.md:43:** the policy item is done.

## As built

- `src/observability/sentry.ts`:
  - `scrubTransaction` as `beforeSendTransaction` (the transaction's name, its spans' descriptions and data,
    and what it shares with an error);
  - `scrubShared` for what errors and transactions have in common, with the `trace` context's `data`
    scrubbed;
  - `scrubUrl` masks push tokens, and `scrubValue` drops `http.query` and `http.fragment` and cleans `url`,
    `http.url` and `url.full`;
  - touch and rage-tap breadcrumbs keep only the components' names and files (and a rage tap's count and
    route);
  - `tracesSampler: tracesSamplerFor(Math.random() < TRACED_USE_RATE)`, one decision per launch, and
    `tracePropagationTargets: []`;
  - `wrapRoot` passes `touchEventBoundaryProps: { extractTextFromChildren: false }`;
  - `setReportedCustomer` is gone.
- Tests:
  - `sentry.test.ts`: push tokens in URLs, network breadcrumbs' query keys, touches, rage taps, the trace
    context, and a transaction with fetch spans for a search, a push token and a guest fragment;
  - the new `sentryInit.test.ts`: the options `initSentry` passes, the wrap options, and a source scan
    that fails on any `setUser(` or `initialScope` in `app/` or `src/`.
- Docs:
  - `docs/release/PRIVACY_ANSWERS.md` follows the live policy;
  - `docs/YOU_MUST_DO.md` §1 makes the Sentry settings come before the DSN, and §3 holds the Pixel decision;
  - README (the M6 gaps, the release checklist, the device targets), `STORE_LISTING.md` and
    `RELEASE_PLAN.md` no longer say the Meta decision is open.

## Run (A9b)

- `npm run lint`, `format:check`, `typecheck`, `api:check` ("src/api/schema.d.ts matches
  openapi/openapi.yaml") and `shared:check` ("60 vendored files match their source"): pass.
- `npm test`: 86 suites, 925 tests, pass.
- Mutation check, 8 mutations, all caught:
  - no `beforeSendTransaction`;
  - `scrubUrl` keeping push tokens;
  - touch labels kept;
  - per-trace sampling (`tracesSampleRate`);
  - query keys kept;
  - text extraction on;
  - the trace context's data unscrubbed;
  - span data unscrubbed.
- Not run: nothing is sent to Sentry here (no DSN, no device).

## After the code review

An independent review of the diff found no must-fix items, 3 should-fix items and nits. All are fixed.

- **Should-fix:**
  - **In-app browser.** The app opens website pages with `WebBrowser.openBrowserAsync`, an in-app browser
    (Safari's or Chrome's view over the app), not "outside the app". `docs/YOU_MUST_DO.md` now gives three
    options for the Pixel there (keep, open in the browser app, or a website change) and calls the website
    change the cautious one. `PRIVACY_ANSWERS.md` says "in-app browser".
  - **The sampler test** only checked for 0 or 1. It now draws once at init (0.05 traces, 0.5 doesn't)
    and checks that 50 later calls give the same answer while `Math.random` says the opposite. A per-trace
    sampler fails it.
  - **Taps are usage data.** Even without labels, a record of taps is close to Apple's "Product
    Interaction" and Play's "App interactions". Taps and rage taps are now dropped (`scrubBreadcrumb`
    returns null, and events lose them too), and the boundary doesn't look for rage taps. The store answers
    explain why "Usage Data" and "App activity" stay "not collected".
- **Nits:**
  - `trace` and `state` left `SDK_CONTEXTS`, so `state` is scrubbed and `trace` has its own handling;
  - `scrubUrl` runs `scrubText`, so an email address or phone number in a path is masked too;
  - the README's device targets say Sentry shows about a tenth of the real traffic;
  - the init test checks that user-interaction tracing and replays are off;
  - the header comment says exactly what is removed, and that names and addresses in free text are not
    detected;
  - the plan's stale lines;
  - the spec's NON_FUNCTIONAL line about the internal id is listed under "Stale in the spec".
- **Left as they are:**
  - the source scan doesn't catch a capture context `{ user: … }` (a broad pattern would match ordinary
    objects; none exists today);
  - iOS native touch breadcrumbs reach native crash reports unscrubbed (sentry-cocoa, low risk with React
    Native views, not verified here; the owner's Sentry scrubbing settings cover them);
  - the envelope header's root span name (route templates only).

## Run (after the code review)

- `npm run lint`, `format:check`, `typecheck`, `api:check` and `shared:check`: pass.
- `npm test`: 86 suites, 927 tests, pass.
- Mutation check, 6 mutations, all caught:
  - a per-trace sampler;
  - taps kept;
  - rage taps detected;
  - `scrubUrl` without `scrubText`;
  - no `beforeSendTransaction`;
  - query keys kept.
