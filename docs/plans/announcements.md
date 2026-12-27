# A8c: what VoiceOver and TalkBack say

## Context

NON_FUNCTIONAL "Screen readers" asks that "cart changes and form errors are announced" and that "the offline banner is announced once". SCREENS_AND_FLOWS asks that the gallery's counter is "announced as it changes ("Image 2 / 5")". A8a's code review found that an error `Notice` puts `accessibilityRole="alert"` on a View that isn't an accessibility element. The A8b plan review listed the places that should announce and the tests that can go wrong (`docs/plans/test-gaps.md`, "Not in this change").

### What the app does now

- **The alert role says nothing when an element appears.**
  - On iOS, `alert` maps to no trait (`RCTViewManager.m`: `@"alert" : @(UIAccessibilityTraitNone)`).
  - On Android, it only adds the spoken role "alert" when the element is focused (`ReactAccessibilityDelegate.kt`, `roleDescription`).
  - So every error notice, field error and cart problem that appears is silent until the user finds it.
- **Live regions are Android-only, and only speak changes.**
  - `accessibilityLiveRegion` does nothing on iOS.
  - On Android, a live region speaks when its content changes. A view added already holding its text is a change to its parent, which isn't a live region (AOSP `ViewGroup.notifySubtreeAccessibilityStateChanged`). So it is not reliably spoken. This can't be checked here without a device.
  - This affects the field errors of `TextField` and `CityPicker`, the form's offline line, and the order view's "copied" lines, which all appear with a live region.
- **What the app already says itself:**
  - the offline banner, once for all the banners, and only once the splash has gone (`src/offline/reachability.ts`);
  - the wishlist heart's saved, removed and full.
- **Cart changes on iOS:** nothing is said. The stepper's value, the card's "2 in cart" and the gallery's counters rely on Android live regions.

### Platform facts (read on 2026-12-27)

- **React Native:** `AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true })` queues the announcement behind current speech on iOS. Android ignores the options: an announcement there interrupts.
- **Android 16** "deprecates accessibility announcements, characterized by the use of announceForAccessibility or the dispatch of TYPE_ANNOUNCEMENT accessibility events", for all apps. Accessibility services "may choose to ignore" them. The method is not disabled.
  - Google recommends live regions for critical changes, `setError` for errors, and pane titles for new windows.
  - Live regions can't speak an element that appears (above), and React Native has no `setError`.

### The decision

- **One helper for both platforms,** `announce()`, which calls `announceForAccessibilityWithOptions(text, { queue: true })`. The banner and the heart already rely on the same call.
- **In-place changes** (the steppers, the card's "2 in cart", the gallery's counters) keep their Android live region. The helper says them on iOS only.
- **The risk is recorded.** If a TalkBack release ignores announcements, what appears is silent on Android again. The release's TalkBack pass checks it (README checklist). The way out is a live region that stays mounted and whose text changes ("Not in this change").

## The rules

1. **Said:** a message is said when it appears, or when its text changes, while its screen is in view.
2. **Not said:**
   - what is already there when the screen first shows;
   - what appears or changes while the screen is hidden: in another tab, or under a pushed screen.

   These are read in place, as the user moves through the screen. This matches the website: its live regions don't speak what is there when the page loads.

3. **Feedback on a press is said on each press,** even with the same text: added to the cart, removed, or refused for stock.
4. **Queued, not cut off:**
   - The messages given during one render are joined into one announcement.
   - Each is said once, and each but the last ends with a full stop.
   - On iOS, each announcement waits for the current speech.
5. **After the splash:** a message given while the splash is up waits. It is said when the splash goes, and only if it is still showing. This is the banner's rule today, now for all messages.
6. **One way per element and platform.** An element the app announces has no live region, so it is never said twice. In-place changes keep their Android live region and are announced on iOS only.

## Design

### `src/a11y/announce.ts` (new folder `src/a11y/`, with a README line)

- `announce(message, stillShowing?)`:
  - adds the message to a batch, which is said on the next microtask;
  - `joinSpoken(messages)`: duplicates dropped, a full stop added where a message has no closing punctuation, then joined with spaces;
  - **the splash gate,** moved here from reachability: before `markScreenReady()`, messages wait. At that point, those whose `stillShowing()` is false are dropped. `app/_layout.tsx` imports `markScreenReady` from here.
- **`reachability.announceNotice`** keeps its once-for-all-banners rule. It calls `announce(NOTICE_MESSAGES[notice], () => connectionNotice() === notice)`. Its own `screenReady` and `waiting` go.

### `src/a11y/ScreenScope.tsx`

- **`ScreenScope`** gives its screen's state to what it holds:
  - **`inView`:** from `NavigationContext` (imported from `expo-router/react-navigation`): `isFocused()`, then its `focus` and `blur` events. A screen in a tab that isn't shown, or under a pushed screen, is not in view.
  - Outside a navigator, `inView` is true. That covers bottom sheets, which render in a portal, and component tests.
  - Not expo-router's `useIsFocused`: it throws outside a navigator, and 19 test files mock `expo-router` without it.
  - **`settled`:** false during the screen's first render, true after.
- **`Screen`** wraps its header, banner and body in a `ScreenScope`. Every screen uses `Screen`, the account forms through `AuthScreen`.
- Outside a scope, the default is in view and settled. A sheet's message is said when it appears.

### The hooks (`src/a11y/useAnnouncement.ts`)

- **`useAnnouncement(message, key = message)`:**
  - says `message` when `key` takes a new value and there is a message, if the scope is settled and in view;
  - otherwise it marks that key as seen, so it is never said later;
  - when the message goes, the next one is said again.
- **`useChangeAnnouncement(message)`:** iOS only. It says a change after the element's first render, while the scope is in view. It is for the elements that keep their Android live region.

### `Notice` (`src/components/ui/Notice.tsx`)

- **Text only** (`children` is a string):
  - the notice is one accessible element, with the alert role for errors;
  - its label is left to the platform, which builds it from the visible title and text (no `accessibilityLabel`);
  - it is announced as `joinSpoken([title, text])`.
- **With controls inside** (Try again, Undo, Review your cart, the options sheet's button):
  - the notice is not accessible, because an accessible element hides its controls from VoiceOver;
  - the container has no role;
  - it is announced only with an `announce` text from the caller.
- **`announce` prop:** a string says that text in place of the notice's own. `false` says nothing, for a caller that announces itself.
- **`announceKey` prop:** the notice is said again when this value changes (the picker's refusal on each press).

### The audit (`src/test/a11y.ts`)

- **A new rule:** a control inside an accessible element (other than itself) is a problem: "VoiceOver can't reach it".
- A link inside a sentence is not checked, because its ancestor is a Text and the link is still reachable (the links rotor, TalkBack's links menu).
- The audit runs after every test, so this guards every notice and screen the tests draw.

### Each place

| Where                                                              | What is said                               | When                           | How                                           |
| ------------------------------------------------------------------ | ------------------------------------------ | ------------------------------ | --------------------------------------------- |
| `LoadError` (every screen; Home's two lists; Account offline)      | its message                                | appears                        | Notice                                        |
| Home: "Couldn't load. Pull to refresh."                            | the text                                   | appears                        | Notice                                        |
| Log in, Register, the password screens, Delete account: form error | the text                                   | appears or changes             | Notice                                        |
| Contact: the result (sent, or the error)                           | the text                                   | appears                        | Notice                                        |
| Checkout: "update to order", "log in to order"                     | the text                                   | appears                        | Notice                                        |
| Checkout: the order's error, its problems and "Review your cart"   | the error and the problems                 | appears                        | Notice, `announce`                            |
| `TextField`, `CityPicker`: the field's error                       | the error                                  | appears or changes             | hook; live region removed                     |
| Filters: the price problem                                         | the text                                   | appears or changes             | hook                                          |
| `OfflineFormNote`                                                  | "You're offline. Connect to the internet…" | appears                        | hook; live region removed                     |
| Cart: the quote's error (Try again)                                | the message                                | appears                        | Notice, `announce`                            |
| Cart: offline, shop closed, minimum order, prices changed          | the title and the text                     | appears or changes             | Notice                                        |
| Cart: "One item needs your attention…"                             | the text                                   | appears or changes             | hook                                          |
| Cart line: its message and problems                                | the text                                   | appears or changes             | hook; the line's alert becomes one element    |
| Cart line removed                                                  | "{name} removed from your cart"            | on the press                   | `announce()`                                  |
| A stepper's value (cart line, product, options sheet)              | "Quantity 3"                               | changes                        | iOS hook; Android live region kept            |
| Card: Add to cart, or added through the options sheet              | "{name} added to your cart"                | on the press; the sheet closes | `announce()`                                  |
| Card: + and − on its stepper                                       | "2 in cart"                                | changes                        | iOS hook; Android live region kept            |
| Card: − to none                                                    | "{name} removed from your cart"            | on the press                   | `announce()`                                  |
| Card: refused for stock                                            | the stock message                          | each press                     | `announce()`                                  |
| Product screen: Add to cart                                        | "{name} added to your cart"                | on the press                   | `announce()`, unless the sheet's card says it |
| Product screen: refused for stock                                  | the message                                | each press                     | Notice, `announceKey`                         |
| Options sheet: the load error (Try again)                          | the message                                | appears                        | Notice, `announce`                            |
| Wishlist heart                                                     | saved, removed, full                       | on the press                   | `announce()` (was AccessibilityInfo directly) |
| Wishlist: removed, with Undo                                       | "Removed “{name}” from your wishlist."     | appears                        | Notice, `announce`                            |
| Wishlist: the error (Try again)                                    | the message                                | appears                        | Notice, `announce`                            |
| Order view: "Consignment number copied", "Link copied"             | the text                                   | appears                        | hook; live region removed                     |
| The gallery's counter                                              | "Image 2 / 5"                              | changes                        | iOS hook; Android live region kept            |
| The large view's counter                                           | "Image 2 / 5"                              | changes                        | iOS hook; its label becomes "Image 2 / 5"     |
| The offline banner                                                 | as now                                     | as now                         | through `announce()`                          |

**Left as they are:**

- **"Checking prices and stock…"** (cart, checkout): a wait whose outcome is announced. Its live region stays.
- **The notices of the options sheet's and the product screen's picker** that show with the picker (the colour note): they are there when the picker first shows.

## Tests

**`src/a11y/__tests__/announce.test.ts`:**

- two messages in one render make one call, joined, each once, with full stops, `queue: true`;
- messages from two renders make two calls;
- before the splash goes: held; said when it goes if still showing, dropped if not;
- the banner's rule is unchanged (the reachability tests move to the new call).

**`src/a11y/__tests__/useAnnouncement.test.tsx`:**

- inside a scope:
  - nothing at the first render;
  - a message that appears later is said;
  - a change is said;
  - the same text again is not said;
  - a new key with the same text is said;
  - a message that goes and comes back is said again;
- hidden (blur): not said, and not said when the screen comes back into view;
- outside a scope (a sheet): said when it appears;
- `useChangeAnnouncement`: iOS only, never at its first render, said on a change.

**With a real navigator** (`expo-router/testing-library`): a tab that isn't shown says nothing when its error appears, and says nothing when it is shown again. A change while it is shown is said.

**`Notice`:**

- text only: one element, alert role for errors, no label of its own, and its name is the visible title and text;
- with a button: not accessible, and the audit finds the button;
- `announce` text, `announce={false}`, `announceKey`.

**The audit's new rule:** a button inside an accessible View is reported. A link inside a Text is not.

**On the screens:**

- **forms:**
  - Log in: its error said once;
  - a field's error said on submit;
  - Register with three field errors: one announcement of the three;
- **Contact:**
  - going offline: the banner and the form's offline line in one announcement;
  - the sent result said;
- **Cart:**
  - the quote's error said without "Try again";
  - a line removed;
  - a stepper change: "Quantity 3" on iOS, nothing from the app on Android (its live region);
  - prices changed;
- **card:**
  - added;
  - refused twice, said twice;
  - − to none: removed;
  - - on iOS: "2 in cart";
  - added through the options sheet: said once, by the card;
- **product screen:**
  - added: said once;
  - refused on each press: said on each press;
- **gallery:** a swipe says "Image 2 / 5" on iOS; nothing from the app on Android;
- **order view:** a copy is said;
- **Account:** offline with nothing saved: the banner and the error in one announcement.

**Mutation checks:**

- the hook's rules (first render, hidden, key, gone and back);
- the batch (join, once each, the split by render);
- the splash gate;
- the iOS-only split;
- the Notice's accessible rule;
- the audit's rule;
- each place's message.

**The usual checks:** lint, format, typecheck, Jest three times with the timer check, `api:check`, `shared:check`, `e2e:api`, gitleaks, the attribution check.

## Docs

- **README:**
  - the `src/a11y/` line;
  - the VoiceOver and TalkBack checklist, with what to listen for: a form error, a cart change, the counter, a hidden tab that stays silent, and TalkBack still speaking announcements.
- **AUTOPILOT_STATE** after the merge.

## Not in this change

- **Moving focus to the first wrong field on submit.** The errors are said; moving the focus is its own change.
- **Live regions that stay mounted on Android,** in case a TalkBack release ignores announcements (the risk above).
- **`setError` for fields.** React Native has no prop for it.
- **The device checks** (VoiceOver and TalkBack by hand; Maestro): A9 and the release pass.
