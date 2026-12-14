# Plan: catalog filters, unknown filters, search brand rows, product look-up (A7a)

## Context

The catalog audit (website `main` `0edb15e`) found gaps in two groups. This change handles the filter and look-up behaviour. Headings and text, Home tile drawings, the delayed next-page spinner and the product's category link follow in A7b.

Sources:

- website:
  - `app/products/page.tsx` and `products-client.tsx`;
  - `app/categories/[slug]/page.tsx`;
  - `components/search-autocomplete.tsx`;
  - `app/products/[id]/page.tsx`;
  - `lib/listing-query.ts`.
- the app: `src/components/catalog/ProductList.tsx`, `src/components/search/SearchScreen.tsx`, `src/api/catalog.ts` and `src/api/queries.ts`.
- the spec, SCREENS_AND_FLOWS:
  - "Category, Brand and Search results": "Filters combine (AND): category + brand + search";
  - "Search".

## Changes

### 1. One checked category and one checked brand, used everywhere

**Gaps.**

- On `/products`, picking a category chip clears the brand: `goCategory` does `setParams({ category, brand: '' })`. The website keeps it, and the spec says filters combine.
- **An unknown category or brand.**
  - **The website:** an unknown `?category=` on `/products` shows all products, with the notice "The category “X” is no longer available. Showing all products." `All`/`all` mean none. An unknown `?brand=` is ignored there and on a category's page (`chosenBrand`: one of all brands, with products on sale).
  - **The app:** it filters by whatever is given. An unknown category gives an empty list. An unknown brand gives an empty list with a "Brand: <slug>" chip, on a category's page too.

**The change (`ProductList.tsx`).** The list works out one checked category and one checked brand. The list request, the brand chips' request, the filter count, the chips' selected state, the active-filter chips and the empty message all use these.

- **The category (all products).** The category page and the brand page already check theirs.
  - The value is trimmed. A value given twice (an array) is ignored, and `All`/`all` mean none. Names are compared exactly, as on the website.
  - **Known** (it is in the categories list, even a stale saved one): applied.
  - **Unknown:**
    - **When the categories are settled** (not being fetched): dropped, and the website's notice shows. The notice sits below the Filters/Sort row and above the active filters, as the website orders it on phones.
    - **While the categories are being fetched** (the first time, or a stale saved list refreshing): the list waits, with its skeleton. Its request is held (`useProductList(query, { enabled })`), so no request carries an unchecked category. The empty answer then does not linger through `keepPreviousData`, and no `['list', {category: 'Nope'}]` entry is saved on the phone.
  - **No categories at all and none coming** (offline with nothing saved, or the request failed): applied as given, as now, so the list still works.
- **The brand (all products and a category's page).**
  - It is checked with the vendored `chosenBrand` against all brands. That is a separate `useBrands()` (key `['brands', null]`), not the category's brand chips, which would drop a brand that change 1 keeps.
  - The same rules apply:
    - known: applied;
    - unknown while settled: ignored, with no chip and no notice;
    - unknown while fetching: the list waits;
    - no list at all and none coming: as given.
  - The brand's name in the chip and the empty message comes from all brands, as the website's `brandFilterName`.
- **Picking a category keeps the brand** on all products, `setParams({ category })`. Removing the category chip keeps it too. Clear filters still clears everything.
- **Picking a brand** while an unknown category is in the params also clears that category. The website's brand links drop it, so the notice goes.

**Decided difference (for the A10 docs).**

- **The website:**
  - its `/products` category pills link to the category's page (`/categories/<slug>?brand=&search=`);
  - a known `/products?category=` redirects there.
- **The app:**
  - it filters `/products` in place, in the Search tab;
  - the filtered list is the same, and the user doesn't jump to the Categories tab from the Filters sheet;
  - a category's page still opens its sibling categories in place of itself, as now.

### 2. Search: a brand's product count and its categories as links

**The gap.**

- **The website's brand suggestion:**
  - shows the brand's name and "{n} product(s)";
  - under it, each of its categories is a link to that brand's page filtered by the category (`brandCategoryPath(brand.slug, category)`);
  - the API sends up to 4 categories.
- **The app:**
  - shows the name and the first 3 categories as plain text;
  - the count is in the accessible name only;
  - no category can be opened.

**The change.**

- **The brand row:** the name, then "{n} product{s}" (small, muted). It opens the brand page as now.
- **Under the row:** each category the answer gives, as a `Chip` that opens `brandCategoryPath(brand.slug, category)`.
  - The chips sit next to the row's pressable, not inside it, so a screen reader reaches each one.
- **`Chip`:**
  - It gets a `role` prop (`'button'` by default, or `'link'`). These chips are links.
  - The brand-match chips in the list's "A brand matches your search" notice also navigate, so they become links too.

### 3. A product link is looked up by slug first

**The gap.**

- **The website** looks a product up by slug, then by id when that fails, and redirects an id link to the slug.
- **The app** sends an all-digit link straight to `GET /api/products/{id}`, so a product whose slug is all digits can't be opened.

**The change.**

- **`fetchProduct`** asks `by-slug` first, with the request's `signal`. It falls back to `GET /api/products/{id}` only on a 404, and only for a value that is all digits and a safe integer. Any other failure is that failure, with no second request.
  - Cards link `slug || id`, so a product without a slug costs one 404 before its id. The website does the same.
- **`useProduct`** also saves a product found by its id under its slug's key. Offline, a card that links by slug still finds it.

## Tests

The `setParams` assertions compare the whole object (`toStrictEqual` on `mock.lastCall[0]`), because `toHaveBeenLastCalledWith` ignores keys that are `undefined`. A list request is checked by re-rendering with the new params and reading the served requests.

- **ProductList, all products:**
  - a brand chosen, then a category picked: `setParams` gets exactly `{ category: 'Art Supplies' }`. Re-rendered with both, the list request carries both, as do both chips;
  - removing the category chip: exactly `{ category: '' }`;
  - `?category=Nope`, with the categories in the cache:
    - the notice, word for word;
    - no list request ever carried `category`;
    - the brand chips' request has no category;
    - no Category chip, and no count in the Filters label;
  - `?category=Nope` while the categories are loading: no list request until they answer, then one without the category;
  - `?category=all`: no category and no notice;
  - `?brand=nope`, with all brands in the cache: no brand in the request, no Brand chip, and no notice;
  - a brand the category's brand list leaves out, but all brands include: it stays applied, and its chip shows its name from all brands;
  - picking a brand while `?category=Nope`: exactly `{ brand: 'dollar', category: '' }`;
  - offline with nothing saved: `?category=X` is applied as given.
- **ProductList, a category's page:** `?brand=nope` (all brands loaded): no brand in the request and no Brand chip.
- **Search:**
  - a brand suggestion shows "12 products" (and "1 product");
  - each category chip is a link that opens `/brands/dollar?category=Art%20Supplies`;
  - four categories give four chips.
- **`fetchProduct`.** The served routes are given explicitly, and the request paths are asserted exactly:
  - a slug: `['/api/products/by-slug/blue-pen']`;
  - `12` with by-slug 404: `['/api/products/by-slug/12', '/api/products/12']`;
  - `12` with by-slug 200: one request;
  - a 500 from by-slug: thrown, one request;
  - `99999999999999999999`, a 404: no id request.
- **`useProduct`:** a product found by id is in the cache under its slug.
- **Mutation checks:** undo each fix in turn and see its test fail.
- **Checks:**
  - `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`;
  - `npm run e2e:api`;
  - gitleaks.

## Not in this change

- **A7b:** the website's headings and leads, Home tile drawings, the spinner after 300 ms, the product's category link.
- **A8:** screen-state tests for the catalog screens.
- **A search with no suggestions, or a failed one,** stays blank, as on the website, which closes its dropdown.

## Code review

The independent code review found no must-fix. Its 4 should-fix are folded in:

- **A check is settled once.** It waits only until its list first answers after the screen opens (`isFetchedAfterMount`). A later background refresh doesn't undo the verdict.
- **An unknown value is asked once more**, even from a fresh saved list, because it may be new.
- **The wait ends early.** It ends at the first failure, or straight away offline, and the value is then decided on what there is.
- **Pulling while the list is held** asks the categories and all brands again, not the products. The next page waits too.
- **A brand is known** when all brands or the category's brands have it.
- **A test checks that a known category never waits.** It looks at the categories request while it is still running, because the client's 15 s timeout could otherwise settle it.

Its nits are folded in too:

- each search category link names its brand ("Dollar in Stationery");
- the stale comment is gone;
- the live test's comment is corrected.

## Plan review

The independent review found 3 must-fix and 6 should-fix. All are folded in above:

- the category page's brand check;
- tests that pass without the fix (`undefined` keys, unseen requests);
- one checked category and brand used everywhere;
- holding the list while the check is pending;
- all brands as a separate query, and the brand's name taken from it;
- link chips outside the row;
- in-place filtering on `/products`, recorded as a decided difference;
- a product found by id also saved under its slug, and the corrected cost of a link with no slug.

Its nits are also folded in: trimming and exact matching, the notice's place, clearing an unknown category when a brand is picked, a safe-integer id, `signal` passed to both requests, and the encoded chip link.
