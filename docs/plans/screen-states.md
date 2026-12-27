# Plan: screen states and deep links (A8a)

## Context

A8 is the last of the parity audit's app changes: the tests TEST_PLAN asks for that the app doesn't have yet. It comes in two parts:

- **A8a (this plan):**
  - every list's and catalog screen's loading, error and offline states;
  - the order screens', the wishlist's and Home's;
  - the deep links from a cold start;
  - the four fixes the review of these states found.
- **A8b:** the cache limits at full size, five parallel refreshes, a picture that fails to load, Reduce Motion, the tab badge and the Jest worker that doesn't exit.

Sources:

- **TEST_PLAN:**
  - "Screen states": "For Brands, Wishlist, Order confirmation and every list: a slow response shows the skeleton, a 500 shows the website's message with Try again, a 404 order shows "Order not found" with Back to shopping, offline with nothing cached shows "You're offline. Connect to the internet and try again."";
  - "Product not found" (a deleted, an archived and a made-up slug);
  - "Deep links": "`/products/<slug>`, `/categories/<slug>?brand=`, `/brands/<slug>`, `/reset-password?token=`, `/order-confirmation/<id>#t=` open the right screen, from cold start too".
- **SCREENS_AND_FLOWS:** each screen's "States". Home: "Error: Couldn't load. Pull to refresh."; "Offline: cached sections, plus the banner".
- **The website:**
  - `components/home/hero.tsx` `CategoryTiles`: the heading and Browse all products while loading and on error, an error Notice with Try again, View all only when ready;
  - `hooks/use-categories.ts`: `LOAD_CATEGORIES`, and a retry shows the skeletons again;
  - `app/order-confirmation/[orderId]/client.tsx`: `{ action: 'see this order' }`, the website's only order view.

What exists already:

- **Tested:**
  - the product list offline with nothing saved, and its next page's error;
  - "Product not found" for a slug never saved;
  - "Order not found";
  - My orders' and the wishlist's errors;
  - the reset-password link;
  - the order link's token, through `redirectSystemPath` by hand (`ConfirmationScreen.test.tsx`).
- **Not tested:** everything listed under Tests below.

## Fixes

1. **Home's "Shop by category" says what happened, as the website does** (`CategoryTiles` takes the query's state). Today, when the categories can't be had, the whole section goes, heading and Browse all products included. The section now shows:
   - **loading, and while Try again asks again:** the heading, the skeletons and Browse all products (no View all);
   - **failed, with none saved, online:** the heading, the website's message ("… load the categories …") with Try again, and Browse all products;
   - **offline with none saved:** the heading, "This list isn't saved for offline use." (`NOT_SAVED`, as the "Shop our products" grid below says), and Browse all products. Today this is skeletons for good: a paused query stays pending. Offline is checked before the error, as in the grid;
   - **saved categories** (offline, or after a failed refresh): the saved tiles, with View all past 6;
   - **none on sale at all:** no section, as now and as on the website.
2. **When nothing at all could be loaded, Home's one notice speaks for the sections.** Home shows "Couldn't load. Pull to refresh." (the spec's words). The categories section and the "Shop our products" grid then don't add their own errors. So there is one alert, not three, and the pull asks for every section again.
3. **The order screens use the website's words.** Order confirmation and Order details read "… while trying to see this order …" (the app had "load your order"), as the website's order view does.
4. **A category link newer than the saved list is asked about again.** `categories/[slug]` showed "We couldn't find…" as soon as a saved list lacked the slug, and a fresh list isn't asked for again for an hour. Now, as the product list's filters do (A7a):
   - an unknown slug asks for the list once more, with the skeleton meanwhile;
   - "not found" shows only when that answer lacks it too;
   - a failed answer shows the error with Try again;
   - offline, with nothing to ask, the screen says "You're offline …".
5. **A saved product that has since been deleted shows "Product not found".** Its refresh's 404 kept the saved details on screen. The 404 is now checked first, as TEST_PLAN asks ("a deleted … slug").

## Tests

Test design:

- **Held answers:** `serveApi` routes that await a promise.
  - They are used only where timers are real, and released in a `finally`, so the client's 15 s time-out doesn't outlive the test.
  - `renderRouter` turns fake timers on for its whole file, so the deep-link file holds no answers and uses `findBy` and `waitFor`.
- **Offline:** set in `act` before rendering. The test then checks that no request went out for that path, so it is a paused query, not a failed one.
- **Saved data:** seeded with `setQueryData` and an `updatedAt` 2 hours back, so "Saved 2 h ago" can be checked. When a saved query's refresh fails, the test waits for its state to be `error` with data before looking.
- **Skeletons** get testIDs (the list's first page, the product screen, the Category and Brand screens, the directories, Home's tiles) so they can be found.
- **Section queries** are scoped to the section's testID: `NOT_SAVED` and the load error appear in more than one section.

1. **The product list** (`ProductList`, for all products, a category's page and a brand's page):
   - while the first page is held, the skeleton and no count;
   - a 500 gives "Something went wrong on our end while trying to load the products. Please try again in a moment." with Try again, which asks again and shows the products.
2. **Categories and Brands directories:**
   - while the answer is held, the skeleton, no list and no error;
   - a 500 gives the website's message with Try again, which asks again and shows the list;
   - offline with nothing saved gives `OFFLINE_NOTHING` with Try again, and no request;
   - offline with a saved list gives the list.
3. **The Category screen:**
   - while the categories are held, a skeleton;
   - a 500 gives "… load the category" with Try again, which shows the category's list and its lead;
   - offline with nothing saved gives `OFFLINE_NOTHING`;
   - an unknown slug in a fresh answer gives the not-found words and Browse all products, which replaces the screen with `/products`;
   - **fix 4:**
     - a saved list without the slug while the server has it → one more request, then the list;
     - the answer lacks it too → not found;
     - offline → `OFFLINE_NOTHING`.
4. **The Brand screen:**
   - while the brand is held, a skeleton;
   - a 404 gives the not-found words;
   - a 500 gives "… load the brand" with Try again, which shows the brand's page;
   - offline with nothing saved gives `OFFLINE_NOTHING`.
5. **The product screen:**
   - while the product is held, its skeleton;
   - a 500 gives "… load this product" with Try again, which shows the product;
   - offline with nothing saved gives `OFFLINE_NOTHING`;
   - offline with the product saved shows it, and Add to cart works;
   - **fix 5:** a saved product whose refresh answers 404 shows "Product not found";
   - in the error and not-found states, no gallery.
6. **Order confirmation:**
   - once the held guest request has gone out, its skeleton;
   - a 500 gives "Something went wrong on our end while trying to see this order. Please try again in a moment." with Try again, which shows the order;
   - offline with nothing saved gives `OFFLINE_NOTHING`.
   - **Order details** (fix 3): its 500 message too.
7. **The wishlist:** "Loading your wishlist..." while its products are held.
8. **Home:**
   - **everything fails online:** "Couldn't load. Pull to refresh.", exactly one alert and no Try again (fix 2), and a pull asks every section again;
   - **offline with saved sections:** "Showing what you saw last", "Saved 2 h ago" and the saved tiles;
   - **the categories fail alone:** in the section, the website's message with Try again and Browse all products, no View all. Try again shows the skeletons, then the tiles;
   - **failed online, then offline:** `NOT_SAVED` in the section, not the error;
   - **a first launch offline (nothing saved):** no notice, `NOT_SAVED` in the categories section and in the grid, and no skeletons;
   - **saved categories whose refresh fails:** the saved tiles, no error.
9. **Deep links from a cold start** (`src/navigation/__tests__/deepLinks.test.tsx`):
   - **Setup:** `renderRouter` with the app's real layouts, imported whole (`import * as`, so each stack's `unstable_settings.anchor` is kept). The map has `+native-intent` too, so the link goes through `redirectSystemPath` as on a phone. It also has the screens the links reach: `products/[slug]`, `(tabs)/(search)/products/index`, `categories/[slug]`, `brands/[slug]` and `order-confirmation/[orderId]`.
   - **What each test checks:** the path and its params, the screen's request and its words, and Back. Back proves the cold start: the stack's first screen is under the linked one.
   - `/products/<slug>`:
     - it asks for `/api/products/by-slug/<slug>` and shows the product;
     - it is outside the tabs, so it has no tab bar;
     - Back, with nothing to go back to, replaces it with Home (`/`).
   - `/categories/<slug>?brand=<slug>`:
     - the Categories tab is selected;
     - every `/api/products` request carries both `category` and `brand`;
     - the brand's filter chip shows;
     - Back goes to `/categories`.
   - `/brands/<slug>`:
     - it asks for `/api/brands/<slug>`;
     - the Home tab is selected;
     - Back goes to `/`.
   - `/order-confirmation/<id>#t=<token>`:
     - the path is `/order-confirmation/<id>`, with no fragment and no `t` param;
     - the token is in the secure store for that order;
     - the guest request's body is `{ token }` and its URL has no query;
     - the order shows;
     - the Cart tab is selected, and Back goes to `/cart`.
10. **Mutation checks**, then lint, format, typecheck, Jest, api:check, shared:check, e2e:api and gitleaks.

## Not in this change

- **A8b:** the cache limits at full size, the five parallel refreshes, a picture that fails to load, Reduce Motion, the tab badge and the Jest worker that doesn't exit.
- **For A8b, found in this change's review:** an error `Notice` puts `accessibilityRole="alert"` on a View that isn't an accessibility element, so screen readers don't hear it as an alert, and tests can find it only by its text. The "one notice" check above counts the notice by its text and the error boxes by their testID instead.
- **Device-only checks** (Maestro, A9): the banner's look, pull to refresh by hand, a real cold start from a link.

## Plan review

The independent review found 4 must-fix, 6 should-fix and 2 nits. All are folded in above:

- the list's first page states for each kind of list;
- the confirmation's skeleton and the website's wording;
- the `#t=` link through the router's own `+native-intent`;
- cold start proved with Back, the anchors kept, and no tab bar for the product screen;
- the categories section's real states today;
- one notice when everything fails;
- a first launch offline;
- a category newer than the saved list;
- a deleted saved product;
- the flakiness traps (fake timers in `renderRouter`, held answers, offline before render, seeded freshness, skeleton testIDs);
- the wishlist's loading state;
- Add to cart offline and no gallery in the error states.

## As built

- **The fixes** are as planned, plus what the code review found (below).
- **Test infrastructure, not planned:**
  - Reanimated's test mock moved to `src/test/reanimated.ts` and also stands in for `react-native-reanimated/mock`. Expo Router's `renderRouter` loads that path, and the package's own mock can't load under Jest here ("[Reanimated] `setCSSEventHandler` is not available in JSReanimated"), so no screen with the gallery could render through it.
  - `fireEvent` is async in RNTL 14. Unawaited, it left its act scope open, and the next `renderRouter` test rendered nothing. The deep-link tests and two Cart tests now await it.
- **Mutation checks:** each fix and each state was undone or altered in turn (32 checks), and a test failed each time. Two that first survived led to removing two redundant checks of `isFetching` (asking again sets a query with no data back to pending, which clears its error) and to a new test: offline while the categories are on their way, the skeletons stay until the answer comes.

## Code review

The independent review of the whole change found no must-fix, 4 should-fix and 5 nits. All are fixed, each with a test that fails without the fix:

- **The Category screen's ask again looped while the app was in the background.** The ask's retries wait while the app isn't focused, and the screen took the paused ask for no ask at all, so it asked again about once a second. It now doesn't ask again while that ask is failing (as `useCheckedFilter` does), and the skeleton stays while a retry waits.
- **When nothing loaded, the whole "Shop by category" section hid.** It now keeps its heading and Browse all products with no error of its own, as on the website, under Home's one notice.
- **A deleted saved product kept its name in the header** over "Product not found". The header is now empty.
- **The deep-link Back checks passed even without the stack's anchor**, since a lone screen's Back replaces it with Home. The tests now check what is under the linked screen, and the route's params.
- **Nits:**
  - a later refresh that failed brought back a deleted product's saved copy, and the not-found state now stays until the product itself comes back;
  - the grid was quiet under Home's notice for its own searches too, so a failed search showed nothing, and it now shows its message with Try again;
  - the a11y audit ran after the tests' online reset in some files, so it checked the next state, and the reset is now a file-level hook that runs after the audit;
  - the section's "not saved" line now looks as the grid's does;
  - a commit typed `test:` changed app logic, so it was split into `refactor:` and `test:` before the push.
