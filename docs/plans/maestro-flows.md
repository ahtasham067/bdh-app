# A9: Maestro flows for the main journeys

## Context

TEST_PLAN ("Playwright specs → app acceptance flows" and "Missing tests") asks for Maestro flows that
drive the real app. Today `maestro/` has one: `smoke.yaml`, the app shell, which opens each tab. It has
a development-build twin, `smoke-dev.yaml`, and both share `subflows/tabs.yaml`.

**This machine can't run Maestro.** It has no `adb`, no `maestro`, no `/dev/kvm` for an emulator, and
no phone shows in `adb devices`. Maestro jobs on EAS need a paid plan, and EAS builds aren't started in
this run. So the flows are written and checked statically here, and marked **not run**. The owner runs
them on a phone over Wireless debugging (README "Maestro on the phone, without a cable").

**What I read:** the current Maestro docs (docs.maestro.dev, December 2026). They cover these commands:

- `launchApp` (`clearState`, `stopApp`), `stopApp`, `openLink`;
- `assertVisible` and `assertNotVisible`, with `text`, `id`, `enabled` and `selected`;
- `extendedWaitUntil` (`visible`, `timeout`);
- `tapOn`, `inputText`, `eraseText`, `hideKeyboard`, `back`, `scrollUntilVisible`;
- `setAirplaneMode: enabled|disabled` (Android only; it does nothing on iOS);
- `runFlow` (`file`, `env`, `when` with `platform`, `visible` and `true`), `runScript` (`file`, `env`), `evalScript`;
- `http.post` in scripts (the body is a string, the response has `ok` and `status`);
- `config.yaml` (`flows` globs, `includeTags`, `excludeTags`, `executionOrder`).

On selectors, the docs say:

- `id` matches Android's resource id and iOS's accessibilityIdentifier. In React Native both come from `testID`.
- `text` also matches the Android content description and the iOS accessibility label.
- `text` and `id` are regular expressions.

## The flows

The existing `smoke.yaml` stays as it is: the shell, needing no server, so the EAS workflow can run it.

New flows are tagged `stack`. They need the local website test stack (TEST_PLAN "Test stack and seed
data") and an app build whose `EXPO_PUBLIC_API_BASE_URL` reaches it:

- the emulator reaches it at `http://10.0.2.2:3100`;
- a phone on Wi-Fi reaches it at `http://<computer's LAN IP>:3100`.

Each flow starts from a reset stack and a cleared app. Flows that need airplane mode are also tagged
`android`.

| Flow                    | TEST_PLAN row                             | Steps and checks                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `browse.yaml`           | `storefront`, `smoke` (browse part)       | Home's header; the Categories tab, then Stationery's list with Blue Ball Pen; its product screen (name, price, Add to cart); back; the Search tab: type "pen", the suggestions, then the results list                                                                                                                      |
| `guest-checkout.yaml`   | `smoke` (checkout part), `guest-checkout` | Blue Ball Pen into the cart from its product screen; the Cart tab shows the line and Proceed to checkout; Place order with nothing filled in shows the website's messages; name and phone filled in, Pickup from shop, Place order; "Order confirmed!", the "Keep this page's link…" line and Copy link; no View my orders |
| `cart-count.yaml`       | `catalog-options` (customer part)         | The card's Add to cart, then +: the Cart tab reads 2; the app stopped and launched again (state kept): still 2; the cart shows quantity 2                                                                                                                                                                                  |
| `wishlist.yaml`         | `wishlist` (the app's part)               | A card's heart; the header's wishlist lists the product; its heart takes it off, with Undo; Undo brings it back                                                                                                                                                                                                            |
| `account.yaml`          | `account`, `session` (the app's part)     | Create account with a new email and phone (made unique in the flow); logged in, Account shows the name; Log out; Log in with a wrong password: the website's message; then the right one; Log out                                                                                                                          |
| `deep-links.yaml`       | "Deep links"                              | From a stopped app: `bdh://products/blue-ball-pen` opens the product, `bdh://categories/stationery` the category's list, `bdh://reset-password?token=…` Reset password in the Account tab                                                                                                                                  |
| `offline-browse.yaml`   | "Offline browsing" (Android)              | Home, Stationery and two products online; airplane mode on; the app stopped and launched: the banner "You are offline, showing saved items"; a viewed product opens; General Store, not viewed, says it isn't saved; Add to cart still works; airplane mode off                                                            |
| `offline-checkout.yaml` | "Offline checkout" (Android)              | An item in the cart; airplane mode on: Proceed to checkout disabled, with the cart's offline message; off: the cart checks the prices again and Proceed works; on the checkout screen, airplane mode on: Place order disabled with its message; off                                                                        |

Not in this change, and why:

- **Brands:** the seed has none. A setup call to the control server would be needed, and the stack's
  brand fixtures are its own change.
- **Push:** needs the Expo Push mock and a build with Firebase.
- **The gallery:** needs pictures set through the admin API.
- **PayFast and the parcel:** TEST_PLAN marks them "later".
- **The order link from a guest checkout:** its token stays in the flow's app.
- **The cache limits:** clock and volume set-up.

Each is listed in the README's flow table as "to write".

## Shared pieces

- **`subflows/start.yaml`:**
  - resets the stack with `runScript: ../scripts/reset.js`, which posts `${CONTROL_URL}/reset`. When `CONTROL_URL` is empty it does nothing, so a build against another server can still run the flows that don't change data.
  - then `launchApp` with `clearState: true`;
  - on a development build (`METRO_URL` not empty), opens Metro's link as `smoke-dev.yaml` does;
  - finally it waits for `header-home`.
- **`maestro/scripts/reset.js`:** the control server's reset, failing the flow if it doesn't answer 200.
- **`maestro/config.yaml`:**
  - `flows`: the top-level flows, not `subflows/` or `scripts/`;
  - excludes nothing by default;
  - `executionOrder.continueOnFailure: true`.
- **`scripts/e2e-flows.mjs` (`npm run e2e:flows`):**
  - runs `maestro test maestro/ --include-tags stack`;
  - passes `CONTROL_URL` (default `http://127.0.0.1:4012`) and `METRO_URL` (empty unless `--dev`, then the LAN address, as `e2e-smoke-dev.mjs` does);
  - extra arguments go to Maestro (`--include-tags android`).

  Every env var a flow uses is always defined, so a condition never meets an undefined name.

- **Unique account details** come from `evalScript`: `${output.stamp = String(Date.now()).slice(-7)}`, giving a phone `0300${stamp}` and an email `maestro+${stamp}@example.com`.
- **No test login or password in the repository.** `account.yaml` registers its own account. The seeded
  customers' passwords stay in the website's `scripts/dev/accounts.ts`.

## The static check (Jest, `src/test/__tests__/maestroFlows.test.ts`)

Maestro can't run here, so a test checks what can be checked without a device:

1. Every file under `maestro/` parses as YAML.
2. Every flow but `config.yaml` names `appId: pk.bdh.app`, the app's Android package and iOS bundle id
   from `app.config.ts`.
3. Every top-level flow has tags, from a known set: `smoke`, `smoke-dev`, `stack`, `android`.
4. Every `runFlow` and `runScript` file exists.
5. Every `id:` selector that isn't a pattern is a `testID` in `app/` or `src/`, either written out or
   as the fixed start of a template (`product-card-${id}`).
6. Every literal `text:`, `tapOn` or `assertVisible` text appears in `app/` or `src/`, or in the
   test's short list of seeded names (Blue Ball Pen, Stationery, General Store, Red Notebook) and the
   flow's own typed values. A renamed label then fails here, not first on a phone.
7. Every `${NAME}` a flow uses (but `output.*`) is one `scripts/e2e-flows.mjs` passes.
8. `setAirplaneMode` appears only in flows tagged `android`, and each such flow turns it off again.

Mutation checks: rename a testID, a label and a subflow, and drop a tag or the airplane-mode reset.
Each must fail the static check.

## Docs

- **The README's Maestro section:**
  - the flow table: flow, what it checks, tags, and the "not run" status with the reason;
  - how to run it, in order: the stack, a build with the API address, pairing, then `npm run e2e:flows`;
  - the flows still to write.
- **`docs/YOU_MUST_DO.md`:** running the flows on a phone (owner's step).
- **`AUTOPILOT_STATE`:** A8c merged (#16, `acd03c4`), then A9 after the merge.

## Tests and checks

- lint, format check, typecheck, Jest (with the new static check), `api:check` and `shared:check`.
- The mutation checks above.
- Maestro itself: **not run** (no device). The README says so.
