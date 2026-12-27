# Plan: the rest of the tests TEST_PLAN asks for (A8b)

## Context

A8b is the second half of A8. A8a (#14, merged) covered the screen states and the deep links. This half covers the rest of TEST_PLAN's "Missing tests" rows that the app can check without a device:

- the cache limits at full size;
- five parallel refreshes;
- a picture that fails to load;
- Reduce Motion;
- the tab badge;
- the Jest workers that don't exit.

The tests found some gaps in the app, and this change fixes them too:

- keep times applied when the cache is read back;
- a product's related list saved and dropped with it;
- the 5 MB cap without encoding the whole cache once per query;
- the gallery remembering its failed pictures;
- the large view's own picture failing.

The error notice's alert, which A8a's code review found, is no longer part of A8b. The plan review showed it is an app-wide accessibility change, so it gets its own change, A8c (see "Not in this change").

Each item names its source and what is already tested. The device-only checks are left to A9 and the release pass: Maestro, VoiceOver and TalkBack by hand, and cache sizes on a phone.

## Tests, and the fixes they need

### 1. Cache limits at full size

**Source.** TEST_PLAN "Cache limits": "Seed 100 brands and open 250 products: the persisted cache stays ≤ 5 MB and the oldest products are evicted; after 30 days (clock moved) the cache is wiped". NON_FUNCTIONAL's cache table (`src/offline/cachePolicy.ts`) applies too.

**Tested today.** Unit tests of `prune` and `serializeWithinCap` with small values (`src/offline/__tests__/queryClient.test.ts`).

**How the saved cache works.** These facts, checked by the plan review, shape the tests:

- **When it writes.** The persister (`@tanstack/query-sync-storage-persister`) uses a trailing throttle. It writes 1 s after the first unsaved change, with the latest snapshot. Its throttle state lives in the module's one `persister`. So if a test clears its pending timer, nothing is written again in that file. Write errors are swallowed.
- **Reading it back.** `persistQueryClientRestore` checks only the saved timestamp (30 days) and the buster (`CACHE_SCHEMA_VERSION`). `hydrate` has no age check, and `prune` runs only when the cache is written. So today a cache left unused for 29 days comes back whole: products kept "7 days" and featured kept "3 days" alike.
- **Where it is stored.** The `query-cache` store is private to `queryClient.ts`. A second `createStore('query-cache')` in a test sees nothing, because the MMKV stand-in in `jest.setup.ts` makes a new map for each instance. The tests read the text from the store itself, through a mock of `createStore` that records the stores it makes. Reading it through `persister.restoreClient()` would prune it again.
- **What is cleared.** `clearPictureCache` empties expo-image's disk cache only. Its memory cache is empty at launch anyway.
- **The sizes.** A realistic product is about 3 KB: the API's shape, 5 Cloudinary URLs, a 600-character description, 3 sizes and 5 colours. So 250 of them save about 690 KB, and the 200-product cap evicts, not the 5 MB cap. With an 8-card related list for each product, the total is about 2 MB.
- **Related lists.** They aren't tied to their product today:
  - the size cap evicts products while their related lists stay, because `EVICTION_ORDER` puts `related` after `product`;
  - the table says "Related products … with its product".
- **The cost of the cap.** At the cap, `serializeWithinCap` encodes the whole cache again after each query it removes. A write of 200 products with 30 KB descriptions and 20 lists took 3.5 s on this machine (48 removals). On a phone that time is spent on the JS thread.

**Fixes** (`src/offline/cachePolicy.ts`, `src/offline/queryClient.ts`):

- **Keep times when the cache is read back.** `deserializeCache` passes the saved queries through `prune` at the current time. A query older than its family's keep time is then not restored, as the table says.
- **Related lists with their product.**
  - `prune` keeps a product's related list (`['related', id]`) only while it keeps that product (`['product', slug]`, whose data carries the `id`).
  - When the 5 MB cap removes a product, its related list goes with it.
- **The cap without re-encoding.** `serializeWithinCap` measures each query once, then works out the size of the text as queries leave:
  - the size is the empty cache, plus each query, plus one comma between two;
  - it encodes the result once, and checks that result's real size;
  - if the check fails, which should never happen, each later step is measured the same way.
- **Related products offline.** With keep times applied on reading, a product viewed 3 to 7 days ago comes back without its related list. Opened offline, its related section is left out, rather than skeleton cards that wait for the connection. The section comes back with the connection.

**New tests** (a new file, `src/offline/__tests__/cacheAtSize.test.ts`). They go through the app's real path:

- `persistQueryClientSave` and `persistQueryClientRestore` with the app's `persistOptions`;
- a client from `createQueryClient`;
- fake timers, with `await jest.advanceTimersByTimeAsync(1000)` after each save, and the file's timers never cleared;
- the clock moved with `jest.setSystemTime`;
- `client.clear()` at the end of each test.

Products are opened one minute apart, so all of them are within their keep time and only the caps decide.

**The cases:**

- **100 brands and 250 products, each with its related list.**
  - The saved text is at most 5 MB, measured with `byteLength`, as the cap does.
  - Exactly the 200 newest products are saved, with their 200 related lists; the 50 oldest and their lists are gone.
  - The brand list is whole (100).
- **Products large enough to pass 5 MB together.** Each has a 30 KB description and its related list, and 20 lists are saved as well. Then:
  - the saved text is still at most 5 MB;
  - every list is gone before any product;
  - each product that goes takes its related list with it, and the products that stay are the newest;
  - the brand list and the categories are whole;
  - the whole cache is encoded at most twice while it is written (a spy on `JSON.stringify` counts the calls given the whole cache).
- **The same result as before.** The new `serializeWithinCap` gives the same text as the one-query-at-a-time loop, across a sweep of caps. That loop stays in the test as the reference.
- **Read back 6 days later.** The 7-day families are back: the categories, the brands, the brand and the products. The 3-day families are gone: featured, the lists, the related lists, the settings, the store hours and the orders. The saved text stays, and the picture cache isn't emptied.
- **Read back 29 days later.** Nothing is restored. The saved text stays until the next write, and the picture cache isn't emptied.
- **Read back 31 days later.** Nothing is restored, the saved text is removed, and the picture cache is emptied (`Image.clearDiskCache`, once).
- **Saved by another cache schema** (the buster). Nothing is restored, the text is removed, and the picture cache is emptied.

### 2. Five parallel refreshes

**Source.** TEST_PLAN "Token refresh": "Access token expiring in 30 s → refreshed once even with 5 parallel requests; a refresh reused after rotation → logged out cleanly".

**Tested today:**

- 3 callers of `getAccessToken` near expiry (`src/auth/__tests__/session.test.ts`);
- 3 requests refused together that share one refresh (`src/api/__tests__/client.test.ts`);
- a refused refresh with one request.

**A trap.** `saveSession` takes the expiry from a JWT's own lifetime and ignores `expiresAt`, and the test file's `jwt()` makes 1-hour tokens. So "expiring in 30 s" uses a token that isn't a JWT, with `expiresAt`.

**New** (in `client.test.ts`, through `authApi` and `call`):

- **Expiring in 30 s.** 5 parallel requests to different customer endpoints make one refresh before any of them is sent. All 5 carry the new token, each request is sent once, and the new refresh token is saved.
- **Refused while the refresh runs, and after it.** 5 requests are refused (401) with a token far from expiry. Two of the refusals come back at once, and the other three only after a request has gone out with the new token. Then:
  - there is one refresh: the late three take the token the first refresh saved, so the rotated refresh token is never used twice (`refreshSession`'s stale-token check);
  - each request is sent once more, with the new token.
- **A refresh token reused after rotation.** This is the real case: a refresh whose answer was lost, so the server has rotated the refresh token but the phone still has the old one.
  - **The answer is lost.** 5 parallel requests try one refresh, and the connection drops. The session is kept, and the 5 are sent with the old token.
  - **The old refresh token is refused.** The next 5 requests make one refresh with the old refresh token, and the server refuses it (401). Then:
    - the session is cleared and the status is `signedOut`;
    - `watchSession` forgets the profile, the addresses and the orders, and the catalog stays;
    - each of the 5 is sent once with no token, and fails with the API's 401;
    - nothing is sent again.

### 3. A picture that fails to load

**Source.** TEST_PLAN "Pictures: missing files and old-site": "the placeholder in its slot, no zoom hint, the counter unchanged … no error text, no broken-image icon, no retry loop (one request per screen visit in the network log) and no Sentry event". SCREENS_AND_FLOWS "Product pictures" applies too: the large view shows the placeholder for it, and picture states are the same everywhere.

**Tested today:** nothing on `onError`.

**Gaps the plan review found:**

- **Remounts.** The pager is virtualised (`windowSize` 3). After a swipe to picture 5, picture 2's cell is unmounted, and its `ProductImage` loses the failure it remembered. Back on picture 2, the same URL is asked for again. On iOS, expo-image loads with `.retryFailed`.
- **The large view.** Its own picture is a different size (1280 px) and has no `onError`. So the placeholder shows there only if the pager's copy failed first. A picture the pager never drew, or a large copy that isn't saved offline, leaves an empty frame.

**Fixes** (`src/components/product/Gallery.tsx`):

- **The gallery remembers its failed pictures by their address.** A failed picture's slot gets `image={null}`, so a remounted cell shows the placeholder without asking again. Kept by address, a failure stays with its picture when a refresh brings the pictures in another order (a new cover) or one fewer.
- **The large view's picture shows the placeholder when it fails, and is remembered too.** Its failure doesn't mark the pager's slot: the pager's own copy may still be there (offline, the smaller copy can be saved while the large one isn't).
- **No fetching ahead of a failed picture.** The next picture is prefetched once one has loaded, but not once it has failed.

**New tests:**

- **`ProductImage`** (a new `src/components/product/__tests__/ProductImage.test.tsx`), when its photo calls `onError`:
  - the photo goes and the kind's drawing stays, with no error text;
  - `onFailed` is called once;
  - a rerender with the same URL doesn't show that photo again;
  - a new URL is tried;
  - a dimmed well keeps its dimmed drawing.

  There is also no Sentry call (`captureException`, `captureMessage`). `ProductImage` reports nothing today, so this guards against a report being added in its `onError`.

- **The gallery** (in `productScreen.test.tsx`):
  - picture 2 of 5 fails, and its slot keeps the placeholder;
  - with it on screen there is no zoom hint, and the counter still reads "2 / 5";
  - back on picture 1, the hint is there again;
  - the large view shows the placeholder in picture 2's place;
  - a swipe to picture 5 and back: picture 2 isn't asked for again;
  - the large copy of a picture the pager never drew (Previous from 1 to 5) fails: the large view shows the placeholder, it isn't asked for again (another picture and back, or the large view opened again), and the pager's slot isn't marked;
  - a new cover, then a picture deleted: a failure stays with its picture, not its place;
  - the next picture isn't fetched ahead once it has failed;
  - no Sentry call.

**Test mechanics:**

- The gallery's photos have no testID, so the tests find expo-image's views by type.
- After the well's layout only the first cell is drawn. More appear after the pager's own `layout` and `contentSizeChange`, and after a `scroll` that carries `contentOffset`, `layoutMeasurement` and `contentSize`.
- `fireEvent(photo, 'error')` needs `{ nativeEvent: { error } }`, or expo-image throws.
- RNTL 14 has no `UNSAFE_` queries, so trees are walked through `children`.

**Lists, recorded and not changed.** A card's failure is remembered while its cell is mounted. A virtualised list drops cells far out of view, so a card scrolled far away and back asks once more. That is a new view of the card, not a loop.

### 4. Reduce Motion

**Source.** TEST_PLAN "Pictures: accessibility": "with Reduce Motion the pictures change without sliding". NON_FUNCTIONAL "Motion" applies too.

**Tested today:** nothing.

**What the setting changes.**

- **On the website,** only scripted scrolling changes with the setting: `components/ink/product-gallery.tsx` scrolls with `behavior: 'auto'` instead of `'smooth'`.
- **In the app,** the pager is never scrolled by code, and the large view's Previous and Next swap the one picture at once in either setting.
- **After a swipe,** the pager's snap uses `decelerationRate` `'fast'` with Reduce Motion. The swipe itself is the customer's own gesture, and the snap still animates briefly. How it looks is a device check, left to A9.
- **The zoom's animations** follow the system setting: Reanimated's `withTiming` defaults to `ReduceMotion.System`. That is recorded here, not tested.

**The change.** The shared Reanimated mock's `useReducedMotion` becomes a `jest.fn` (off by default), which tests turn on and reset after each test.

**New tests** (in `productScreen.test.tsx`). They pin the prop and the large view's behaviour, not the look:

- **Off:** the pager's `decelerationRate` is `'normal'`.
- **On:**
  - the pager's `decelerationRate` is `'fast'`;
  - the large view has nothing that scrolls, and Next and Previous put the next picture in place at once.

  The large-view part holds in either setting.

### 5. The tab badge

**Source.** SCREENS_AND_FLOWS "Tabs", the Cart tab's count. NON_FUNCTIONAL "Labels" applies too.

**Tested today:** nothing on the badge.

**New** (in `src/components/__tests__/tabs.test.tsx`, through `renderRouter`, with the cart emptied before and after each test):

- **No items:** the tab is labelled "Cart" and has no badge.
- **1 item:** "Cart, 1 item".
- **3 lines totalling 5 units:** "Cart, 5 items", with the badge showing "5". The count is units, not lines (`useCartCount`, as the website's cart count).
- **More than 99:** the badge shows "99+", and the label gives the real count ("Cart, 120 items").
- **An item added while the tabs show:** the badge and the label follow.

### 6. The Jest workers that don't exit

**Source.** Full runs sometimes end with "A worker process has failed to exit gracefully". The plan review found it in 2 of 3 runs even without `kv.test.ts`.

It wrapped `setTimeout` and listed the real timers of 500 ms or more still pending at each file's end. `--detectOpenHandles` doesn't name these when a file runs alone, so it isn't enough of a check.

**The leaks:**

- **`src/storage/__tests__/kv.test.ts`** (lines 35, 43 and 61). The store's one-shot retry, 2 s after a store couldn't open MMKV at start (`src/storage/kv.ts:136`), runs on real timers.
- **`src/components/catalog/__tests__/ProductList.test.tsx`** ("the categories failed once and wait to be asked again"). Its `retryDelay` is 60 s. TanStack's retry sleep isn't cancelled by `client.clear()`, so run alone the file takes 63 s to exit.
- **`src/components/home/__tests__/shopProducts.test.tsx`** (the loading test). A fetch that never answers leaves `timedFetch`'s 15 s time-out pending.
- **`src/components/cart/__tests__/CartScreen.test.tsx`** ("while the server checks the cart"). A quote that never answers leaves the same 15 s time-out.

**The fixes are in the test files.**

- **`kv.test.ts`:**
  - fake timers, with the pending timers cleared after each test;
  - a new test of the retry itself. A store that can't open at start tries once more after 2 s, and opens MMKV if Nitro is ready by then, with its memory writes kept. If Nitro still isn't ready, it stays in memory and doesn't try again on its own.
- **`ProductList.test.tsx`:** fake timers for that test, so the 60 s sleep never runs on a real clock.
- **The two that never answer:** a held answer, given at the end of the test, so the time-out is cleared.

The app's code doesn't change. A8b's own new tests keep off long real timers.

**Done when:**

- the review's timer check (`setTimeout` wrapped, pending real timers of 500 ms or more listed at each file's end) finds none in any file;
- each of the four files, run alone, exits at once;
- three full runs print no "failed to exit" warning.

### 7. Mutation checks, then the usual checks

**Mutation checks:** each fix and each tested behaviour is undone or altered in turn, and a test must fail each time.

**Then:**

- lint, format, typecheck;
- the whole Jest run, three times, with no "failed to exit" warning;
- `api:check` and `shared:check`;
- `e2e:api` against the local website test stack;
- gitleaks.

## Not in this change

- **The error notice's alert: A8c, next.** A8a's code review found that an error `Notice` puts `accessibilityRole="alert"` on a View that isn't an accessibility element. NON_FUNCTIONAL says "cart changes and form errors are announced". The plan review showed that the fix is app-wide, so it gets its own plan and review. Its starting points:
  - **When a notice speaks:**
    - only on the screen in view: tab stacks stay mounted, and a hidden tab's LoadError can appear again on a reconnect;
    - queued, not cut off: Home can show two LoadErrors at once, and the offline banner can show with Account's offline LoadError;
    - and whether the banner's splash gate applies.
  - **Every place that should announce:**
    - the text-only error notices, including the contact form's result, checkout's "log in to order" and Account's LoadErrors;
    - the notices with links or buttons inside: the cart's and the wishlist's Try again, the options sheet's, and checkout's "Review your cart";
    - `CartLineRow`'s alert View;
    - the unannounced alert texts in `CartScreen`, `FiltersSheet` and `ProductCard`;
    - `TextField` and `CityPicker`, which use `accessibilityLiveRegion`, an Android-only prop;
    - iOS, where the alert role adds no trait, so cart changes aren't announced there at all.
  - **Tests that can fail:**
    - a notice with controls inside isn't `accessible`, because RNTL and the audit find a button even inside an accessible View;
    - the purchase picker's repeated stock message is said again on each press;
    - the label is built from the visible text.
- **Device-only checks, left to A9 and the release pass:**
  - Maestro;
  - VoiceOver and TalkBack by hand;
  - how the pager's snap looks with Reduce Motion;
  - the picture cache's real size on a phone;
  - the old-site picture URL on a phone.
- **Pictures in other places:** a cart line, a past order and the wishlist's dimmed placeholder. They all use `ProductImage`, so its unit test covers them. Each screen's own placement is already tested.

## Plan review

The independent review found 3 must-fix, 11 should-fix and 8 nits. All are folded in above, or moved to A8c.

**Must-fix:**

- **More Jest leaks.** Three more files leave long real timers, and `--detectOpenHandles` can't show them. There is now a per-file timer check.
- **The 29-day restore.** It passed only because nothing checks keep times on reading. Keep times now apply when the cache is read back.
- **The picture cache.** Only its disk cache is emptied.

**Should-fix:**

- **The persister:** its throttle, its private store, and measuring through `restoreClient`.
- **Related lists:** they are left out of "realistic" data, and they outlive their products.
- **The cost of the 5 MB cap.**
- **What the refused-refresh case really sends,** and "logged out cleanly" through `watchSession`.
- **The large view's own picture failing.**
- **The gallery's remounted cells asking again.**
- **The gallery's test mechanics.**
- **Reduce Motion:** what the tests can and can't show.
- **The Notice:** when it speaks, the callers missing from the plan, and a test that could pass for the wrong reason. All moved to A8c.

**Nits:**

- the JWT expiry trap;
- the answer-lost rotation case;
- seeding a minute apart, and the buster case;
- what the `ProductImage` Sentry assertion guards;
- resetting the Reduce Motion mock;
- the cart reset between badge tests;
- the purchase picker's repeated message and the Notice's props, moved to A8c.

## As built

Built as planned, in six commits after the plan, then six more for the code review:

1. **The tab badge** (`tabs.test.tsx`, 5 tests).
2. **Five requests at once** (`client.test.ts`, 3 tests).
3. **No long real timers left when a file ends:**
   - `kv.test.ts` on fake timers, with 2 new tests of the store's retry;
   - fake timers for `ProductList.test.tsx`'s 60 s retry;
   - held answers given at the end in `shopProducts.test.tsx` and `CartScreen.test.tsx`.
4. **A failed picture.**
   - The gallery remembers its failed pictures, and the large view shows the placeholder when its own copy fails.
   - Tests: `ProductImage.test.tsx` (3 tests), and gallery tests in `productScreen.test.tsx`.
5. **Reduce Motion** (2 tests).
6. **The saved cache:**
   - keep times count when it is read back;
   - related lists are saved and dropped with their product;
   - the 5 MB cap works without re-encoding.
   - Tests: `cacheAtSize.test.ts` (7 tests), and a `prune` test in `queryClient.test.ts`.

**What the tests found while they were written:**

- **The stale-token check.** All five refusals came back before the refresh ended, so the five-request test passed without `refreshSession`'s stale-token check. Three of the refusals now come back after the new token is in.
- **The cap's size arithmetic.** A coarse sweep of caps stepped over arithmetic errors of a few bytes. The sweep now tests each size the cap can give, and one byte under it, and counts the whole-cache encodes.
- **The cost of the cap.** On a cache of 200 products with 30 KB descriptions, their related lists and 20 lists, the new cap takes 143 ms on this machine. The loop it replaces took 2,012 ms. That loop also kept 32 related lists whose products were gone.

**Mutation checks:** 54 mutations, 53 caught.

- the gallery and the pictures: 16;
- related products offline: 2;
- Reduce Motion: 2;
- the tab badge: 6;
- the refresh: 8;
- the store's retry: 3;
- the saved cache: 17.

The survivor is an equivalent mutant: removing the cap's exact size check changes nothing while the arithmetic is right. The check is a safety net. With the arithmetic broken on purpose, the check still gives the right text, and the encode count catches the break.

## Code review

The independent review of the diff found no must-fix, 4 should-fix and 4 nits. All are fixed, each with a test that fails without the fix where it changes behaviour:

- **Failures kept by place.** The gallery kept failed pictures by their place, so a refresh that changed the cover or deleted a picture hid a good picture and asked for the broken one again. Failures are now kept by address.
- **A failed large copy asked for again.** It was asked for again on each opening and each change of picture. It is now remembered by address in the gallery.
- **Fetching ahead of a failed picture.** The next picture was fetched ahead again after it had failed. It no longer is.
- **The size tests read the pruned copy.** They read the cache back through `restoreClient`, which prunes it again, so a cap without `prune` passed. They now read the text as saved.
- **The cap's exact-check flag** never changed anything. It is gone, and the comment says what the check does.
- **Related products offline.** With keep times applied on reading, a product viewed 3 to 7 days ago showed related skeleton cards for as long as the phone was offline. The section is now left out until the connection is back.
- **The rotation test's watcher** is let go in a `finally`.
- **Two stale texts:** a test comment, and the state file's next action.
