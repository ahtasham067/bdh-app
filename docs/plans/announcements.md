# A8c: what VoiceOver and TalkBack say

## Context

NON_FUNCTIONAL "Screen readers" asks that "cart changes and form errors are announced" and that "the offline banner is announced once". SCREENS_AND_FLOWS asks that the gallery's counter is "announced as it changes ("Image 2 / 5")". A8a's code review found that an error `Notice` puts `accessibilityRole="alert"` on a View that isn't an accessibility element. The A8b plan review listed the places that should announce and the tests that can go wrong (`docs/plans/test-gaps.md`, "Not in this change").

### What the app does now

- **The alert role says nothing when an element appears.**
  - On iOS (Fabric), `alert` maps to no trait: `accessibilityPropsConversions.h` falls through to none. The old architecture's `RCTViewManager.m` does the same.
  - On Android, it only adds the spoken role "alert" when the element is focused (`ReactAccessibilityDelegate.kt`, `roleDescription`).
  - So every error notice, field error and cart problem that appears is silent until the user finds it.
- **Live regions are Android-only, and only speak changes.**
  - `accessibilityLiveRegion` does nothing on iOS.
  - On Android, a live region speaks when its content changes. A view added already holding its text is a change to its parent, which isn't a live region (AOSP `ViewGroup.notifySubtreeAccessibilityStateChanged`). So it is not reliably spoken. This can't be checked here without a device.
  - The views affected appear with a live region: the field errors of `TextField` and `CityPicker`, the form's offline line, and the order view's "copied" lines.
- **The cart line's stepper has no live region at all.** It is the variant with a text box (`CartLineRow.tsx:93-102` passes `input`), so `Stepper.tsx` draws a TextInput, not the live-region Text. A + or − on a cart line is silent on both platforms.
- **What the app already says itself** (with `announceForAccessibility`):
  - the offline banner, once for all the banners, and only once the splash has gone (`src/offline/reachability.ts`);
  - the wishlist heart's saved, removed and full.
- **Cart changes on iOS:** nothing is said. The product screen's stepper, the card's "2 in cart" and the gallery's counters rely on Android live regions.

### Platform facts (read on 2026-12-27)

- **React Native:** `announceForAccessibilityWithOptions(text, { queue: true })` queues the announcement behind current speech on iOS. The docs say announcements otherwise interrupt, and only iOS takes the options. On Android, the module sends `TYPE_ANNOUNCEMENT` (`AccessibilityInfoModule.kt`), and TalkBack decides what to do with it.
- **Android 16** "deprecates accessibility announcements, characterized by the use of announceForAccessibility or the dispatch of TYPE_ANNOUNCEMENT accessibility events", for all apps. Accessibility services "may choose to ignore" them. The method is not disabled.
  - Google recommends live regions for critical changes, `setError` for errors, and pane titles for new windows.
  - Live regions can't speak an element that appears (above), and React Native has no `setError`.
- **React on Fabric:** a press's state change is rendered in a microtask that the first `setState` queues. The render's passive effects run at the end of that render, because a press is a discrete event (`ReactFabric-prod.js`).

### The decision

- **One helper for both platforms,** `announce()`, which calls `announceForAccessibilityWithOptions(text, { queue: true })`. The banner and the heart move to it.
- **The gallery's counters keep their Android live region.** Only a swipe or Previous and Next change them. The helper says them on iOS only.
- **The steppers and the card's "2 in cart" lose their live region.** Their value also changes without the user asking: after Add to cart resets the quantity, and when the stock caps it. A live region would say those changes too. The app says the new value after the control's own press, on both platforms.
- **The risk is recorded.** If a TalkBack release ignores announcements, what appears is silent on Android again. The release's TalkBack pass checks it (README checklist). The way out is a live region that stays mounted and whose text changes ("Not in this change").

## The rules

1. **What speaks:**
   - errors speak by default: error notices, field errors, refusals;
   - other notices speak only where the table below says so, because they are a change the user caused: a form sent, a price changed, an order not confirmed.

   This follows the website: its error notices have the alert role, and the others have the status role, which says nothing about content shown with it.

2. **When:** a message is said when it appears, or when its text changes, while its screen is in view.
3. **Not said:**
   - what is already there when the screen first shows;
   - what appears or changes while the screen is hidden: in another tab, or under a pushed screen.

   These are read in place, as the user moves through the screen. This matches the website: its live regions don't speak what is there when the page loads.

4. **Feedback on a press is said on each press,** even with the same text: added to the cart, removed, refused for stock, copied.
5. **A value the user changes with a control** (a stepper, the card's count) is said after that control's own press, or after a typed quantity is committed.
   - It is not said when the value changes for another reason: when it first shows, after Add to cart resets it, or when the stock caps it.
   - A cap after the user's own press is part of that press, so the capped value is said with its message.
6. **The gallery's counters** speak a change of picture. Opening the large view, or the counter first showing, is not a change.
7. **One announcement per press or render:**
   - The messages given during one press, and the render it causes, are joined.
   - Each is said once, and each but the last ends with a full stop.
   - The batch is said two microtasks after its first message. That way a handler's message joins the render it causes, whether it is called before or after the state change.
   - On iOS, each announcement waits for the current speech.
8. **After the splash:** a message given while the splash is up waits. It is said when the splash goes, and only if it is still showing. This is the banner's rule today, now for all messages.
9. **One way per element and platform.** An element the app announces has no live region, so it is never said twice.
10. **Held through a refresh:** the cart's quote-based messages vanish while the quote is being refetched, and come back with it. One that comes back unchanged is not said again. These are the line problems, "One item needs your attention…", the minimum order and the price changes.
    - The cause: `quote` is undefined while the line count differs from the quoted one (`CartScreen.tsx:70`).

## Design

### `src/a11y/announce.ts` (new folder `src/a11y/`, with a README line)

- **`announce(message, stillShowing?)`:**
  - adds the message to the batch;
  - the batch is said two microtasks after its first message (`Promise.then`, not `queueMicrotask`: Jest's modern fake timers fake `queueMicrotask`, not promises);
  - `stillShowing` is checked when the batch is said.
- **`joinSpoken(messages)`:**
  - duplicates dropped;
  - each message but the last gets a full stop if it has no closing punctuation;
  - joined with spaces.
- **The splash gate,** moved here from reachability:
  - before `markScreenReady()`, messages wait;
  - when it runs, those whose `stillShowing()` is false are dropped;
  - `app/_layout.tsx` imports `markScreenReady` from here.
- **`__resetAnnouncementsForTests({ splashGone = true })`:**
  - empties the batch and the waiting list;
  - a batch already on its way is not said;
  - sets the gate.

  `jest.setup.ts` calls it before and after each test, with reachability's `forgetAnnouncement()`.

- **`reachability.announceNotice`** keeps its once-for-all-banners rule. It calls `announce(NOTICE_MESSAGES[notice], () => connectionNotice() === notice)`. Its own `screenReady` and `waiting` go. `__resetReachabilityForTests({ splashGone })` passes `splashGone` on.

### `src/a11y/ScreenScope.tsx`

- **`ScreenScope`** gives what it holds two questions, read when an effect runs. There is no state, so nothing re-renders when they change:
  - **`inView()`:** `navigation.isFocused()`, from `NavigationContext` (imported from `expo-router/react-navigation`). A screen in a tab that isn't shown, or under a pushed screen, is not in view.
  - **`settled()`:** false until the scope's own passive effect has run. Children's effects run before their parent's, so during the screen's first render every child sees false. It must not be a layout effect, which would run before the children's passive effects.
- **Why not expo-router's `useIsFocused`:** it throws outside a navigator, and 18 of the 19 test files that mock `expo-router` don't provide it.
- **`Screen`** wraps its header, banner and body in a `ScreenScope`. Every screen uses `Screen`, the account forms through `AuthScreen`.
- **Outside a scope,** the answer is in view and settled.
  - **Bottom sheets:** on the device, @gorhom's portal draws a sheet's content at the root layout, outside every `ScreenScope`. The root layout is itself a screen of Expo Router's hidden root stack, and is always focused. So a sheet's message is said when it appears. That is right, because a sheet is only open over the screen in view.
  - **In Jest,** the bottom-sheet mock draws sheet content in place, and always. So in screen tests, a sheet's content follows its screen's scope. A test draws sheet content outside any `Screen` to check the device's case.
- **What this relies on:** hidden screens keep running effects. Today `freezeOnBlur` is off, and Expo Router's React `Activity` is opt-in. If hidden screens were frozen, a message that changed while hidden would be said when its screen comes back. That would be noisier, but not wrong.

### The hooks (`src/a11y/useAnnouncement.ts`)

- **`useAnnouncement(message, { key = message, hold = false })`:**
  - says `message` when `key` takes a new value and there is a message, if the scope is settled and in view;
  - otherwise it marks the key as seen, and it is never said later;
  - when the message goes, the next one is said again, unless `hold` was true when it went;
  - it passes a `stillShowing` check for messages held under the splash.
- **`usePressedChange(text)`:** returns `arm()`. A control calls it in its press handler, and its text is said on the next render that changes it, on both platforms.
  - The arming is cleared on that render, or on the next render that doesn't change the text. Every press renders, because it changes the value or shows a refusal. An arming more than 1 s old counts for nothing (as built: see below).
- **`useChangeAnnouncement(text)`:** iOS only, for the gallery's counters, which keep their Android live region.
  - It says a change of text while the element stays shown, and the scope is in view.
  - A first value, or the element showing again, is not a change.
- **`Platform.OS` is read when the hook runs,** so tests can switch it with `jest.replaceProperty(Platform, 'OS', 'android')`.

### `Notice` (`src/components/ui/Notice.tsx`)

- **Text only** (`children` is a string):
  - the notice is one accessible element, with the alert role for errors;
  - its label is left to the platform, which builds it from the visible title and text (no `accessibilityLabel`);
  - its spoken text is `joinSpoken([title, text])`.
- **With controls inside** (Try again, Undo, Review your cart, the options sheet's button):
  - the notice is not accessible, because an accessible element hides its controls from VoiceOver;
  - the container has no role;
  - it speaks only the `announce` text its caller gives.
- **`announce`:**
  - by default, true for an error with text only, false otherwise;
  - `true` says its own text;
  - a string says that text;
  - `false` says nothing.
- **`announceKey`:** the notice is said again when this value changes. The picker uses it for its refusal on each press.
- **`announceHold`:** passed on to the hook (rule 10).

### The audit (`src/test/a11y.ts`)

- **A new rule:** a control inside an accessible element (other than itself) is a problem: "VoiceOver can't reach it".
- **The walk goes past Text ancestors.**
  - On iOS, link and button fragments inside a Text are elements of their own. So a link inside a sentence is fine.
  - The same sentence inside an accessible View is not.
- **The review's probe:** applied to all 807 tests, neither the rule nor its stricter form flags anything today.
- **What it can't see:** the bottom-sheet mock drops the sheet's container. Its default `accessible` is true, which is why `Sheet.tsx` sets it to false.
- The audit runs after every test, so this guards every notice and screen the tests draw.

## Each notice

Errors with text only speak by default. A "said" in the third column means the notice opts in.

| Notice                                                                        | Tone             | Spoken                                                   |
| ----------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------- |
| `LoadError` (`States.tsx:40`), every screen                                   | error            | by default                                               |
| Home: "Couldn't load. Pull to refresh." (`index.tsx:82`)                      | error            | by default                                               |
| Log in: the error (`LoginScreen.tsx:50`)                                      | error            | by default                                               |
| Log in: why the login is asked for (same place)                               | info             | no: the screen's reason, there at its first render       |
| Register, password screens, Delete account: the error                         | error            | by default                                               |
| Password screens: the success (`PasswordScreens.tsx:29`)                      | success          | said: the form's outcome                                 |
| Delete account: account closed (`DeleteAccountScreen.tsx:60`)                 | success          | said: the outcome of Delete account                      |
| Contact: the result (`ContactScreen.tsx:135`)                                 | error or success | error by default; success said                           |
| Notifications: "Only order updates…", "Notifications are off…"                | info, warning    | no: the screen's content                                 |
| Cart: offline, prices checked later (`CartScreen.tsx:176`)                    | info             | no: the banner says the phone is offline                 |
| Cart: the shop is closed (`:178`)                                             | warning          | no: the screen's content                                 |
| Cart: minimum order (`:183`)                                                  | warning          | said, held through the quote (rule 10)                   |
| Cart: some prices have changed (`:188`)                                       | info             | said; it stays through the quote (kept until new notes)  |
| Cart: the quote's error, with Try again (`:193`)                              | error            | said: its message, without "Try again"                   |
| Product list: the category is gone, brands match (`ProductList.tsx:330, 344`) | info             | no: the list's content                                   |
| Checkout: update to order (`CheckoutScreen.tsx:362`)                          | warning          | no: the screen's content; Place order is disabled        |
| Checkout: the order's error, its problems, "Review your cart" (`:364`)        | error            | said: the error and the problems                         |
| Checkout: the shop is closed, minimum order (`:379, 447`)                     | warning, info    | no: the screen's content                                 |
| Checkout: "We couldn't confirm your order…" (`:524`)                          | warning          | said: the outcome of Place order                         |
| Checkout: log in to order (`:552`)                                            | error            | by default                                               |
| Order view: the WhatsApp note, delivery charges (`OrderView.tsx:163, 237`)    | info, warning    | no: the order's content                                  |
| Picker: the colour note (`PurchasePicker.tsx:206`)                            | info             | no: there with the picker                                |
| Picker: refused for stock (`:242`)                                            | error            | by default, on each press: plain text with `announceKey` |
| Options sheet: the load error, with Try again (`OptionsSheet.tsx:64`)         | error            | said: its message                                        |
| Wishlist: removed, with Undo (`WishlistScreen.tsx:104`)                       | info             | no: the removal is said by the press (below)             |
| Wishlist: the error, with Try again (`:114`)                                  | error            | said: its message                                        |

## Everything else that speaks

| Where                                                                  | What is said                               | When                                                        | How                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------- |
| `TextField`, `CityPicker`: the field's error                           | the error                                  | appears or changes                                          | hook; live region removed                                           |
| Checkout: "You can save at most 5 addresses…" (`ShippingCard.tsx:181`) | the text                                   | appears                                                     | hook                                                                |
| Filters: the price problem (`FiltersSheet.tsx:173`)                    | the text                                   | each Apply refused                                          | hook, keyed by the Apply; cleared when the sheet closes             |
| `OfflineFormNote`                                                      | "You're offline. Connect to the internet…" | appears                                                     | hook; live region removed                                           |
| Cart: "One item needs your attention…" (`CartScreen.tsx:263`)          | the text                                   | appears or changes; held                                    | hook                                                                |
| Cart line: its message and problems (`CartLineRow.tsx:113`)            | the text                                   | problems: appear or change, held; a refusal: each time      | hook (a refusal keyed by its change); the alert becomes one element |
| Cart line removed                                                      | "{name} removed from your cart"            | on the press                                                | `announce()`                                                        |
| Steppers: cart line, product screen, options sheet                     | "Quantity 3 pieces" (its label)            | after its own press; a typed value when the cart applies it | `usePressedChange`; the cart's `announce()`; live region removed    |
| Card: Add to cart, or added through the options sheet                  | "{name} added to your cart"                | on the press; as the sheet closes                           | `announce()`                                                        |
| Card: + and − on its count                                             | "2 in cart"                                | after its own press                                         | `usePressedChange`; live region removed                             |
| Card: − to none                                                        | "{name} removed from your cart"            | on the press                                                | `announce()`                                                        |
| Card: refused for stock                                                | the stock message                          | each press                                                  | `announce()`                                                        |
| Product screen: Add to cart                                            | "{name} added to your cart"                | on the press                                                | `announce()` in `usePurchase`, unless the sheet's card says it      |
| Wishlist heart                                                         | saved, removed, full                       | on the press                                                | `announce()`                                                        |
| Wishlist screen: Remove                                                | "{name} removed from your wishlist"        | on the press                                                | `announce()`, the heart's words                                     |
| Order view: Copy                                                       | "Consignment number copied", "Link copied" | each copy                                                   | `announce()` once copied; live regions removed                      |
| The gallery's counter                                                  | "Image 2 / 5"                              | a change of picture                                         | iOS `useChangeAnnouncement`; Android live region kept               |
| The large view's counter                                               | "Image 2 / 5"                              | a change of picture                                         | the same, and its label becomes "Image 2 / 5"                       |
| The offline banner                                                     | as now                                     | as now                                                      | through `announce()`                                                |

**Left as they are:**

- **"Checking prices and stock…"** (cart, checkout): a wait whose outcome is said. Its live region stays, and the TalkBack pass listens for it.
- **A form's error said again after the same mistake:** a second submit that gives the same error at once (`RegisterScreen.tsx:52-56` sets `''`, then the same message, in one render) says nothing. An error that comes back from the server is said again, because it clears while the request is sent. The website behaves the same. Moving the focus to the error is "Not in this change".

## Where the app says more than the website

These are intended, because NON_FUNCTIONAL asks for cart changes to be announced:

- The website says "{name} added to your cart" only after its options dialog. The app also says it for a card's direct Add to cart and for the product screen.
- The website says nothing for a cart line's quantity or removal. The app says both.
- The website's steppers speak each change of value (`aria-live`). The app speaks a change the user makes, not a reset.

## Tests

**`src/a11y/__tests__/announce.test.ts`:**

- two messages from one render make one call, joined, each once, with full stops, `queue: true`;
- a message given before a microtask that gives another, as a handler before its render: one call;
- messages from two renders make two calls;
- before the splash goes: held; said when it goes if still showing, dropped if not;
- the reset: a batch on its way is not said;
- the banner's rule is unchanged (the reachability tests move to the new call).

**`src/a11y/__tests__/useAnnouncement.test.tsx`:**

- inside a scope:
  - nothing at the first render;
  - a message that appears later is said, and so is a change;
  - the same text again is not said, but a new key with the same text is;
  - a message that goes and comes back is said again;
  - with `hold`, one that comes back the same is not said;
- hidden: not said, and not said when the screen comes back into view;
- outside a scope (a sheet on the device): said when it appears;
- `usePressedChange`:
  - said after a press, on iOS and Android;
  - a change without a press (a reset) is not said;
  - a press that changes nothing leaves nothing armed for the next change;
- `useChangeAnnouncement`: iOS only; not at its first value or when it shows again; said on a change.

**With a real navigator** (`expo-router/testing-library`):

- a tab that isn't shown says nothing when its message appears, nor when it is shown again;
- a change while it is shown is said;
- a screen under a pushed screen says nothing.

**`Notice`:**

- text only: one element, the alert role for errors, no label of its own, and its name is the visible title and text;
- with a button: not accessible, and the audit finds the button;
- the defaults per tone;
- `announce` true, a string, `false`; `announceKey`; `announceHold`.

**The audit's new rule:**

- reported: a button inside an accessible View, and a link in a Text inside an accessible View;
- not reported: a link in a Text on its own.

**Each place,** one test per row of both tables, through its screen:

- **Speaks:**
  - **forms and errors:**
    - every error notice;
    - the field errors, the city, the address limit and the price filter;
    - Register with three field errors: one announcement;
  - **Contact:**
    - going offline: the banner and the form's offline line in one announcement;
    - the success said;
  - **Cart:**
    - the quote's error said without "Try again";
    - the line problems, the attention line, the minimum and the price changes;
    - a line removed;
    - a stepper press: "Quantity 3 pieces" on both platforms;
    - a quantity typed and committed;
  - **cart line removed while another line has a problem:** the problem isn't said again when the quote comes back;
  - **card:**
    - added;
    - refused twice, said twice;
    - +: "2 in cart";
    - − to none: removed;
    - added through the options sheet: said once, by the card;
  - **product screen:**
    - added: said once;
    - the quantity after Add to cart, back to its minimum: not said;
    - refused on each press: said on each press;
  - **options sheet:** the load error;
  - **wishlist:**
    - the heart's three messages;
    - Remove;
    - the Undo notice silent;
    - the error;
  - **order view:** two copies, said twice;
  - **gallery:**
    - a swipe says "Image 2 / 5" on iOS, and nothing from the app on Android;
    - opening the large view says nothing;
    - Next says the new counter;
  - **Account:** going offline after the first render: the banner and the error in one announcement;
  - **checkout:** the order's error with its problems; "We couldn't confirm your order".
- **Stays silent:** the notices marked "no", as they appear after the screen's first render: the colour note, an order's notes, notifications off, the category gone.
- **Live regions:**
  - kept on the gallery's two counters;
  - gone from the steppers, the card's count, the field errors, the city, the offline line and the copied lines.

**Mutation checks:**

- the hook's rules: first render, hidden, key, gone and back, hold;
- the batch: the join, once each, two microtasks, the split by render;
- the splash gate and the reset;
- the iOS-only split;
- the pressed change and its clearing;
- the Notice's defaults and its accessible rule;
- the audit's rule;
- each place's message.

**The usual checks:** lint, format, typecheck, Jest three times with the timer check, `api:check`, `shared:check`, `e2e:api`, gitleaks, the attribution check.

## Docs

- **README:** the `src/a11y/` line.
- **README, the VoiceOver and TalkBack checklist,** with what to listen for:
  - a form error;
  - a cart change: stepper, removal, added;
  - the counter;
  - a hidden tab that stays silent;
  - Home failing to load (how many announcements);
  - "Checking prices and stock…" after a quantity change on Android;
  - Add to cart's button reading "Added to cart" while focused;
  - TalkBack still speaking announcements.
- **AUTOPILOT_STATE** after the merge.

## Not in this change

- **Moving focus to the first wrong field on submit.** The errors are said; moving the focus is its own change.
- **Live regions that stay mounted on Android,** in case a TalkBack release ignores announcements (the risk above).
- **`setError` for fields.** React Native has no prop for it.
- **The device checks** (VoiceOver and TalkBack by hand; Maestro): A9 and the release pass.

## As built

What differs from the plan above, and why:

- **`usePressedChange` disarms on the next render, or after 1 s** (`PRESS_WINDOW_MS`), not two
  microtasks after the press. Under the test renderer the press's render comes later than two
  microtasks, so nothing was said; a timestamp works the same on the device and in Jest.
- **`joinSpoken` leaves out a message that is a whole sentence of another one in the same batch.**
  Create account shows the server's refusals on top as one notice and under each field; said both
  ways, each error was heard twice. Now it is said once, as the notice says it.
- **The cart's hold lasts from the change until the next quote**, not only while it is fetched. The
  quote is asked for 250 ms after the cart last changed, and the lines' problems are gone meanwhile
  (`quote` is undefined while the lines differ from the quoted ones). Holding only through the fetch let
  a removal say the other line's unchanged problem again. A test removes a line while another has a
  problem and holds the next quote back; it fails with the old hold.
- **A crash fixed on the way:** the options sheet's load error rendered its message as a bare string
  beside Try again, which React Native refuses ("Text strings must be rendered within a <Text>
  component"). It was on main before this change and showed only when a card's product, listed
  without its sizes, couldn't be loaded. The message is now in a Text, and the new test opens it.
- **The router tests declare their screens** (`<Tabs.Screen name="index" />`): Expo Router 58 draws
  only the screens a layout declares.
- **Not tested in Jest: the sheets drawn by the portal.** On the phone gorhom's portal draws a sheet's
  content at the root layout, outside its screen's scope, so it is always in view; the Jest mock draws
  it in place. The sheets' announcements are tested in place; the device checklist covers the rest.

**Checks:** lint, format, typecheck, Jest three times (84 suites, 894 tests, no warnings), no open
handles in the changed suites, and 27 mutations of the behaviour (each announcement removed, the
default for errors, the join, the sentence rule and the same-words rule, the hold, the press arming,
the refusal keys, the Filters reset, the scope's two getters), all caught. The live API run (e2e:api)
against the local website stack passes.

**After the code review** (an independent read-only review of the whole diff: 1 must-fix, 4
should-fix, 8 nits):

- **Must-fix, fixed:** a single refusal on Create account was said twice. The notice closes it with a
  full stop ("Email has already been taken.") and the field shows it without one. `joinSpoken` now takes
  the same words with or without a closing stop, in any case, as one message. Tests: the join, and a
  single-error Register.
- **A typed quantity is said by the cart, however the editing ends.** Android's back (the keyboard
  hidden) and Proceed to checkout apply a draft without the field's end-of-editing event, so the
  stepper's own arming missed them. The cart says "Quantity 2 pieces" when it applies a typed value that
  went through as typed; the stepper no longer arms on the end of editing. Its text comes from one
  helper, `quantitySpoken`.
- **A refusal is said on each attempt, the same words again too** (rule 4): the cart line's message
  carries the number of the change it refused, and the filters' price problem the number of the Apply.
- **Closing Filters forgets a refused price.** On the phone a sheet's content is drawn again on each
  open, outside any screen's scope, so a problem kept from before was said on opening.
- **Tests made to test what they say:** the cart's refused typed quantity (it typed 0, which is the
  minimum, not a refusal), checkout's second refusal (one tap was made), the "showing again" case of the
  counter hook (now also gone and back in the same element), and the Notice test that unmounted a
  notice before its batch was said.
- **Accepted as they are**, to check on the phones (README checklist):
  - Messages of several elements are joined in one announcement and repeated words are said once (two
    lines with the same problem; rare, as a problem names its product).
  - Values are queued (`queue: true`) like everything else: quick presses on iOS can queue each count
    in turn. Replacing a value with the next would cut off an error being said; the device pass
    decides.
  - The gallery's counter includes the number of pictures: if a refresh changes it, the new counter is
    said without a swipe. It says what the screen now shows.

## Plan review

An independent read-only review checked the first version against the code: 3 must-fix, 11 should-fix and 13 nits. All are folded in above.

- **Must-fix:**
  - Every text-only notice would have spoken. Now only errors speak by default, and each notice has its row.
  - The cart line's stepper has no live region, so the app says it on both platforms.
  - A removal on the wishlist screen would have been said twice. The Undo notice is now silent.
- **Should-fix:**
  - the picker's refusal as plain text;
  - Log in's reason no longer repeated;
  - promises for the batch, and a reset around each test;
  - two microtasks, so a handler's message joins its render;
  - the cart's messages held through the quote;
  - what counts as a change;
  - each copy said;
  - the bottom sheets' case;
  - the address limit;
  - a test for every row, with the live regions asserted;
  - the scope read through getters, not state.
- **Nits:** the iOS reference, the full-stop rule, "Quantity 3 pieces", the banner's call, what TalkBack decides, the audit's walk past Text, `getAllByRole` where a banner and an error show, the Account test going offline after its first render, the TalkBack checklist, where the app says more than the website, and the same error twice.
