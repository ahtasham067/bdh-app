# Plan: catalog headings and text, Home tile drawings, delayed spinner, product's category link (A7b)

## Context

This is the second half of the catalog audit (website `main` `0edb15e`). A7a, the filters and look-ups, was merged as #12. This change adds:

- the website's words on the list screens and the directories;
- the kind drawings on Home's category tiles, which the spec asks for;
- the next-page spinner only after 300 ms, as NON_FUNCTIONAL asks;
- a link from a product to its category, which on the website is in the breadcrumb.

Sources:

- website:
  - `app/products/products-client.tsx`;
  - `app/categories/client.tsx` and `app/brands/client.tsx`;
  - `components/home/hero.tsx`;
  - `app/products/[id]/client.tsx`.
- spec:
  - SCREENS_AND_FLOWS: Home, "Pictures": "the category tiles show their kind's drawing"; Categories;
  - NON_FUNCTIONAL "Lists": "Requested when 50% from the end; spinner only if it takes > 300 ms".

## Changes

### 1. The list screen's words (`ProductList.tsx`, `FiltersSheet.tsx`)

- **The lead under the header.**
  - **All products:** "Browse our full range of quality stationery and general store items. Find everything you need for your home, office and school."
  - **A brand's page:** its description, or "{brand} products at Bharawan Di Hatti, Sahiwal, by category."
  - **A category's page:** keeps its lead.
- **The Filters sheet:**
  - "Filter by category" over the category chips, whose first chip reads "All products";
  - "Filter by brand" over the brand chips, with an "All brands" link to `/brands`, as the website has beside that heading.
- **A brand's page:**
  - its category chips sit under the heading "{brand} by category" (a header);
  - when it has none, the heading reads "No {brand} products on sale right now" and no chips show;
  - the first chip reads "All categories" with the brand's total (the sum of its categories' counts, as the website's `brandTotal`).
- **The count line** reads "Showing {n} product(s)", where n is the products shown so far, as on the website.
  - It shows only once the list's own answer is in: not while loading, and not while the previous list's products still show (`isPlaceholderData`). The website shows it when `!loading`.
- **The brand page's header** gives the brand's total, `brandTotal`. Before, it gave the current list's total, which changed with a category chip or a search.
- **"All brands"** closes the Filters sheet, then opens Brands. Its target is 48 points.
- `categoryTitle` (never passed) goes. The heading is fixed.

**Decided (recorded for A10).**

- **The headers keep the screen names the designs and the website's breadcrumbs use:** "Products", "Categories", "Brands". The website's page headings ("Stationery & School Supplies in Sahiwal", "All categories", "Shop by brand") are for search engines, and the website's leads are shown under the headers.
- **Where the designs differ from the website's words, the website's are used:**
  - design 04: the sheet's "Category", "Brand" and "All";
  - design 06: the Categories lead;
  - design 09: "All in Dollar";
  - designs 05, 08 and 09: "{total} products";
  - design 10: the category as plain text.
- **Home's category tiles keep the app's own tile** (white, with the drawing in a square of its kind's tint, as on the Categories screen, design 06). The website's `PastelTile` is the other way round: a pastel fill picked by place, with the drawing in a white square.

### 2. The directories

- **Categories:** the lead becomes "Pick a category to see its products." (the current lead is the all-products one). Each drawing is picked by the category's place in the whole list, as on the website, not its place in a filtered list.
- **Brands:** the lead is "The brands Bharawan Di Hatti sells. Open one to see its products by category." (`BRAND.name`). It sits above the loading, error and offline states, so it always shows, as the Categories lead does.

### 3. Home's category tiles show their kind's drawing

`CategoryTiles.tsx`'s tile gets the kind's drawing: `kindFor(name, index)` from `@/components/product/kinds` (the app's port), in a square of its kind's tint, as on the app's Categories screen (see "Decided" above).

- **Layout:** the tile becomes a column, so a name isn't squeezed beside the square in a two-across tile on a 360-point phone. The square (40 points, icon 22 at stroke 1.8, hidden from screen readers) and the chevron sit on top, with the name below at full width.
- **Skeletons:** six, as many as a phone shows, at the new height, so one-line tiles land where they were. A tile fills its cell, so two tiles side by side keep the same height when one name takes two lines.
- **The index** is the tile's place in the list (`row * 2 + column`), as on the website.
- **The link's name** is still the category.

### 4. The next page's spinner after 300 ms

- **A small hook, `useDelayedFlag(on, 300)`**, returns `on && elapsed`:
  - false at once when `on` goes false;
  - the 300 ms restart each time `on` goes true;
  - the timer is cleared on unmount.
  - (`useDebounced` would also delay the fall back to false.)
- **The list's footer** keeps the `isFetchingNextPage` branch first and renders the spinner there only once the flag is true. So an old next-page error, or the offline line, doesn't show in the first 300 ms. The spinner has a testID and the label "Loading more products".

### 5. A product's category opens its list

- On the product screen, the category in the "category · brand" line becomes a link to its category's page, as the brand already is. On the website the breadcrumb ("Home › {category} › {name}") gives this.
- **The line becomes a wrapping row of its own links.** A link nested in a `Text` is only as tall as its letters and can't take a hitSlop.
  - Each link (category and brand) is a pressable with `targetSlop`, so it reaches 48 points.
  - The "·" is hidden from screen readers.
  - Each link is named after what it shows.

## Tests

- **ProductList:**
  - the all-products lead;
  - the brand page's lead, from its description and from the fallback;
  - "{brand} by category" as a header, with "All categories {total}";
  - the header's brand total stays the same when a category chip is picked;
  - a brand with no categories shows "No {brand} products on sale right now";
  - the sheet's "Filter by category" / "All products" and "Filter by brand", and the "All brands" link (role link, not the chip), which closes the sheet and opens `/brands`;
  - "Showing 2 products" from a page whose total is 30, so it is the loaded count, and "Showing 1 product";
  - no count while the next list's answer is held, with the previous products still on screen.
- **Directories:** the leads; the Brands lead also shows while loading.
- **Home:** each tile's icon:
  - Stationery has the pen;
  - an unmatched name at place 0 has the pen (the fallback cycle);
  - an unmatched name at place 2 has the eraser;
  - each link's name is the category alone.
- **`useDelayedFlag`** (renderHook, fake timers):
  - false at 299 ms, true at 300 ms;
  - false at once when off;
  - a second on waits again;
  - unmounting clears the timer.
- **The list's spinner:** with a held next page, it is not shown before 300 ms and is shown after, if the list's end can be reached in the test. If not, the hook's own test covers it.
- **The product screen:** the category link opens `/categories/<slug>`, and both links reach 48 points.
- **Mutation checks**, then lint, format, typecheck, Jest, api:check, shared:check, e2e:api and gitleaks.

## Not in this change

- **A8 (remaining tests):** cache limits, deep links, motion, and the catalog's screen states: loading, error and offline on the directories, the category and brand screens, the product screen, and Home's notices.

## Plan review

The independent review found 4 must-fix, 6 should-fix and 5 nits. All are folded in above:

- the column tile;
- the sheet closed before Brands opens;
- real link targets in the caps line;
- no stale count while the next list loads;
- one rule for the headers, with the design differences recorded;
- the brand's own total;
- the spinner hook and its place in the footer;
- the tile's place in the list;
- tests that can tell the fixes apart;
- the header role;
- `categoryTitle` removed;
- the Categories drawing by its place in the whole list;
- the Brands lead always shown.

## Code review

The independent review of the diff found no must-fix, 1 should-fix and 9 nits. All are fixed or recorded:

- **Should-fix:** a short category or brand name ("BIC") gave a link under 48 points wide. Each link is now at least 40 wide, and its slop brings it to 48 × 48. The test checks both sizes.
- **The category link** looks like the brand link (cobalt, underlined).
- **Home's tile look** is recorded as decided (above), and the plan's description of the website's tile is corrected.
- **Two tiles side by side** keep the same height, and the skeletons cover the six tiles a phone shows.
- **Tests:**
  - the count stays while a next page loads;
  - the footer's order (an old error stays hidden while the page is asked again);
  - each tile's drawing, not only its tint;
  - a description of spaces only reads as none.
- **Found while testing the footer's order:** a next page that failed was asked again about every 2 seconds by the list's end, and its message never showed. It now shows the website's message with Try again, as the website's "Show more products" asks again, and the list's end doesn't ask again while it shows.
