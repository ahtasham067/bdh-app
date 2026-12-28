# BDH customer app: readiness audit

> **Historical (21 November 2026).** This audit describes the documents and the website as they were then. The server milestones and the app have since been built and merged; see the note at the top of the other files, and `bdh-app`'s `docs/AUTOPILOT_STATE.md`. Its statuses ("Server work first", the share left to build) are not current.

Audited on 21 November 2026, as the developer who must build the app from these documents alone. Sources: every file in `docs/APP` and `docs/APP/design`, checked against the website's `main` at d0cd952 (read only, `git show origin/main:<path>`).

**Status values:**

- **Ready now:** buildable and testable today against the existing server.
- **Server work first:** needs a NEW change in the website repo ([STACK_AND_PLAN.md](STACK_AND_PLAN.md#server-milestones-website-repo)).
- **Owner:** blocked by something only the owner can do ([YOU_MUST_DO.md](YOU_MUST_DO.md)).
- **Unclear:** not decided yet.

"Fixed in this audit" means the gap was closed in the documents or designs by the commits that added this file.

## Verdict

- **Can the app be built end to end from these documents?** The **code**, yes: every screen, rule, endpoint, field, state, error and acceptance test is specified, and the two open questions don't block milestones M1 to M5. **A store release, no:** it needs the server milestones M0a to M0f and the owner's accounts, keys and verifications first.
- **Executable now:** **62 of the 73 features** in [FEATURES.md](FEATURES.md) (**85%**) can be built and accepted today against the existing server. **9 (12%)** need server work first (4 of them can be built now with today's behaviour and finished after their milestone). **2 (3%)** are "later" and stay switched off (PayFast, Leopards). Leaving the two later ones out of the first release: 62 of 71, **87%**.
- **Not 100%:** the missing 13 to 15% is the NEW server work below, plus the owner items. Nothing in the app may be released before M0a to M0d and M0f are live.

| Count | Features                                                                                                                              | Status                                                                 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 62    | Everything marked Exists or Flag (live), plus the app-only Share and "disabled offline"                                               | Ready now                                                              |
| 4     | Reset link opening the app (M0f), push link for a guest order (M0d), idempotent Place order (M0b), phone required for customers (M0b) | Server work first (build now, finish after the milestone); M0d is live |
| 5     | `GET /api/me` (M0a), update prompts (M0a), Delete my account (M0c), push (M0d), notification settings (M0d)                           | Server work first; M0d is live                                         |
| 2     | Online payments (PayFast), courier tracking (Leopards)                                                                                | Later, behind their flags                                              |

## 1. Product pictures (multiple images) in the pack

The website's model (`lib/product-images.ts`, `lib/server/backend/product-gallery.ts`, migration `20261119000001_product_images.sql`): 0 to 5 pictures, exactly one cover, the cover mirrored to `products.image_file_url`; details add `images` only with 2 or more.

### Per file

| File                     | Status  | Proof                                                                                                                                                                                                           |
| ------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FEATURES.md              | Present | § Product: the gallery row and the "cover only, one image per product" row; "Product picture rules"; § Admin: "Product pictures"                                                                                |
| SCREENS_AND_FLOWS.md     | Present | § "Product pictures (every screen)"; a **Pictures** line on every screen; § Product → **Gallery** (order, swipe, "2 / 5", zoom hint, large view, one / five / none, loading, failure, offline)                  |
| API_CONTRACT.md          | Present | § "Product pictures": which answer carries which picture, the JSON sample, cover, sizes, what isn't sent; § "Not for the app" lists the admin picture routes                                                    |
| openapi.yaml             | Present | `Product.image`, `ProductImage {id, url, isCover}`, `ProductDetail.images` (2 to 5, only on details), `CartQuoteLine.image` and `OrderItem.image` nullable                                                      |
| BUSINESS_RULES.md        | Present | § "Product pictures"                                                                                                                                                                                            |
| DATA_AND_SECURITY.md     | Present | § "Product pictures": what the client can read, RLS on `product_images`, gaps P1 to P4                                                                                                                          |
| NON_FUNCTIONAL.md        | Present | § Offline and cache → Images (150 MB, what is saved); § Images (sizes per screen, lazy loading, gallery prefetch, budgets, offline, missing files, placeholder)                                                 |
| TEST_PLAN.md             | Present | `product-images` port row (`product-gallery.yaml`); "Pictures:" rows for cover on cards, cover change, gallery, five, one, none, cover deleted, missing files, orders, offline, sizes, cache cap, accessibility |
| design/DESIGN_HANDOFF.md | Present | "Photos" rule (one image per card, row and line); Components → React Native: product images and gallery; screen rows 10, 10c to 10h                                                                             |
| design/COVERAGE.md       | Present | § Product: pictures rows (five, last of five, one, none, loading, large view, offline, cover only on every list and line, no pictures on My orders and the directories); § Rules: "Product pictures"            |

### Per design

| Check                                                     | Status  | PNG                                                                                                                                                                                                                                    |
| --------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gallery counter "1 / 5"                                   | Present | `10-product.png`                                                                                                                                                                                                                       |
| Zoom hint                                                 | Present | `10-product.png`, `10c-product-one-picture.png`                                                                                                                                                                                        |
| One image (no counter, hint shown)                        | Present | `10c-product-one-picture.png`                                                                                                                                                                                                          |
| Five images, last one "5 / 5"                             | Present | `10g-product-five-last.png`                                                                                                                                                                                                            |
| No image: placeholder, no hint                            | Present | `10d-product-no-picture.png`, `10b-product-bulk.png`                                                                                                                                                                                   |
| Large view "2 / 5", previous / next, tap or pinch to zoom | Present | `10e-product-zoom.png`                                                                                                                                                                                                                 |
| Offline: unsaved picture = placeholder without hint       | Present | `10f-product-offline.png`                                                                                                                                                                                                              |
| Loading                                                   | Present | `10h-product-loading.png`                                                                                                                                                                                                              |
| Cover only on cards and rows                              | Present | Home `02-home-full.png`, Search `03-search.png`, results `05-results.png`, Category `08-category.png` / `08b-list-view.png`, Brand `09-brand.png`, related `10-product-full.png`, options `11-options.png`, wishlist `33-wishlist.png` |
| Cover saved with the line                                 | Present | Cart `12-cart.png`, Checkout summary `13-checkout-full.png`, Order confirmation `21-order-confirmation.png` and `21b-order-confirmation-guest-full.png`, Order details `23-order-detail.png`                                           |
| No product pictures (as the website)                      | Present | My orders `22-orders.png`; Categories `06-categories.png` (kind drawings); Brands `07-brands.png` (logos). Decided again on 21 Nov 2026 for the orders list                                                                            |
| Contact sheets and PDF include them                       | Present | `contact-sheet-A.png`, `contact-sheet-B.png`; `BDH-app-designs.pdf` (99 pages), re-exported in this audit                                                                                                                              |

### API shape against the website

| Point                           | Docs                                                   | Website (`main`)                                                           | Difference                                      |
| ------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------- |
| Cover                           | `image` is the cover; no separate cover field          | `productJson` `image: image_file_url ?? image ?? /products/<name>.jpg`     | None                                            |
| All pictures                    | `images: [{ id, url, isCover }]`, 2 to 5, details only | `galleryField()`: only when more than 1, in `show` and `showBySlug`        | None                                            |
| Order                           | Cover first, then upload order                         | `coverFirst()` (cover, then `position`)                                    | None                                            |
| Cover flag                      | `isCover`                                              | `isCover` (`is_cover` in the table)                                        | None                                            |
| Size variants                   | None from the server; `cloudinaryUrl` widths           | One URL per picture; `lib/images.ts` `f_auto,q_auto,c_limit,w_<n>`         | None                                            |
| Hidden fields                   | No `position`, `public_id` for customers               | `position` only in the admin's `GET /products/:id/images`                  | None                                            |
| Quote and order lines           | `lines[].image`, `items[].image`, nullable             | `pricing.ts` `image_file_url ?? image ?? null`; `order_items.image` stored | None                                            |
| 404 of `GET /api/products/{id}` | Generic not-found                                      | The route handler answers `{ "error": "Product not found" }`               | **Fixed in this audit** (API_CONTRACT, openapi) |
| Operation count                 | "40 operations: 35 exist"                              | openapi.yaml holds 39: 34 exist, 5 proposed                                | **Fixed in this audit**                         |

## 2. Earlier decisions: applied everywhere?

| Decision                                                         | Status                     | Where (and fix)                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No cancel option, no cancelled push                              | Applied                    | FEATURES owner decisions; BUSINESS_RULES § Order statuses; API_CONTRACT § 2 events (no cancel event), § 7; COVERAGE "Not in the designs"; `00b` "no Cancelled pill". `cancelled` appears only as PayFast's unpaid-order API value, shown "Payment expired" (later) |
| WhatsApp message is a confirmation only                          | Applied, wording **fixed** | BUSINESS_RULES § WhatsApp; API_CONTRACT § 11 (M0e, done). SCREENS_AND_FLOWS and FEATURES now use the website's note "We'll send you a WhatsApp message to confirm your order. Tap Confirm and we'll get it ready."                                                 |
| Email optional, phone mandatory for ordering                     | Applied                    | FEATURES, BUSINESS_RULES § Phone and email, SCREENS § Checkout, API_CONTRACT § 8 (M0b), designs 13, 14, 14b                                                                                                                                                        |
| Guest checkout kept                                              | Applied, design **added**  | `14-checkout-guest-full.png`; NEW `21b-order-confirmation-guest-full.png`, flow 5 ends there                                                                                                                                                                       |
| Delete account = disable; same email or phone may register again | Applied                    | FEATURES, SCREENS § Account, API_CONTRACT § 4 (M0c), DATA_AND_SECURITY risk 3, YOU_MUST_DO, `32-delete-account.png`                                                                                                                                                |
| Outlet names as stored                                           | Applied                    | "Outlet 1, Urdu Bazar", "Outlet 2, Pakpattan Bazar", "Outlet 3, Sadar Bazar" in YOU_MUST_DO § 5, the design kit (`OUTLETS`), SCREENS § Stores and hours                                                                                                            |
| No "Guest orders on this phone"                                  | Applied                    | SCREENS, FEATURES, COVERAGE, `22-orders.png`, `28b-account-logged-out.png`                                                                                                                                                                                         |
| No "Recent searches"                                             | Applied                    | SCREENS § Search, COVERAGE                                                                                                                                                                                                                                         |
| No separate "Saved addresses" screen (the website has none)      | Applied, tree **fixed**    | SCREENS § Checkout; STACK_AND_PLAN's project tree no longer lists `account/addresses`                                                                                                                                                                              |
| "Search in" kept, as a filter sheet                              | Applied                    | SCREENS § Search, `03b-search-in.png`, DESIGN_HANDOFF difference 3                                                                                                                                                                                                 |
| Home deal card follows the website's phone layout                | Applied                    | The website hides it below 1280 px (`max-xl:hidden` in `components/home/hero.tsx`); `02-home.png` shows the phone hero with its 3-cover collage                                                                                                                    |
| Play Console: owner's personal account, Google's current rules   | Applied                    | YOU_MUST_DO § 2 (identity, Android device, contact phone, 12 testers for 14 days in a row, Apply for production)                                                                                                                                                   |
| Crash alerts to ahtasham067@gmail.com                            | Applied                    | NON_FUNCTIONAL § Crash and error reporting, YOU_MUST_DO § 6, FEATURES                                                                                                                                                                                              |
| Colour and brand lock                                            | Applied                    | The renderer refuses any colour the website doesn't define; tokens from `app/globals.css` + `app/theme-pastel.css`; logo from `lib/logo-mark.ts`                                                                                                                   |
| No admin screens                                                 | Applied                    | FEATURES § Admin, API_CONTRACT § Not for the app, COVERAGE                                                                                                                                                                                                         |

## 3. Gaps found and their status

### Fixed in this audit

| #   | Item                               | Gap                                                                                                                                     | Fix                                                                                                                |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| F1  | Home without brands                | `02b-home-no-brands.png` was byte-identical to `02-home.png` (the strip sits below the first screen)                                    | Rendered as the whole scroll                                                                                       |
| F2  | Account "Shop" links               | Designs showed Stores and hours, Rate us on Google, About BDH; no doc listed them                                                       | SCREENS sitemap, § Account, new § Stores and hours, § About BDH, § Rate us on Google; FEATURES rows; COVERAGE rows |
| F3  | Logged-out Account                 | No Privacy policy, Return policy, Rate us on Google or Notifications (guests get pushes; FEATURES says "Customer or Anyone")            | `28b-account-logged-out.png` and `-full.png` redrawn; SCREENS § Account                                            |
| F4  | Guest confirmation                 | No design; flow 5 ended on the customer version                                                                                         | `21b-order-confirmation-guest-full.png`; flow 5; DESIGN_HANDOFF, COVERAGE                                          |
| F5  | Copy link                          | Described as the website's; the website has none (the address bar holds the link)                                                       | Marked as an app-only presentation need, with "Link copied"                                                        |
| F6  | WhatsApp note                      | SCREENS said "We've sent a WhatsApp message to 03XX…", unlike the website and the design                                                | The website's wording and condition                                                                                |
| F7  | Reset password                     | "Send a new link" button and a raw server message; the website has neither                                                              | The website's messages and **Back to log in**                                                                      |
| F8  | "Clear saved data"                 | In NON_FUNCTIONAL and TEST_PLAN only: in no design and not on the website                                                               | Removed; caches stay bounded by caps and the 30-day rule                                                           |
| F9  | Missing states                     | Brands, Wishlist, Contact, Order confirmation and forms had no loading, error or offline states                                         | SCREENS "App-wide states" rule plus each screen's states, with the website's texts; TEST_PLAN rows                 |
| F10 | Library choices                    | "`@gorhom/bottom-sheet` (or `Modal`)", "`react-native-svg` or `lucide-react-native`", "paging `FlatList` (or pager-view)", "Ajv or Zod" | One each (STACK_AND_PLAN, DESIGN_HANDOFF)                                                                          |
| F11 | Gallery zoom                       | A `ScrollView`'s `maximumZoomScale` zooms on iOS only                                                                                   | `react-native-gesture-handler` + `react-native-reanimated` on both                                                 |
| F12 | Environment variables              | No list of the app's or the NEW server variables                                                                                        | STACK_AND_PLAN § Environment variables; YOU_MUST_DO section 9                                                      |
| F13 | Idempotent guest replay            | "stored encrypted **or** replayed from the device's own copy": the device has no copy when the first answer was lost                    | Stored encrypted for 24 h with `IDEMPOTENCY_SECRET`                                                                |
| F14 | `/api/app/config`, universal links | "from env per platform" without names; how the association file is served                                                               | Variable names; a route handler with `APPLE_TEAM_ID`; `assetlinks.json` stays static                               |
| F15 | Push unsubscribe path              | `ExponentPushToken[…]` in a path segment                                                                                                | URL-encoded (API_CONTRACT, openapi)                                                                                |
| F16 | Vendored helpers                   | The list lacked `lib/client/errors.ts`, `lib/product-images.ts`, `lib/store-contact.ts`, `lib/store-hours.ts`, `lib/brand.ts`           | Added to STACK_AND_PLAN                                                                                            |
| F17 | "staging" profile                  | `eas.json` named a staging backend that doesn't exist                                                                                   | Profiles defined; `preview` recorded as an open question                                                           |
| F18 | Phones and the test stack          | The test stack listens on `127.0.0.1` only                                                                                              | Emulator `10.0.2.2`, Android phone `adb reverse`; iPhone needs `PARITY_NEXT_HOST` (M0a)                            |
| F19 | M0 as one block                    | One 3-week row with no order                                                                                                            | M0a to M0f with goals, exit checks and estimates                                                                   |
| F20 | Smaller fixes                      | Dangling "see question 1 / 4" in YOU_MUST_DO; a broken row in DESIGN_HANDOFF's differences table; operation count                       | Fixed                                                                                                              |

### Needs website server work first

| #   | Item                                       | Exact gap                                                                             | Fix (milestone)                                                       |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| S1  | `perPage` cap                              | No maximum on `/api/products` and `/api/orders`                                       | 100 without an admin token (M0a)                                      |
| S2  | App identity and updates                   | `X-App-*` not logged; no `GET /api/app/config`                                        | M0a                                                                   |
| S3  | Session restore                            | No `GET /api/me`                                                                      | M0a                                                                   |
| S4  | Server error emails                        | No Sentry on the website                                                              | M0a (needs the owner's Sentry account)                                |
| S5  | iPhone against the test stack              | Next binds `127.0.0.1`                                                                | `PARITY_NEXT_HOST` (M0a)                                              |
| S6  | Duplicate orders on retry                  | No `Idempotency-Key`                                                                  | `order_requests` + replay (M0b)                                       |
| S7  | Phone on customer orders                   | Logged-in checkout needs an email and doesn't check the phone                         | M0b (API and website checkout)                                        |
| S8  | Delivered is final                         | `PATCH /orders/:id` can change a delivered order                                      | API check + trigger (M0b)                                             |
| S9  | Delete my account                          | No `DELETE /api/account`, `users.disabled_at`, `/account/delete`, privacy-policy text | M0c                                                                   |
| S10 | Push                                       | Done: tables, endpoints, sender, event hooks and the test mock (PRs #31 and #33)      | M0d, live; sends once `EXPO_ACCESS_TOKEN` is set in production        |
| S11 | WhatsApp Confirm-only                      | Done: one Confirm button, template `order_confirmation_v2` (PR #33)                   | M0e, live; the template is approved                                   |
| S12 | Links open the app                         | No `apple-app-site-association`; `assetlinks.json` is `[]`                            | M0f (needs domain, Team ID, Play SHA-256)                             |
| S13 | Picture files used by orders (recommended) | Deleting a picture can break order, cart and wishlist thumbnails                      | Follow-up S1 in API_CONTRACT; the app shows the placeholder meanwhile |

### Blocked by the owner

| #   | Item                              | Exact gap                                                                                                      | Fix                                                                    |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| O1  | Production site address           | `NEXT_PUBLIC_SITE_URL` unknown; the docs use `www.example.com`, the help-browser design `bdh.example.com`      | Owner gives the domain (open question 2)                               |
| O2  | Test backend for `preview` builds | No staging project; the owner chose "decide later"                                                             | Owner decides before the first closed-test build (open question 1)     |
| O3  | Apple Developer Program, Team ID  | Needed for any iPhone build, APNs and universal links                                                          | YOU_MUST_DO section 1                                                  |
| O4  | Play Console                      | Identity, Android device and contact phone verifications unfinished; no app yet; 12 testers for 14 days needed | YOU_MUST_DO section 2                                                  |
| O5  | Expo, Firebase, APNs keys         | Accounts and keys not created                                                                                  | YOU_MUST_DO section 1; names in STACK_AND_PLAN § Environment variables |
| O6  | Sentry                            | Account and two projects not created                                                                           | YOU_MUST_DO section 6                                                  |
| O7  | Contact form inbox                | `CONTACT_EMAIL_TO` empty: the contact form answers "couldn't be sent"                                          | Set it with `RESEND_API_KEY` and `EMAIL_FROM` in Vercel                |
| O8  | Shop pin, outlet street addresses | `STORE_PIN` is a placeholder; outlet pins unconfirmed; no street addresses                                     | Owner; the app shows only what is stored meanwhile                     |
| O9  | Supabase Auth switches            | The live sign-up and confirm-email values aren't visible from the repo                                         | Read only, YOU_MUST_DO section 3                                       |
| O10 | Store material                    | Listings, screenshots, privacy forms, App Review demo account                                                  | YOU_MUST_DO section 7 (the developer drafts the text)                  |
| O11 | WhatsApp template                 | Done: Meta approved `order_confirmation_v2`                                                                    | Keep the older `order_confirmation` approved for a rollback            |

### Unclear

| #   | Item              | Exact gap  | Fix                                                                      |
| --- | ----------------- | ---------- | ------------------------------------------------------------------------ |
| U1  | `preview` backend | Same as O2 | Owner's choice: the live site with rules for testers, or a staging stack |

Nothing else is left unclear: every other "or", placeholder and TODO in the pack is either decided above or an owner input.

## 4. Risks (decided, not gaps)

- **Disabling is not deleting** for Apple and Google: review may refuse the app. The owner accepted the risk on 20 November 2026 ([API_CONTRACT.md](API_CONTRACT.md#4-delete-apiaccount)).
- **Carrier NAT and per-IP limits:** many phones share one address in Pakistan; the app backs off on 429 and never loops ([DATA_AND_SECURITY.md](DATA_AND_SECURITY.md#rate-limiting-server-per-route-handler)).
- **Closed-test orders on the live site** if O2 chooses the live site: orders can't be cancelled, so testers must not place real orders.

## 5. Assumptions

1. The website's `main` at d0cd952 is the truth for every shape, rule and text; later website changes are additive (API_CONTRACT § Compatibility).
2. Expo SDK 58 (React Native 0.88; iOS 16.4+, Android 7 / API 24, compileSdk 37, targetSdk 36, Xcode 26.4, Node ≥ 22.13), as published by Expo on 15 to 16 October 2026; a newer SDK at build time is adopted only by a deliberate upgrade.
3. The developer works on Linux: iOS builds and iOS Maestro runs happen on EAS (macOS) and on a registered iPhone.
4. The 150 MB image cache is set in native code and confirmed in the first build (NON_FUNCTIONAL); until then the 30-day rule bounds it.
5. Cloudinary's strict transformations stay as they are (not checked by the owner's choice); the app uses only the website's eight widths.
6. Google Play's personal-account rules are as read on 20 November 2026; the Console is the final word.
7. The parity baseline stays 176 match / 125 expected / 0 diff / 16 skipped, plus the differences recorded by M0a and M0b.
8. Real product photos replace the striped stand-ins in the designs; layout and sizes don't change.

## 6. Open questions for the owner

1. **Test backend for `preview` builds:** the live site (testers browse; only you place real COD test orders) or a staging stack? Needed before the first closed-test build ([YOU_MUST_DO.md](YOU_MUST_DO.md#remaining-open-questions)).
2. **The production site address** (`NEXT_PUBLIC_SITE_URL`): needed for links that open the app (M0f), the store listings and the privacy URL.
