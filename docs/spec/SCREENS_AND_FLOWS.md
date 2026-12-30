# BDH customer app: screens and flows

> **As built (28 December 2026).** This specification was written before the app was built (November 2026). The app is now built and merged in `bdh-app` (M1 to M6, then the parity work A1 to A9b), and so are the server milestones in this repository (M0a to M0f, then W1 to W7). **"NEW"** marks what was new when the spec was written: every such server change is built, and some need the owner's settings before they work: push sends nothing until `EXPO_ACCESS_TOKEN` is set; the server ignores `Idempotency-Key` until `IDEMPOTENCY_SECRET` is set; the update prompts need the app-version variables (`APP_IOS_*` and `APP_ANDROID_*`: minimum, latest, store link); and app links open the app only once the domain, `APPLE_TEAM_ID` and the Play SHA-256 are set (`public/.well-known/assetlinks.json` is `[]`). `GET /api/app/config` also returns the shop's contact, which the app doesn't use: it shows the contact from its vendored `lib/store-contact.ts`. **Nothing has run on a phone yet:** the device matrix, the Maestro flows and the release gate ([TEST_PLAN.md](TEST_PLAN.md#release-gate)) are still to do. What was built and decided: `bdh-app`'s README and `docs/AUTOPILOT_STATE.md` (up to date since the app's A10); the owner's current steps, in order: `bdh-app/docs/YOU_MUST_DO.md`. Where a sentence below says "as built", it describes the app as it is.

The website's customer pages, as app screens. Colours, logo and shapes are the website's pastel storefront skin (`app/theme-pastel.css`, `lib/logo-mark.ts`). Light mode only, as on the website.

## Sitemap

```
Tabs
├── Home                      /
│   ├── Brands (all)          /brands
│   └── Brand                 /brands/<slug>[?category=&search=]
├── Categories                /categories
│   └── Category              /categories/<slug>[?brand=&search=]
├── Search                    /products[?search=&brand=&category=]   (also opened by "+N more", chips, suggestions)
├── Cart                      /cart
│   └── Checkout              /checkout
│       ├── City picker       (sheet: the courier's cities, searchable)
│       ├── Payment           /payment/<id> (an online order's payment; the address is the app's own)
│       └── Order confirmation /order-confirmation/<id>
└── Account                   /orders, /login, …
    ├── Log in / Register / Forgot password / Reset password (deep link)
    ├── My orders → Order details
    ├── Change password
    ├── Notifications (NEW)
    ├── Delete account (NEW)
    ├── Wishlist              /wishlist
    ├── Shop (the website footer's Shop and Contact columns, and the home page's Visit us)
    │   ├── Stores and hours  outlets, opening hours, call or WhatsApp
    │   ├── Contact us        /contact
    │   ├── Rate us on Google (the footer's link, opens Google)
    │   └── About BDH         (the website's own words only)
    └── Help: How to order, Track your order, FAQ, Shipping policy, Return & refund policy, Privacy policy, Terms & conditions (the website footer's Help column; in-app browser)
Shared
├── Product                   /products/<slug>   (from any card, suggestion or deep link)
└── Options sheet             (size, color, single / pack / bulk, quantity)
```

There are 5 tabs: Home, Categories, Search, Cart (with a count badge) and Account. A Wishlist heart with a count sits in the Home header, as the website header shows it from 640 px.

**Phones only (decided).** On a tablet the app opens in the phone layout, with no tablet-specific design:

- **iOS:** `supportsTablet: false`. iPadOS runs the iPhone app in its compatibility window.
- **Android tablets:** the phone layout, centred, with its content at most 600 dp wide. It must also work in landscape and in resizable windows: Android 16 and later ignore an app's portrait lock on large screens for apps targeting API 36.

**App-wide states:**

- **Every screen that loads data** follows one rule unless its section says more:
  - **Loading:** skeleton blocks of the final size in sky soft (`44-loading.png`); nothing moves when the data arrives.
  - **Error:** the website's message for that status (`lib/client/errors.ts`, for example "We couldn't find what you're looking for. It may have been removed." for 404, "Too many attempts. Please wait a few minutes and try again." for 429) with **Try again** (`45-load-error.png`). Never a raw API body.
  - **Offline:** the cached copy with the offline banner; with nothing cached, "You're offline. Connect to the internet and try again." with **Try again**.
  - **The shop doesn't answer** (as built): online, but no answer, a time-out or a proxy's 502, 503 or 504: the notice "We can't reach the shop right now" in the banner's place, with the saved data ([NON_FUNCTIONAL.md](NON_FUNCTIONAL.md#network-state)).
- **Every form that sends** (log in, register, forgot and reset password, change password, contact, delete account, checkout): the button shows a spinner and is disabled while it waits; offline, the button is disabled with "You're offline. Connect to the internet and try again."; the server's messages show above the button or under the fields, as on the website.
- **"Update available"** (soft, dismissible, once per version) when `GET /api/app/config` reports a newer `latestVersion`.
- **"Please update the app to place an order."** with a store link, only below `minimumVersion`. Browsing still works.

## Deep links

The paths match the website, so a shared link or an email opens the same screen. These need NEW universal links (iOS) and App Links (Android); see [YOU_MUST_DO.md](YOU_MUST_DO.md).

| Website path                                | Screen                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| `/`                                         | Home                                                                      |
| `/products?search=&brand=`                  | Search results, filters applied                                           |
| `/categories/<slug>?brand=&search=`         | Category                                                                  |
| `/brands/<slug>?category=&search=`          | Brand                                                                     |
| `/products/<slug>`                          | Product                                                                   |
| `/order-confirmation/<id>#t=<token>`        | Order confirmation. The guest token is saved on the device, never logged. |
| `/reset-password?token=<token>`             | Reset password                                                            |
| `/cart`, `/wishlist`, `/orders`, `/contact` | Those screens                                                             |
| Any other path                              | Opens in the in-app browser                                               |

## Screens

### Product pictures (every screen)

A product has 0 to 5 pictures, one of them the cover ([BUSINESS_RULES.md](BUSINESS_RULES.md#product-pictures)). Each screen below has a **Pictures** line saying which picture it shows.

- **One image per product, the cover,** wherever a product appears in a card, row or line: Home, Category, Brand and Search results, search suggestions, related products, the options sheet, Cart, Checkout's summary, Order confirmation, Order details and Wishlist. Never a carousel or a second picture. Cart, checkout and order lines show the cover **saved with the line** (when it was added or ordered), not the current one.
- **All pictures** only on the Product screen, in its gallery ([Product](#product)).
- **No product pictures** on My orders (the list) and the Brands and Categories directories, as on the website. Category tiles show their kind's drawing (`kindFor`) and brand chips and tiles the brand's logo (or initial), never a product's picture.
- **Where the picture comes from:**
  - Product answers: `image`, which is always the cover. Without a picture it is a made-up path (`/products/<name>.jpg`) that is drawn as the placeholder, never fetched.
  - Cart lines and Checkout's summary: the picture saved on the device with each cart line when it was added (`CartItem.image`), exactly as the website's cart. Never swapped for the current cover; when that file is gone, the placeholder.
  - Order confirmation and Order details: each item's `image` from the order answer, the picture saved with the order line (the cover when the order was placed), which can be null.
  - No extra API calls for pictures: every picture comes with the data the screen already loads.
  - Sizes: only the website's own Cloudinary sizes ([NON_FUNCTIONAL.md](NON_FUNCTIONAL.md#images)).
- **States, the same everywhere** (the website's `ProductImage`):
  - **Loading:** the well shows the placeholder (the kind's tint and drawing) at its final size; the photo covers it once it arrives. Nothing moves, and there is no spinner.
  - **No picture (empty):** the placeholder stays.
  - **Error or missing file:** a picture that fails to load (the file was deleted, Cloudinary answers 404, or the network dropped) leaves the placeholder showing. There is no error text, no broken-image icon, no retry button and no crash report; the next visit tries again.
  - **Offline:** a picture saved on the device shows; any other shows the placeholder.

### Words on screen (as built)

On the catalog screens (Home, Categories, Brands and the lists), where the designs' words differ from the website's, the app uses the website's (the parity work, `bdh-app/docs/plans/catalog-text.md`). The exception is the screens' headers: they keep the screen names the designs and the website's breadcrumbs use ("Products", "Categories", "Brands", a category's or brand's name), because the website's page headings ("Stationery & School Supplies in Sahiwal", "All categories", "Shop by brand") are written for search engines. The website's leads show under the headers.

Each screen lists its data, its actions and its states. "Offline" means no internet: cached data with the banner "You are offline, showing saved items" ([NON_FUNCTIONAL.md](NON_FUNCTIONAL.md#offline-and-cache)).

### Home

- **Data:**
  - featured products
  - brands
  - categories
  - newest products, page 1
  - ordering status (for the day-off notice)
- **Order, top to bottom:**
  - search box
  - hero banner, with its collage of 3 product covers at the bottom (as the website's phone layout). The website's deal and WhatsApp promo cards show only from 1280 px wide (`max-xl:hidden` in `components/home/hero.tsx`), so phones have none (decided).
  - **Shop by brand** strip
  - **Shop by category** tiles (as built: the app's own tile, white, with the kind's drawing in a square of its kind's tint, as on Categories; the website's tiles are pastel with the drawing in a white square)
  - trust row
  - featured row
  - **Shop our products** grid (more on scroll)
  - WhatsApp band and **Visit us** (outlets and opening hours)
  - the footer, as the website's (`components/ink/footer.tsx`; as built): its blurb, **Shop** (All products, All categories, Brands, up to three live categories), **Help** (the seven help pages, then Contact), **Contact** (call, WhatsApp, email, directions, Rate us on Google) and **Our locations**
- **Brand strip:**
  - brands with products only, most products first
  - each chip shows the logo (28 pt) or the name, and opens the brand
  - chips shown: **4**. The website shows 4 / 6 / 8 / 10 by width (`lib/brand-strip.ts`, `BRAND_STRIP_TIERS`); the app always uses the phone tier, tablets included.
  - after them one **"+N more"** chip, where N = brands − 4, with the accessible name "View all N more brands" ("View 1 more brand" for one); it opens Brands
  - no brands with products: no heading, no box and no gap
- **Pictures:** the hero's collage shows 3 covers (featured products with photos first, then the first page's), decorative and not tappable. Each card in the featured row and the **Shop our products** grid shows its product's cover, one image per card. The brand strip shows logos; the category tiles show their kind's drawing.
- **States:**
  - **Loading:** skeleton tiles of fixed size, so nothing moves when the data arrives. Then each card's well shows the placeholder until its cover arrives.
  - **Error:** "Couldn't load. Pull to refresh."
  - **Offline:** cached sections, plus the banner. Covers saved with those sections show; others show the placeholder.
  - **Day off:** the closure notice once per day, with the admin's message.

### Brands

- **Data:** `GET /api/brands`. It lists brands with `productCount > 0`.
- **Content:** tiles with the logo or initial and the name. A "Find a brand" field appears when there are more than 12.
- **Header and lead (as built):** "Brands" with the count once loaded; the website's lead "The brands Bharawan Di Hatti sells. Open one to see its products by category.", shown while loading too.
- **Pictures:** no product pictures; brand logos only. A brand's own screen is a product list (below): covers only.
- **Empty:** "No brands yet." and **Browse all products**.
- **States:** loading skeleton tiles; error with **Try again**; offline, the cached list with the banner (the app-wide rule).

### Categories

- **Data:** `GET /api/categories` (live categories).
- **Content:** a tile per category with its kind's drawing (the website's `kindFor` icon) and its name; each opens its Category list.
- **Header and lead (as built):** "Categories" and the website's lead "Pick a category to see its products.", shown while loading too.
- **Pictures:** no product pictures, as on the website. A category's own screen is a product list (below): covers only.
- **States:** loading skeleton tiles; error with **Try again**; offline, the cached list with the banner.

### Category, Brand and Search results (one list screen)

- **Data:** `GET /api/products` with `category`, `brand`, `search`, `sort`, `minPrice`, `maxPrice`, `page` and `perPage=20`.
  - The chips come from the categories, or from `GET /api/brands?category=<name>` (the brands in that category).
  - On a brand screen, the chips are the brand's categories (`GET /api/brands/<slug>`).
- **Search field:** "Search products...". The search runs once typing rests for 300 ms, and its value stays in the screen's route params.
- **Header, lead and count (as built):** the header is "Products", the category's or the brand's name (a brand's with its total, the sum of its categories). The lead: for all products "Browse our full range of quality stationery and general store items. Find everything you need for your home, office and school."; a category's or brand's description, else "Browse {category, in lower case} at Bharawan Di Hatti, Sahiwal." or "{brand} products at Bharawan Di Hatti, Sahiwal, by category.". A brand's category chips sit under "{brand} by category", the first "All categories" with the brand's total ("No {brand} products on sale right now" when it has none). "Showing {n} product(s)" counts the products shown so far, once the list's own answer is in.
- **Filters:**
  - category chips, brand chips, Sort, Price
  - behind a **Filters** button that shows a count badge and has `accessibilityState.expanded`, on every device (phone layout)
  - the sheet's words are the website's: "Filter by category" (the first chip "All products") and "Filter by brand" with an **All brands** link to Brands (not on a brand's page, whose sheet has neither: its categories are the "{brand} by category" chips)
  - **A category chosen in the sheet on all products filters this list in place**, in the Search tab (as built, `bdh-app/docs/plans/catalog-filters.md`); on a category's page it opens the chosen category's page instead. The website's `/products` category pills open the category's page, and its `/products?category=` redirects there; the products listed are the same. A brand's "{brand} by category" chips filter in place, as on the website.
- **Active filters:**
  - removable chips "Category: Pens ✕", "Brand: Dollar ✕", "Search: pen ✕", each with the accessible name "Remove filter Category: Pens"
  - **Clear filters** resets category, brand and search (and sort and price) to the all-products list
- **Filters combine (AND):** category + brand + search.
  - A brand with nothing in the category shows "No {brand} products in {category}".
  - Otherwise the empty list shows "No products found matching your search", "No products found in this price range" or "No products found", each with **Clear filters**.
- **Card / list view toggle:** remembered on the device.
- **Pictures:** every card (grid) and every row (list view) shows **one image, the product's cover** (`image`), the same for the Category, Brand and Search results screens. A product without a picture shows the placeholder. Covers load lazily as cells come near the screen ([NON_FUNCTIONAL.md](NON_FUNCTIONAL.md#images)).
- **States:**
  - **Loading:** skeleton cards. Then each well shows the placeholder until its cover arrives.
  - **Next page:** a footer spinner.
  - **Error:** the message plus **Try again**. A single cover that fails leaves its placeholder, without a message.
  - **Empty:** the empty messages above; no pictures.
  - **Offline:** cached first pages only, with the covers saved with them (others: the placeholder); a filter combination that isn't cached shows "This list isn't saved for offline use." plus Clear filters.

### Search (tab)

- Typing shows suggestions (`GET /api/products/search`, at most 8).
  - "Brands" rows: the brand and its first categories.
  - Product rows.
  - "View all results".
- **Search in** (decided: kept; it is the website's category and brand scoped search, which the website shows from 1024 px): All products, one category or one brand, chosen in a **filter bottom sheet** on phones (`03b-search-in.png`). The suggestions and "View all results" keep to that choice (`scopedSearchHref`).
- No recent searches: the website has none (decided).
- **Pictures:** each product suggestion row shows the product's cover (`image`) as a small square, or the placeholder; brand rows show no product picture. "View all results" opens the list screen above (covers only).
- **Offline:** suggestions are off. Results come only from cached lists, with the banner.

### Product

- **Data:** `GET /api/products/by-slug/<slug>?include_sizes=true` and `GET /api/products/<id>/related`.
- **Content:**
  - pictures (the gallery, below)
  - name and brand link
  - price, with the discount and savings when there is one
  - stock status
  - description
  - options: size, color swatches with the "Colors may vary" note when `colorDisclaimer`, and single / pack / bulk
  - quantity stepper
  - **Add to cart**
  - wishlist heart
  - share (the web link)
  - related products: a row of cards, each with its cover only
- **Picker rules** (`startingChoice`):
  - A size or color is preselected only when there is just one.
  - Add to cart stays disabled until each choice is made; the button reads "Choose size", "Choose color" or "Choose options".
  - A bulk quantity starts at its minimum.
- **Gallery** (the website's `ProductGallery` below 1024px, `lib/product-images.ts`):
  - **Order:** the cover first, then the other pictures in upload order: `images` when there are 2 or more, else `image` alone.
  - **Layout:** one square well, full width, that never changes size. One picture shows at a time; there are no thumbnails and no dots (the website's phone layout).
  - **Swipe** sideways to move one picture at a time. The gallery stops at the first and the last picture (no wrap).
  - **Counter** "2 / 5" bottom-right, from 2 pictures, announced as it changes ("Image 2 / 5").
  - **Zoom hint:** a magnifier bottom-left on each picture, also while it loads. It is absent for a product without pictures and on a picture that failed or isn't saved offline.
  - **Gestures:** the swipe belongs to the well only. A vertical drag scrolls the screen, and the iOS back swipe from the screen's left edge still goes back.
  - **Large view:** tap a picture to open it on the whole screen.
    - It shows the title "{name}, image 2 of 5", **Close**, the picture, and **Previous** / "2 / 5" / **Next** (44 pt buttons).
    - Previous and Next wrap around, as on the website: Next on 5 / 5 goes to 1 / 5.
    - Swiping sideways does the same as Previous and Next.
    - A tap zooms in around that spot (drag to look around) and another tap zooms out; pinch zooms too. A new picture opens unzoomed.
    - Close and the Android back button close it. The gallery is still on the picture that was tapped, as on the website, whichever one the large view ended on.
  - **Accessibility:** each picture's label is "{name}, image 2 of 5" (just the name for one picture); the well's hint is "Opens the picture large"; the counter is announced; with Reduce Motion, pictures change without the sliding animation.
  - **One picture:** no counter and no Previous / Next; the zoom hint shows and it still opens large.
  - **Five pictures** (the most): "1 / 5" to "5 / 5" (`10g-product-five-last.png`); the large view's Previous and Next go round all five.
  - **No picture:** the placeholder (the kind's tint and drawing), no hint, not tappable.
  - **Loading:** the counter, the zoom hint and the well show at once from the product's data; each picture shows the placeholder until it arrives (`10h-product-loading.png`). The cover loads first; the next picture loads once the cover has, and the others as they are swiped near.
  - **A picture that fails** (deleted, network error): the placeholder in its place, no hint on it; the counter still counts it, and the large view shows the placeholder for it.
- **States:**
  - **Out of stock:** button disabled, labelled "Out of stock".
  - **Loading:** a skeleton in sky soft (the well, the name, the price and the options), as `44-loading.png`, until the product's data arrives; then the gallery as above.
  - **Not found** (deleted, archived or draft products, and links to a slug that doesn't exist): the title **"Product not found"**, the message **"This product is no longer available."**, and the website's 404 buttons **Shop products** and **Go to the home page** (`46-product-not-found.png`). No gallery.
  - **Error:** the website's message (`lib/client/errors.ts`) and **Try again**, as on the list screens (`45-load-error.png`). No gallery.
  - **Offline:** the cached details with the banner. Add to cart still works, because the cart is on the device and is re-priced at checkout. The gallery shows the pictures already saved on the device (those seen before); a picture that never loaded shows the placeholder in its place, without the zoom hint, and the counter still counts it.

### Options sheet

- Opened by a card's quick-add when a choice is needed (the website's `options-dialog.tsx`): the product's cover, name and price at the top, then the same picker as the Product screen.
- **Pictures:** the cover only (`image`), or the placeholder. The sheet has no gallery; all the pictures are on the Product screen.

### Cart

- **Data:** cart lines on the device. Online, `POST /api/cart/quote` returns live prices, stock and per-line problems.
- **Content:**
  - lines: change the quantity (pack steps, bulk minimum) or remove
  - bill: Subtotal, Delivery charges ("At checkout" until a city is chosen there, "Free" from the free-delivery amount), Rounding adjustment (only when not ₨0), Total ("₨X + delivery" while the charge isn't known)
  - free-delivery hint ("Add ₨800 more for free delivery.") and minimum-order hint ("Add ₨200 more to reach the minimum order of ₨1,000.")
  - the website's notes: "Delivery: worked out at checkout from your city and your parcel's weight; free on orders of ₨4,000 or more", "Delivery will be available within 7 days", "Or pick up from our shop (Urdu Bazar, Sahiwal) for free", "Cash on delivery available"
  - **Proceed to checkout**
- **States:**
  - **Empty:** "Your cart is empty" and **Start shopping** (no pictures).
  - **Line problem:** the server's message under the line (for example "Only 3 pieces of "Pen" are available."), and checkout held.
  - **Below the minimum:** checkout held.
  - **Day off:** checkout held with the closure message.
  - **Offline:** the lines show with their last known prices, marked "Prices will be checked when you're online". **Checkout** is disabled with "You're offline. Connect to the internet to check prices and place your order."
- **Pictures:** each line shows one image: the picture saved with the line when it was added (the product's cover then, `CartItem.image`), exactly as the website's cart. It is **never replaced by the current cover**, even when the quote returns a different `image`. When that file is no longer available (or isn't saved offline), the placeholder shows, without an error.

### Checkout

Checkout is online only. If the connection drops on this screen, **Place order** is disabled with the same message as the cart. It follows the website's checkout since courier delivery (the website's `docs/DELIVERY_AND_GUEST_CHECKOUT.md`, December 2026): there is no map, delivery pin, place search, urgent delivery or delivery time any more, so designs 13 to 18 are older than this text, which wins where they differ (the other cards keep the designs' look).

1. **Your details:**
   - **Logged in:** name, phone and email filled from the account.
   - **Guest:** "No account needed. Have one? Log in"; name (2–100).
   - **Guest, remembered (as built, as the website):** after an order, this phone remembers the guest's name, phone, email, address and the delivery city last chosen, and fills them in next time; "Not you? Clear saved details" forgets them. Where they are kept: [DATA_AND_SECURITY.md](DATA_AND_SECURITY.md#mobile-authentication).
   - **Both (decided):** the **phone is required** and must be a valid Pakistani mobile ("0300 1234567"); the **email is optional**.
2. **Delivery or pickup \*** ("Delivery charges depend on your city and your parcel's weight. Pickup from Outlet 1 is free."):
   - **Delivery** ("To your address anywhere in Pakistan, by courier. Delivery will be available within 7 days.", its charge on the right once known, "Free" at 0):
     - **City \***: a searchable list of the courier's cities (`GET /api/cities`; "Choose your city", "Search cities...", "No city found. Choose the nearest city."). The city is sent as the list writes it.
     - **Address \*** (guests 10–500): "House #, street, area and a nearby landmark".
     - **Logged in:** the saved addresses, as the website's checkout handles them: pick one (it fills the address and its city), remove one (**Remove**), or tick "Save this address to my account" with "Name it" (at most 5). An address saved before cities, or whose city left the list, asks for the city again ("This saved address has no city yet: choose it here and we will save it with your address.") and the city is saved with it after the order. There is no separate address screen: the website has none (decided).
     - No cities at all (or the list can't be loaded): Delivery is off with "Delivery is not available right now, please choose Pickup." and Pickup is chosen.
   - **Pickup from shop** ("Collect it from Outlet 1, Urdu Bazar, Sahiwal. No delivery charge.", "Free"): the outlet ("Outlet 1, Urdu Bazar", its address, **Open in Google Maps**), the opening hours, and "We will call you when your order is ready to collect. Please bring your order number." No address or city.
3. **Bill:**
   - `POST /api/cart/quote` with the items, `deliveryType` and, for a delivery, the `city`.
   - The app shows the server's numbers only: "Delivery charges" reads "Choose your city" until there is one, then the charge or "Free"; for pickup "Free" with "Pickup from shop" under it. The free-delivery hint "Add ₨X more for free delivery." shows for a delivery below the free amount.
   - **Pictures (app-only presentation addition):** the order summary shows each line with one small image, the picture saved with its cart line (as in the Cart), or the placeholder. No extra API call; the quote's `image` isn't used for it. The website's checkout lists the lines without pictures; the thumbnail adds no step and changes nothing else.
4. **Instructions:** optional, at most 500 characters, with a counter.
5. **Payment:**
   - "Cash on delivery (COD)", "Pay when your order is delivered" (pickup: "Cash at pickup", "Pay when you collect your order").
   - "Bank card or bank account", "Easypaisa" and "JazzCash" (`lib/payments.ts`; those in `onlinePayments.methods`), each "…, on PayFast’s secure page.", appear only while `flags.onlinePayments` (`GET /api/app/config`) and `onlinePayments.enabled` (`GET /api/settings`) both say so. Cash on delivery stays chosen until the customer picks another.
   - With one of them chosen: the website's notice "After you place the order you go to PayFast to pay ₨1,171. Your card, bank or wallet details are entered there, never in this app. The order is held for you for 30 minutes while you pay." ("(Test mode: no real money is taken.)" in the sandbox), and the button reads **Place order and pay**.
6. **Place order:**
   - Asks `GET /api/ordering` (a day off stops it with the closure message) and the quote again first.
   - Sends `POST /api/orders` with `deliveryType`, the city and address for a delivery (none for pickup), the latest quote's `deliveryCharges`, and an `Idempotency-Key`; disables the button while it waits.
   - On a timeout or network error the app retries with the **same** key.
   - **201:** the confirmation screen. An online order: the Payment screen, which opens PayFast's page.
   - **422:** the server's messages appear at the top (for example "The delivery charge to Lahore is now ₨240.12. Please check your order and place it again."). With `code: store_closed` the closure is shown.
   - **429:** the server's message, with "Call or WhatsApp us".

### Payment (online orders)

The website's result page (`app/payment/[result]/client.tsx`), as an app screen. `/payment/<id>` is the app's own address: no page of the website has it, and no web link opens it.

- **Opening PayFast's page:** `POST /api/payments/start`, then its `redirectUrl` in the in-app browser. One tap is one attempt: the buttons wait while it starts, and a lost answer is asked for again with the same `Idempotency-Key`.
- **Back in the app**, however the browser closed: "Checking your payment…", and `POST /api/payments/status` with `check: true`. The browser's own result is never believed. With nothing heard of the attempt, the app asks once more 3 seconds later before it says "Payment not completed". While a payment is processing or can't be confirmed, it asks again by itself, less and less often (after 5, 10, 20 and 40 seconds, then every 2 minutes while the screen is in view).
- **What it shows**, for the order's number and total:

  | Payment                                   | Icon  | Title                                                    | Buttons                                                        |
  | ----------------------------------------- | ----- | -------------------------------------------------------- | -------------------------------------------------------------- |
  | paid                                      | tick  | Payment received                                         | View your order, Continue shopping                             |
  | the bank hasn't finished (`processing`)   | clock | Payment still processing                                 | Check again (no second payment is offered), View your order    |
  | PayFast couldn't be asked                 | clock | We couldn't confirm your payment yet                     | Check again (no second payment is offered), View your order    |
  | not completed (declined, cancelled, left) | cross | Payment not completed                                    | Try paying again (at most 5 attempts), Cancel the order        |
  | cancelled by the customer                 | cross | Order cancelled                                          | Go to your cart (as it was before checkout), Continue shopping |
  | its time ran out                          | cross | Payment expired (after a failed attempt: Payment failed) | Go to your cart, Continue shopping                             |

- **Cancel the order** asks first; the order's items go back into the cart, as on the website.
- **The app closed or killed meanwhile:** the order's number is kept on the phone until its payment is settled (never the payment's state). Opened again, the app asks where that payment stands and shows this screen. `bdh://payment/<id>`, the link on the page PayFast returns to, opens it too.
- **Offline:** "You're offline", and the payment is checked once the connection is back.

### Order confirmation

- Shows "Thank you! Order #123", the items, the bill, the delivery choice and the status. A pickup order's card is "Pickup from shop" with the outlet, its Google Maps link, the hours and the note; a delivery's is "Shipping address" with the address and city. The delivery row reads "Delivery" with "Normal delivery (within 7 days)" or "Pickup from shop"; its charge "Free (pickup)" for a pickup. Older orders keep "Delivery time slot" and "To be confirmed by the shop" when their charge was pending.
- **Pictures (app-only presentation addition):** each item shows one small image, the order item's `image` from the order answer (the picture saved with the order line, the cover when it was placed; it doesn't follow later cover changes), or the placeholder when it is null or the file is gone. No extra API call. The website lists the items without pictures.
- When WhatsApp confirmation is on (`whatsappConfirmation`), the order is still Pending and it isn't an online payment: the website's note "We'll send you a WhatsApp message to confirm your order. Tap **Confirm** and we'll get it ready."
- **Guest** (as the website, `21b-order-confirmation-guest-full.png`): no **View my orders**; instead the website's line "Keep this page's link to check your order later." and **Continue shopping**; "What happens next?" starts "Keep this page's link: it is how you can see your order again". **Copy link** is an app-only presentation need: the website shows its link `/order-confirmation/<id>#t=<token>` in the browser's address bar, which the app doesn't have, so the button copies that link (`expo-clipboard`) and says "Link copied". The order id and token are kept in secure store only so that a push about this order opens its confirmation. There is no list of guest orders (decided: the website has none).
- **States:** loading skeleton; a 404 (or a guest token that doesn't match) shows the website's **"Order not found"** with **Back to shopping**; a customer's link while logged out shows "Please log in to see this order." with **Log in**, then the order; other errors the message with **Try again**; offline, a customer's order opened before shows from the cache with the banner; a guest's confirmation is held in memory only, so after the app restarts it needs a connection ([NON_FUNCTIONAL.md](NON_FUNCTIONAL.md#what-is-cached-and-for-how-long)).
- **Notification permission:** the first time an order is placed, a short explainer appears ("Get updates when your order is confirmed, shipped and delivered"), with **Turn on** / **Not now**. The system prompt follows only after **Turn on**. It is never asked on first launch.

### My orders and Order details

- **Data:**
  - Logged in: `GET /api/orders?page=&perPage=10`, newest first. Guest orders are not listed (the website has no such list).
- **Pictures:** the list shows **no product pictures**, as on the website (decided). Order details show one small image per item, an **app-only presentation addition**: the item's `image` from the order answer (the cover when the order was placed), or the placeholder when it is null or the file is gone. No extra API call.
- **Each order:** number, date, item count, total (or "₨X + delivery"), and a status pill: Pending, Approved, On the way or Delivered (the status follows the courier's parcel once it is booked). An online order adds its payment's pill, as on the website: "Awaiting payment" or "Paid". One that was not paid shows "Payment expired", "Payment failed" or "Payment cancelled" instead of its status. A pickup order has a "Pickup" pill. A booked parcel adds a line "Leopards Courier · CN 123 · In transit · **Track**", as on the website.
- **Details** (the website's order page, `/order-confirmation/<id>`, as design 23 draws it):
  - items, bill, address (or "Pickup from shop" with the outlet), delivery, payment method, instructions
  - payment status (online orders); while it awaits its payment, "Pay online to confirm it: the order is held for you for a short while." and **Pay ₨X now**, which opens the Payment screen
  - "Your parcel", once booked: "Sent with Leopards Courier. Consignment number 123." (the number with **Copy**), the courier's events oldest first, and **Track your parcel**
  - **Track your order** on every delivery order (not pickup)
  - **Track**, **Track your parcel** and **Track your order** open the website's public tracking page (`/track?cn=<number>`, or `/track`) in the in-app browser: the app has no tracking screen of its own
- **States:**
  - **Empty:** "No orders yet" and **Start shopping**.
  - **Logged out:** opens Log in, then My orders (the website's `/login?redirect=/orders`).
  - **Offline:** the last loaded list with the banner; order details opened before show with the item pictures saved on the device (others: the placeholder).
  - **Loading / error:** skeleton cards, then the error message with **Try again**.

### Account

The tab gathers the website header's Account menu and its footer's links (`28-account.png`, `28-account-full.png`, `28b-account-logged-out.png`, `28b-account-logged-out-full.png`), in this order:

- **Logged out:**
  - a card "Log in to see your orders" with **Log in** and **Create account** (no My orders row, as the website's menu)
  - Wishlist (with its count), Notifications (NEW: the switch for this phone's guest-order pushes)
  - **Shop:** Stores and hours, Contact us, Rate us on Google, About BDH
  - **Help:** How to order, Track your order, FAQ, Shipping policy, Return & refund policy, Privacy policy, Terms & conditions (in-app browser; as built, the website footer's seven, in its order and words)
- **Logged in:**
  - name and contact details
  - **Account:** My orders, Wishlist, Change password, Notifications (on / off, and **Open settings** when the OS permission is off), **Log out**
  - **Shop** and **Help** as above
  - **Delete account** (NEW), last
- **Log in:**
  - email or phone, and password
  - errors appear inline ("Invalid email/phone number or password")
  - 429: "Too many attempts. Please wait a few minutes and try again."
- **Register:**
  - name, email, phone, address, password (≥ 8)
  - the server's `errors[]` appear under the fields
  - as on the website, the account works at once (no confirmation email today), and register is limited to 10 an hour per IP
- **Forgot password:** email. It always answers "If an account exists with that email, a reset link has been sent."
- **Reset password:** opened from the email link (deep link). New password ≥ 8 and its confirmation ("Passwords do not match."). The website's messages: an expired or used link gives "This password reset link is invalid or has expired. Please request a new one.", a link without its token "This password reset link is incomplete. Please request a new one."; **Back to log in** (and Forgot password from there), as on the website.
- **Delete account** (NEW):
  - asks for the password
  - says honestly what happens (decided: the account is disabled, and its email and phone are freed): "Your account will be closed: you won't be able to log in, and notifications will stop. Your email and phone number are removed from it, so you can use them again for a new account. Your orders keep the details you gave with them."
  - there is no way to re-enable it (the website has none); the same email or phone can register a **new** account
  - logs out and removes this phone's push token
  - shows "Your account has been closed."

### Wishlist

- Up to 100 items on the device; prices are refreshed with `GET /api/products?ids=…`.
- Products no longer sold are listed as "No longer available", with **Remove**.
- **Pictures:** each saved product shows its cover from the refreshed answer (`image`); a product no longer sold shows the picture saved with it, dimmed, or the placeholder. Offline, the saved picture.
- **Empty:** "Your wishlist is empty".
- **States:** "Loading your wishlist..." skeleton; an error shows the message with **Try again** above the saved items (they stay listed from the device); offline, the saved items with their saved pictures and no prices refreshed.

### Contact and Help

- **Contact form:** name, email, subject, message, all required (`POST /api/contact`; at most 100, 254, 150 and 5,000 characters; a valid email). **Call** and **WhatsApp** buttons, and the three outlets with "Open in Google Maps".
  - **Sent:** the server's message, else "Your message has been sent successfully!", and the form clears.
  - **Not sent** (500, 502, 503): "Your message couldn't be sent right now. Please try again later, or call or WhatsApp us on {the shop's number, `lib/store-contact.ts`: 0324 7888 628}." Other errors: the server's message (`lib/client/errors.ts`). 429: "Too many attempts. Please wait a few minutes and try again."
  - **Offline:** **Send message** disabled with the offline message; Call and WhatsApp still work.
- **Help:** How to order, Track your order, FAQ, Shipping policy, Return & refund policy, Privacy policy and Terms & conditions open the website pages in the in-app browser (as built: the website footer's Help column, in its order and words; `bdh-app/src/navigation/links.ts` `HELP_PAGES`). Track your order opens the website's `/track`, as the order screens do.

### Stores and hours

- `35-stores-hours.png`: the website's **Visit us** block and footer **Our locations** on one screen: the three outlets exactly as stored (`lib/store-contact.ts`: "Outlet 1, Urdu Bazar" and so on), each with **Open in Google Maps**; the opening hours from `GET /api/settings` (`storeHours`, the website's `lib/store-hours.ts` wording); **Call** and **Chat on WhatsApp** (the shop's number, `lib/store-contact.ts`: 0324 7888 628).
- Street addresses and exact pins: not stored on the website yet (owner's to-do); the screen shows only what is stored.
- **Offline:** the hours last fetched (cached 3 days), the outlets and the phone (fixed in the app).

### About BDH

- `36-about.png`: only text the website already shows: the logo, "Bharawan Di Hatti", "Kids, Toys & Stationery", the home hero's paragraph, the trust row, the outlets, the hours and the Help links. Nothing new is written for the app.

### Rate us on Google

- A row that opens the website footer's link (`STORE_CONTACT.reviewUrl` in `lib/store-contact.ts`) in the browser. No in-app review prompt.

## Main flows

1. **Browse:**
   - Home → category tile → Category list
   - → brand chip (category + brand) → Product → options → Add to cart
   - Home → brand chip → Brand screen → category chip → list
   - The steps are the website's. On the Product step, swiping the pictures and opening one large are optional and change nothing else.
2. **Search with filters:**
   - Search tab → type "pen" → "View all results" → Search results
   - → Filters → category "Stationery" and brand "Dollar" → results narrow → chips show
   - → ✕ on Brand → brand removed → **Clear filters** → all products, field empty
3. **Brand strip "+N":** Home → "+8 more" (12 brands on a phone) → Brands, all 12 listed.
4. **Cart to order (customer):**
   - Cart → Checkout → Delivery → saved address (its city) → bill from the server
   - → COD → Place order → Confirmation → notification explainer
5. **Cart to order (guest):** as flow 4 with the guest details (a city from the list and the address, or Pickup from shop), ending on the confirmation ("Keep this page's link…", **Copy link**). The token is kept on the device only for push.
6. **Order tracking:**
   - a push "Your order #123 is on the way" → tap → Order details
   - or Account → My orders → order
7. **Account:** Register → logged in → Change password → Log out → Forgot password → email link → app Reset password → Log in.
8. **Offline:**
   - plane mode → Home shows saved items with the banner
   - a product viewed earlier opens
   - Add to cart works
   - Checkout is disabled with its message
   - back online → banner gone, the cart re-priced

## Permission moments

| Permission                                   | Asked when                                                                           | If denied                                                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notifications                                | After the explainer on the first order confirmation, or from Account → Notifications | No push. Account → Notifications says "Notifications are off in your phone's settings" and offers **Open settings**. Never asked again automatically. |
| Location, camera, photos, contacts, tracking | Never (delivery is to a city chosen from a list; there is no map)                    | Not used                                                                                                                                              |
