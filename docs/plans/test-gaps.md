# Plan: the rest of the tests TEST_PLAN asks for (A8b)

## Context

A8b is the second half of A8. A8a (#14, merged) covered the screen states and the deep links. This half covers the rest of TEST_PLAN's "Missing tests" rows that the app can check without a device:

- the cache limits at full size;
- five parallel refreshes;
- a picture that fails to load;
- Reduce Motion;
- the tab badge;
- the Jest worker that doesn't exit;
- the error notice's alert, which A8a's code review found.

Each item names its source and what is already tested. The device-only checks are left to A9 and the release pass: Maestro, VoiceOver and TalkBack by hand, and cache sizes on a phone.

## Tests, and the fixes they need

### 1. Cache limits at full size

**Source.** TEST_PLAN "Cache limits": "Seed 100 brands and open 250 products: the persisted cache stays ≤ 5 MB and the oldest products are evicted; after 30 days (clock moved) the cache is wiped". NON_FUNCTIONAL's cache table (`src/offline/cachePolicy.ts`) applies too.

**Tested today.** Unit tests of `prune` and `serializeWithinCap` with small values (`src/offline/__tests__/queryClient.test.ts`).

**New** (a new file, `src/offline/__tests__/cacheAtSize.test.ts`). The tests go through the app's real path:

- `persistQueryClientSave` and `persistQueryClientRestore`, with `persistOptions`, and the `query-cache` store;
- fake timers, since the persister writes 1 s after the last change;
- the clock moved with `jest.setSystemTime`.

The products are realistic: the API's product shape, 5 Cloudinary picture URLs, a 600-character description, sizes and colours.

**The cases:**

- **100 brands and 250 products.** Each product is opened at a different time. The saved text is at most 5 MB, measured with `byteLength`, as the cap does. Exactly the 200 newest products are saved and the 50 oldest are gone. The brand list is whole (100).
- **Products large enough to pass 5 MB together.** Each has a 30 KB description, and 20 lists are saved as well. The saved text is still at most 5 MB:
  - every list is gone before any product;
  - the products that remain are the newest;
  - the brand list and the categories are whole.
- **Restored 29 days later.** The brand list and the products are back. The picture cache is not emptied.
- **Restored 31 days later.** Nothing is restored, the saved text is removed, and the picture cache is emptied (expo-image's `clearDiskCache` and `clearMemoryCache`).

### 2. Five parallel refreshes

**Source.** TEST_PLAN "Token refresh": "Access token expiring in 30 s → refreshed once even with 5 parallel requests; a refresh reused after rotation → logged out cleanly".

**Tested today:**

- 3 callers of `getAccessToken` near expiry (`src/auth/__tests__/session.test.ts`);
- 3 requests refused together that share one refresh (`src/api/__tests__/client.test.ts`);
- a refused refresh with one request.

**New** (in `client.test.ts`, through `authApi` and `call`):

- **Expiring in 30 s.** 5 parallel requests to different customer endpoints make one refresh. All 5 carry the new token, each request is sent once, and the new refresh token is saved.
- **Refused together.** 5 requests are refused together (401) with a token far from expiry. They make one refresh, and each is retried once with the new token.
- **A refresh reused after rotation.** With 5 parallel requests and a token expiring in 30 s, the server refuses the refresh with 401. Then:
  - there is one refresh;
  - the session is cleared and the status is `signedOut`;
  - each of the 5 calls fails once with the 401 error;
  - no request is sent again;
  - the old token isn't sent after the refusal.

### 3. A picture that fails to load

**Source.** TEST_PLAN "Pictures: missing files and old-site": "the placeholder in its slot, no zoom hint, the counter unchanged … no error text, no broken-image icon, no retry loop … and no Sentry event". SCREENS_AND_FLOWS "Product pictures" applies too.

**Tested today:** nothing on `onError`.

**New:**

- **`ProductImage`** (a new `src/components/product/__tests__/ProductImage.test.tsx`), when its photo calls `onError`:
  - the photo goes and the kind's drawing stays, with no error text;
  - `onFailed` is called once;
  - a rerender with the same URL doesn't show that photo again (no retry loop);
  - a new URL is tried;
  - no Sentry call (`@sentry/react-native`'s `captureException` and `captureMessage`, and `reportError`).
- **The gallery** (in `productScreen.test.tsx`):
  - picture 2 of 5 fails, and its slot keeps the placeholder;
  - with it on screen there is no zoom hint, and the counter still reads "2 / 5";
  - going back to picture 1 shows the hint again;
  - the large view shows the placeholder in that picture's place.

### 4. Reduce Motion

**Source.** TEST_PLAN "Pictures: accessibility": "with Reduce Motion the pictures change without sliding". NON_FUNCTIONAL "Motion" applies too.

**Tested today:** nothing.

**The change.** The shared Reanimated mock's `useReducedMotion` becomes a `jest.fn` (off by default), so a test can turn it on.

**New** (in `productScreen.test.tsx`):

- **Off:** the pager keeps the platform's normal deceleration.
- **On:**
  - the pager's `decelerationRate` is `'fast'`;
  - in the large view, Next and Previous replace the picture at once, with no pager and no scrolling.

The zoom's own animations already follow the system setting: Reanimated's `withTiming` defaults to `ReduceMotion.System`. That is recorded here, not tested.

### 5. The tab badge

**Source.** SCREENS_AND_FLOWS "Tabs", the Cart tab's count. NON_FUNCTIONAL "Labels" applies too.

**Tested today:** nothing on the badge.

**New** (in `src/components/__tests__/tabs.test.tsx`, through `renderRouter`):

- **No items:** the tab is labelled "Cart" and has no badge.
- **1 item:** "Cart, 1 item".
- **3 lines totalling 5 units:** "Cart, 5 items", with the badge showing "5". The count is units, not lines (`useCartCount`, as the website's cart count).
- **More than 99:** the badge shows "99+", and the label gives the real count ("Cart, 120 items").
- **An item added while the tabs show:** the badge and the label follow.

### 6. The Jest worker that doesn't exit

**Source.** The full run ends with "A worker process has failed to exit gracefully". `--detectOpenHandles` names 3 timers, all at `src/storage/kv.ts:136`. That is the one-shot retry, after `RETRY_AFTER_START_MS`, of a store that can't open MMKV at start. They come from three tests in `src/storage/__tests__/kv.test.ts` (lines 35, 43 and 61), which run on real timers.

**The fix is in the test file.**

- That file uses fake timers.
- After each test, the pending timers are cleared.
- A new test checks the retry itself. A store that can't open at start tries once more after 2 s, and opens MMKV if Nitro is ready by then, with its memory writes merged in. If Nitro still isn't ready, it stays in memory and doesn't try again on its own.

The app's one-shot retry stays as it is.

**Done when:** the full run prints no "failed to exit" warning.

### 7. The error notice's alert

**Source.**

- NON_FUNCTIONAL "Screen readers": "cart changes and form errors are announced".
- A8a's code review: an error `Notice` puts `accessibilityRole="alert"` on a View that isn't an accessibility element. So VoiceOver ignores the role, and nothing announces the notice.
- The website's notice is `role="alert"`, which screen readers announce when it appears.

**The fix** (`src/components/ui/Notice.tsx`), in the offline banner's way:

- **An error notice with only text** (and an optional title) becomes one accessibility element, with the role `alert` and its text as its label. It is announced with `AccessibilityInfo.announceForAccessibility` when it appears and when its text changes, and not again on a rerender with the same text. This covers:
  - the forms' errors (log in, register, the password screens, deleting the account);
  - every `LoadError`;
  - Home's "Couldn't load. Pull to refresh.".
- **An error notice with links or buttons inside** must keep them separately focusable, so it doesn't become one element:
  - the cart's quote error and the wishlist's both have a "Try again" link;
  - the options sheet's has a Try again button;
  - checkout's has "Back to cart".

  These notices take an `announce` text, which is announced in the same way. The purchase picker's notice holds a text that already has the alert role, and it gets the `announce` text too.

- **Info, success and warning notices** don't change.

**New tests:**

- in a new `src/components/ui/__tests__/Notice.test.tsx`: the alert role and its label, one announcement, a new one for new text, none for an info notice, and the children of a notice with an `announce` text staying separately reachable;
- Home's "nothing loads" test counts one alert by its role, as A8a meant to;
- the login screen's error is announced.

### 8. Mutation checks, then the usual checks

**Mutation checks:** each fix and each tested behaviour is undone or altered in turn, and a test must fail each time.

**Then:**

- lint, format, typecheck;
- the whole Jest run, with no "failed to exit" warning;
- `api:check` and `shared:check`;
- `e2e:api` against the local website test stack;
- gitleaks.

## Not in this change

- **Device-only checks, left to A9 and the release pass:** Maestro; VoiceOver and TalkBack by hand; the picture cache's real size on a phone; the old-site picture URL on a phone.
- **Pictures in other places:** a cart line, a past order and the wishlist's dimmed placeholder. They all use `ProductImage`, so its unit test covers them. Each screen's own placement is already tested.
