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
data") and an app build whose API address reaches it.

- **A phone over Wi-Fi:** a development build with Metro. `npm run lan:env` writes the LAN address
  into `.env.local`, and `npm run api:lan` forwards it to the stack, which listens on 127.0.0.1 only.
  `npm run e2e:flows -- --dev` opens the build on Metro. This is the documented way.
- **An emulator:** the `e2e` build profile (`http://10.0.2.2:3100`).

Tags (the runner reads them; Maestro's own tag options aren't relied on):

- `stack`: needs the stack;
- `writes`: changes its data, so it runs only after a reset that answered;
- `cities`: needs the courier's test cities;
- `offline`: turns airplane mode on, Android only. Left out by default: over Wireless debugging airplane
  mode cuts the phone off from Maestro and from Metro. It needs an Android emulator with the
  `e2e` build.

| Flow                     | Tags                  | TEST_PLAN row                              | Steps and checks                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | --------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `browse.yaml`            | stack                 | `storefront`, `smoke` (browse)             | Home's header; Categories, then Stationery's list, scrolled to Blue Ball Pen (lists are newest first); its product screen (name, Add to cart); back; Search (by its tab's id): "pen", the suggestions, then the results                                                                                                                                                                                 |
| `guest-checkout.yaml`    | stack, writes         | `smoke` (checkout), `guest-checkout`       | Blue Ball Pen into the cart from its product screen; the Cart tab "Cart, 1 item"; Proceed to checkout; Place order with nothing filled in: the website's messages; name and phone, pickup (the only choice without cities: its details shown), Place order; the push explainer's Not now if it shows; "Order confirmed!", the link line and Copy link; scrolled to Continue shopping: no View my orders |
| `checkout-delivery.yaml` | stack, writes, cities | `smoke` (COD), `delivery-charges`          | A guest's delivery: a city from the picker, the server's charge on the bill, the address, Cash on delivery, Place order, the confirmation                                                                                                                                                                                                                                                               |
| `account.yaml`           | stack, writes         | `account`, `session` (app part), My orders | Create account with a unique email and phone (fields by testID); logged in, Account shows the name; Log out; Log in with a wrong password: the website's words; the right one; an order with pickup, its confirmation with View my orders; My orders lists it; Log out                                                                                                                                  |
| `cart-count.yaml`        | stack                 | `catalog-options` (customer part)          | The card's Add to cart, then "One more Blue Ball Pen": the Cart tab reads "Cart, 2 items"; the app stopped and launched again (state kept): still 2                                                                                                                                                                                                                                                     |
| `wishlist.yaml`          | stack                 | `wishlist` (app part)                      | A card's heart; the header's wishlist lists the product; its heart takes it off: the "Removed …" notice (Undo, a link inside the text, isn't its own node on Android: tested in Jest)                                                                                                                                                                                                                   |
| `deep-links.yaml`        | stack                 | "Deep links"                               | From a stopped app: `bdh://products/blue-ball-pen` the product; `bdh://products/no-such-product` "Product not found"; `bdh://categories/stationery` the list; `bdh://reset-password?token=…` Reset password in the Account tab. (On a development build a cold start shows Expo's launcher first, so the runner opens Metro first.)                                                                     |
| `offline-browse.yaml`    | stack, offline        | "Offline browsing"                         | Home, Stationery and two products online; airplane mode on; stopped and launched: the banner; a viewed product opens; General Store says it isn't saved; Add to cart works                                                                                                                                                                                                                              |
| `offline-checkout.yaml`  | stack, offline        | "Offline checkout"                         | An item in the cart; airplane mode on: Proceed disabled, with the cart's message; off: the cart checks again (a long wait) and Proceed works; on checkout, airplane mode on: Place order (`place-order`) disabled with its message                                                                                                                                                                      |

Not in this change, and why:

- **Brands:** the seed has none. A setup call to the control server would be needed, and the stack's
  brand fixtures are its own change.
- **Push:** needs the Expo Push mock and a build with Firebase.
- **The gallery:** needs pictures set through the admin API.
- **PayFast and the parcel:** TEST_PLAN marks them "later".
- **The order link from a guest checkout:** its token stays in the flow's app.
- **The cache limits:** clock and volume set-up.

Each is listed in the README's flow table as "to write".

## App changes

- `testID`s for Create account's fields: `register-name`, `register-email`, `register-phone`,
  `register-address`, `register-password` and `register-confirm`. Their visible labels and their
  inputs' labels read the same, and both password placeholders are "••••••••". Log in already has
  `login-id`.
- `place-order` on the offline Place order button too: only one of the two is ever drawn.

## Shared pieces

- **`subflows/start.yaml`:**
  - turns airplane mode off on Android, after an earlier flow failed while it was on;
  - `launchApp` with `clearState`, plus `clearKeychain` on iOS, where secure-store tokens live (on iOS only, through `when: platform`);
  - opens Metro's link on a development build (`METRO_URL` not empty);
  - waits for `header-home`;
  - dismisses the update and day-off dialogs when they show.
- **`subflows/dialogs.yaml`:** "Not now" on the push explainer and the update prompt, "OK" on the day-off dialog, each only `when: visible`.
- **`subflows/online.yaml`:** airplane mode off (Android). The offline flows run it in `onFlowComplete`, which the docs say runs after the flow passes or fails.
- **`maestro/config.yaml`:** `flows`: the top-level flows, not `subflows/`.
- **`scripts/e2e-flows.mjs` (`npm run e2e:flows`):** runs one `maestro test` per flow, so each gets its own set-up from the computer. Before each flow:
  - it posts `/reset` to the control server (`CONTROL_URL`, default `http://127.0.0.1:4012`);
  - for `cities` flows it posts the test cities, and for the others clears them;
  - if the reset doesn't answer, it stops with a message, unless `--no-reset`, which runs only flows not tagged `writes`.

  Other options:
  - `offline` flows are left out unless `--offline`;
  - `--dev` passes `METRO_URL` (the LAN address, as `e2e-smoke-dev.mjs` does);
  - `--flow <name>` runs one flow.

  The docs don't say where Maestro's scripts run, so no flow posts to the computer itself.

- **Variables:** the names flows use are listed once, in `maestro/stack.json` ("env", beside the test cities), read by the runner and
  the static check. The runner always passes each one (empty when unused). A flow tests an optional one
  as `typeof METRO_URL === 'string' && METRO_URL.length > 0`, safe when Maestro is run directly.
- **Unique account details** come from `evalScript`: `${output.stamp = String(Date.now()).slice(-7)}`, giving a phone `0300${stamp}` and an email `maestro${stamp}@example.com`.
- **No test login or password in the repository.** `account.yaml` registers its own account. The seeded
  customers' passwords stay in the website's `scripts/dev/accounts.ts`.
- **Selectors:**
  - testIDs where a text is ambiguous (the Search tab, the register fields, `place-order`);
  - texts copied from the source with their curly apostrophes, and regex characters escaped (`\?`, `\(`, `\+`, `\.`);
  - `hideKeyboard` before buttons under a field.

## The static check (Jest)

A checker module, `src/test/maestro.ts`, returns the problems it finds. A Jest test runs it on
`maestro/`, and unit tests run it on small flows written to a temporary folder, so each mutation (a
renamed testID, a label or a subflow, a missing tag, airplane mode left on) stays a test.

1. Every `*.yaml` file under `maestro/` parses, as all its documents (`parseAllDocuments`).
2. Every flow but `config.yaml` names `appId: pk.bdh.app`, the app's id in `app.config.ts`.
3. **Tags:**
   - every top-level flow has tags, from the known set (`smoke`, `smoke-dev`, `stack`, `writes`, `cities`, `offline`);
   - subflows have none.
4. Every `runFlow` and `runScript` file exists, relative to the file that names it. The check also follows inline `commands` and the hooks.
5. **`id:` selectors:**
   - Every one is a `testID` the app's source gives (not `__tests__`): a written-out string, any string inside a `testID={…}` expression, or a template whose `${…}` parts stand for any text.
   - `tab-…` ids must name a tab of `TabBar.tsx`.
   - A pattern id is checked the same way, as a regular expression.
6. **Texts:**
   - Every text a flow looks for, taps or waits for is checked: in `tapOn`, `assertVisible`, `assertNotVisible`, `extendedWaitUntil`, `scrollUntilVisible` and `when.visible`.
   - Each is compiled as Maestro does, a regular expression for the whole text. It must match a string of the app's source, of `openapi/openapi.yaml`, of the seeded names in the test, or of the flow's own typed values.
   - A source template counts as a pattern itself (its `${…}` parts stand for any text), so "Cart, 2 items" matches `` `${tab.label}, ${cartCount} items` ``.
7. Every upper-case `${NAME}` in a flow is in `maestro/stack.json` "env" (`output.*` and JavaScript names aside).
8. `setAirplaneMode: enabled` appears only in flows tagged `offline`, and each of them runs `subflows/online.yaml` in `onFlowComplete`.

## Docs

- **The README's Maestro section:**
  - the flow table: flow, what it checks, tags, and the "not run" status with the reason;
  - how to run it, in order: the stack, a build with the API address, pairing, then `npm run e2e:flows`;
  - the flows still to write.
- **`docs/YOU_MUST_DO.md`:** running the flows on a phone (owner's step), in order: the stack, `npm run api:lan`, `npm run lan:env`, Metro, pairing, `npm run e2e:flows -- --dev`.
- **`AUTOPILOT_STATE`:** A8c merged (#16, `acd03c4`), then A9 after the merge.

## Plan review

An independent read-only review found 6 must-fix, 8 should-fix and 6 nits; all are folded in above.

- **Must-fix:**
  - airplane mode cuts Wireless debugging and Metro: the offline flows get their own tag, left out by default;
  - the push explainer covers the confirmation: dismissed when it shows;
  - the offline Place order had no testID;
  - the register fields are ambiguous: testIDs;
  - airplane mode could stay on after a failure: `onFlowComplete` and the start subflow;
  - with no reset, a flow could place an order on a real server: `writes` flows need the reset.
- **Should-fix:**
  - how a phone reaches the stack (`api:lan`, `lan:env`, `--dev`);
  - the reset from the computer, not from a flow's script;
  - scrolling to items lower down;
  - selectors that are ambiguous, nested or regex characters;
  - the static check's design (all documents, template patterns, the API's words, identifiers, relative paths, fixture tests);
  - tags read by the runner;
  - the COD delivery and a logged-in order with My orders added;
  - `clearKeychain` on iOS.
- **Nits:**
  - the dialogs;
  - `hideKeyboard` before buttons;
  - a long wait after reconnecting;
  - a development build's cold start;
  - no "+" in the email.

## As built

- **Flows:** the nine of the table, plus four subflows besides `start.yaml`:
  - `metro.yaml`: Metro's link on a development build;
  - `relaunch.yaml`: stopped and opened, data kept;
  - `dialogs.yaml`;
  - `online.yaml`;
  - `cart-blue-ball-pen.yaml`: the product's link, Add to cart, the Cart tab, Proceed enabled.
- **`maestro/stack.json`** holds the variables (`METRO_URL`) and the two test cities.
- **The delivery flow checks the charge:** `₨250`, the flat charge the runner sets (`POST /delivery/flat` with `maestro/stack.json` "deliveryCharge"), as `formatCurrency` writes it.
- **App changes:**
  - testIDs for Create account (`register-*`, `register-submit`), Log in's button (`login-submit`), the checkout's fields (`checkout-name`, `-email`, `-phone`, `-address`) and Search's field (`search-field`);
  - `place-order` on the offline button.
- **Undo isn't tapped in a flow.** It is a link inside the notice's sentence, which Android doesn't give as its own element. Jest covers it.
- **The checker** (`src/test/maestro.ts`) reads the app's source with TypeScript's parser.
  - A template counts as a pattern only when it has 3 letters of its own and starts or ends with text. `${a} and ${b}` matched nearly every sentence at first.
  - A typed value that is only a variable is no pattern. `${output.email}` matched everything at first.
  - Both were found by the mutation run.
- **Its limit:** a text is checked against the whole app, not the screen the flow is on.
- **The runner** was run against a fake `maestro` and a fake control server, and did the following:
  - reset before each flow;
  - cities and the flat charge only for `checkout-delivery`, cities cleared for the others, a reset at the end;
  - offline flows only with `--offline`;
  - `--no-reset` leaves out the flows that change data and refuses one named;
  - unknown options, a missing control server and a missing Maestro each stop it with a message;
  - it exits 1 when a flow fails.

## After the code review

An independent review of the diff found 3 must-fix, 6 should-fix and 6 nits. All are fixed.

- **Must-fix:**
  - **The delivery charge.** Without a flat charge the stack uses the seed's rate card (₨213.44 to the test cities), so the flow's ₨250 would have failed. The runner now posts `/delivery/flat` after the cities, as the live API tests do.
  - **The login error.** The app shows the server's words as a sentence ("…password."), and the flow now looks for that. The check used to accept the API's raw words; it now takes them through the website's `errorMessage`, as the app does, and a test pins the difference.
  - **The wishlist.** Online, a saved product is a list card (`product-row-1`). `wishlist-saved-1` is only the offline row.
- **Should-fix:**
  - **Runner safety:** the control server must be local, and the app's API must be the stack on this computer (its health check answers; on a development build `.env.local`'s address is this computer's LAN address).
  - `--flow browse.yaml` and `--flow maestro/browse.yaml` work; `--flow` without a name stops.
  - `maestro/config.yaml` leaves out `smoke-dev`, which needs Metro's address.
  - The development build's link adds Expo's automation parameters (`__expo_disable_onboarding=1`, `__expo_disable_fab=1`, `__expo_disable_auto_launch=1`, from the development-workflows docs).
  - Variables are passed only when set; the flows test them with `typeof`.
  - Search's results scroll to Blue Ball Pen, the 4th "pen".
- **Nits:**
  - Airplane mode is turned off only by the offline flows (`onFlowStart` and `onFlowComplete`), not at every start.
  - The variable rule skips `output.X` and `JSON`.
  - A flow's text is compiled without the `u` flag, as Java accepts `\#`.
  - The offline flows are documented for an emulator only.
  - The plan says `.env.local`.
  - A set-up failure mid-run prints the results so far.

## Tests and checks

- lint, format check, typecheck, Jest (with the new static check), `api:check` and `shared:check`.
- The mutation checks above.
- Maestro itself: **not run** (no device). The README says so.

**Run (A9, after the code review):**

- lint, format check, typecheck, `api:check` and `shared:check` all pass.
- Jest: 85 suites, 914 tests, 0 console warnings or errors.
- **Mutations** on the real flows and source: 20 run, 16 caught.
  - **Caught:**
    - a renamed testID (register, checkout phone);
    - a renamed tab;
    - Order confirmed!, the offline message, the wishlist count, Copy link and Product not found;
    - the server's words shown without their period;
    - another delivery charge;
    - a missing tag, subflow or `onFlowComplete`;
    - a wrong app id;
    - an unknown variable;
    - airplane mode turned on in a subflow.
  - **The 4 missed** are things the app has elsewhere too:
    - the stepper's "One more …";
    - a second Continue shopping;
    - three "Order #…" labels;
    - `wishlist-saved-x`, which the template `wishlist-saved-${id}` gives for any id.
  - Which screen shows an element, and when, is left to the first run on a phone; the review found the wishlist's case by reading the code.
  - Each mutation of the static check also has a fixture test.
- **The runner** was run again against a fake `maestro`, a fake control server and a fake health check:
  - the set-up calls in order;
  - no empty `-e`;
  - refused a remote `CONTROL_URL`, a stack that doesn't answer, and `--dev` with `.env.local` naming an address where nothing answers;
  - `--flow maestro/browse.yaml` worked, and `--flow` alone stopped.
- Maestro: **not run** (no device or emulator).
