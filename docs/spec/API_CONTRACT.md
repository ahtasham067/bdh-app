# BDH customer app: API contract

> **As built (28 December 2026).** This specification was written before the app was built (November 2026). The app is now built and merged in `bdh-app` (M1 to M6, then the parity work A1 to A9b), and so are the server milestones in this repository (M0a to M0f, then W1 to W7). **"NEW"** marks what was new when the spec was written: every such server change is built, and some need the owner's settings before they work: push sends nothing until `EXPO_ACCESS_TOKEN` is set; the server ignores `Idempotency-Key` until `IDEMPOTENCY_SECRET` is set; the update prompts need the app-version variables (`APP_IOS_*` and `APP_ANDROID_*`: minimum, latest, store link); and app links open the app only once the domain, `APPLE_TEAM_ID` and the Play SHA-256 are set (`public/.well-known/assetlinks.json` is `[]`). `GET /api/app/config` also returns the shop's contact, which the app doesn't use: it shows the contact from its vendored `lib/store-contact.ts`. **Nothing has run on a phone yet:** the device matrix, the Maestro flows and the release gate ([TEST_PLAN.md](TEST_PLAN.md#release-gate)) are still to do. What was built and decided: `bdh-app`'s README and `docs/AUTOPILOT_STATE.md` (up to date since the app's A10); the owner's current steps, in order: `bdh-app/docs/YOU_MUST_DO.md`. Where a sentence below says "as built", it describes the app as it is.

The app calls the website's own route handlers (`/api/*`, `app/api/**/route.ts`). These run the same server logic (`lib/server/backend/`) on the same Supabase database. The app never talks to Supabase directly and ships no Supabase key ([DATA_AND_SECURITY.md](DATA_AND_SECURITY.md)).

The machine-readable contract is [openapi.yaml](openapi.yaml) (OpenAPI 3.1). It covers 39 operations, all existing: none is marked `x-status: proposed` any more. The server milestones are built (see the note above). Delivery follows the website's courier delivery (December 2026): a city from `GET /api/cities`, or pickup from the shop; the place search, the delivery pin and urgent delivery are gone. The `bdh-app` repo generates its types from it ([STACK_AND_PLAN.md](STACK_AND_PLAN.md)).

## Server actions

**There are none.** `grep "use server"` finds 0. The website's pages call `/api/*` with `fetch`. The server-rendered pages also load data through `lib/server/storefront.ts`, and every one of those loaders has a REST endpoint the app can use:

| Server loader (`lib/server/storefront.ts`)      | Used by                  | REST endpoint for the app                                              |
| ----------------------------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| `liveCategories`                                | home, categories, header | `GET /api/categories`                                                  |
| `firstProductPage(category, brand, sort, …)`    | lists                    | `GET /api/products?category=&brand=&sort=&minPrice=&maxPrice=&search=` |
| `allBrands`                                     | home, brands             | `GET /api/brands`                                                      |
| `brandsInCategory`                              | category page            | `GET /api/brands?category=<name>`                                      |
| `brandBySlug`                                   | brand page               | `GET /api/brands/<slug>`                                               |
| `relatedProducts`                               | product page             | `GET /api/products/<id>/related`                                       |
| `featuredProducts`                              | home                     | `GET /api/products?featured=true`                                      |
| `storeSettings`, `orderCutoffMinutes`           | FAQ, contact             | `GET /api/settings`, `GET /api/ordering`                               |
| product page (`backendFetch /products/by-slug`) | product page             | `GET /api/products/by-slug/<slug>?include_sizes=true`                  |

So nothing has to be exposed for parity. The NEW endpoints below exist only for app needs: push, account deletion (disabling), safe retries and version checks.

## Rules for every call

- **Base URL:** the site's address (`NEXT_PUBLIC_SITE_URL`, set per build profile). The test stack is `http://127.0.0.1:3100`. As built, `EXPO_PUBLIC_API_BASE_URL` may also be `https://api.<domain>`, a second domain of the same deployment; the app then takes the website's own address for its pages and shared links from `EXPO_PUBLIC_SITE_URL`. App links stay on the website's host.
- **Headers:**
  - Send `Accept: application/json` exactly. With a list that holds `*/*` (fetch's default), a 404 or 500 from the backend comes back as an empty HTML body (`lib/server/backend/http.ts`, `acceptsJson`).
  - Send `Content-Type: application/json` on bodies.
  - NEW: send `X-App-Platform: ios|android` and `X-App-Version: 1.2.0` on every call. The server logs them, uses them for versioning ([below](#api-versioning-and-the-90-day-support-window)), and an order placed with `X-App-Platform` sends Meta no Conversions API Purchase (the app does no tracking, [DATA_AND_SECURITY.md](DATA_AND_SECURITY.md#privacy)); nothing else changes.
- **Auth:** `Authorization: Bearer <token>` for a logged-in customer.
  - Guest orders prove themselves with `guestToken` in the request **body**, never in a URL.
  - **Refresh:** refresh 60 s before `expiresAt` with `POST /api/auth/refresh`, the way `lib/client/auth-session.ts` does. On a 401, refresh once and retry once; after that, send the customer to log in.
  - Refresh tokens rotate, with a 10 s reuse window, so only one refresh may run at a time.
- **Errors** keep the Rails shapes. The app reads, in this order:
  - `errors[]`: show them all
  - `message`
  - `error`
  - the HTTP status

  | Shape                                             | When                                                                                                               |
  | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
  | `{ "error": "Unauthorized" }` 401                 | no or bad token (backend)                                                                                          |
  | `{ "message": "…" }`                              | route-handler errors and most 4xx (login, reset, contact)                                                          |
  | `{ "errors": ["…"] }` 422                         | Rails validations (register, order validation)                                                                     |
  | `{ "message", "errors": [] }` 422                 | order refusals, addresses                                                                                          |
  | `{ "message", "errors", "code" }` 422             | order refused by the schedule: `code` `store_closed` or `slot_unavailable`                                         |
  | `{ "message", "code" }` 409 / 502                 | payments: `payments_off`, `already_paid`, `not_payable`, `method_off`, `too_many_attempts`, `provider_unavailable` |
  | `{ "message", "error": "Too Many Requests" }` 429 | rate limited; header `Retry-After` (seconds)                                                                       |
  | `{ "status": 404, "error": "Not Found" }`         | an unknown record (with the JSON Accept header)                                                                    |

- **Money.** All calculation stays on the server. Product prices are decimal **strings** (`"150.0"`). Quote and order totals are numbers.
  - The app never adds up a bill: it shows the numbers from `POST /api/cart/quote` before the order and from the order afterwards.
  - Money is formatted as `lib/currency.ts` does: ₨, thousands separators, and paisa shown only when there are some.
- **Paging:** `page` from 1. Send `perPage=20` for products and `perPage=10` for orders. The server caps it at 100 without an admin token (built in M0a, `lib/server/page-size.ts`; [server work 9](#9-a-perpage-cap)).
- **Compatibility:**
  - Responses only ever gain optional fields. Many appear only when they apply (`brand`, `colors`, `sellPack`, `roundingAdjustment`, `paymentStatus`, `shipment`…), so decode them leniently.
  - Ignore unknown fields.
  - Treat a missing optional field as "not applicable".
  - Unknown enum values, such as a new order status, show as a neutral label instead of crashing.

## API versioning and the 90-day support window

Decided by the owner:

- **Support window:** every app version keeps working for **at least 90 days after a newer version is released**.
- **Update prompts:**
  - A newer version gives a **soft** "Update available" prompt. It can be dismissed and is shown once per new version.
  - A **forced** update is only for a critical security fix, or a breaking API change that can't be served side by side.
- **Within v1 (today's `/api/*`), changes are additive only:**
  - new optional fields
  - new endpoints
  - new enum values that old apps show neutrally
  - Nothing is renamed, removed or retyped. The parity golden master already guards the shapes the website uses.
- **A breaking change ships as a new versioned route** (`/api/v2/<resource>`) beside the old one:
  - New app versions use v2.
  - The v1 route stays until no supported app version calls it. That is at least 90 days after the release of the first app version that stops using it, checked in the logs by `X-App-Version`.
- **`GET /api/app/config`** (NEW) tells the app:
  - `latestVersion`: the soft prompt
  - `minimumVersion`: the forced update. It is raised only for the two cases above, and never to a version released less than 90 days ago, except for a critical security fix.
  - `message`: an optional text for the forced update
- **Forced update:** browsing and orders already placed still show, but checkout is blocked with "Please update the app to place an order." and a store link.

## Endpoints the app uses

Full shapes are in [openapi.yaml](openapi.yaml). "Limit" is the rate limit in `lib/server/rate-limit.ts`.

| Group    | Method and path                                                                                     | Auth                     | Notes                                                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog  | `GET /api/products`                                                                                 | none                     | Filters AND together: `category` (name), `brand` (slug), `search`, `sort`, `minPrice`, `maxPrice`, `featured`, `ids` (≤ 100), `include_sizes` |
| Catalog  | `GET /api/products/search?q=&limit=&category=&brand=`                                               | none                     | Suggestions; `limit` 1–20 (8 by default)                                                                                                      |
| Catalog  | `GET /api/products/by-slug/{slug}?include_sizes=true`                                               | none                     | The product screen: `image` is the cover; `images` lists every picture, cover first, when there are 2 or more ([pictures](#product-pictures)) |
| Catalog  | `GET /api/products/{id}`                                                                            | none                     | By id (deep links with an id); `images` as by slug. Its 404 body is the route handler's own `{ "error": "Product not found" }`                |
| Catalog  | `GET /api/products/{id}/related`                                                                    | none                     | `{ success, data: Product[] }`, up to 12                                                                                                      |
| Catalog  | `GET /api/categories`, `GET /api/categories/{id}`                                                   | none                     | Live categories only                                                                                                                          |
| Catalog  | `GET /api/brands[?category=][&search=]`, `GET /api/brands/{slug}`                                   | none                     | Customers get active brands only; show those with `productCount > 0`                                                                          |
| Store    | `GET /api/settings`                                                                                 | none                     | Free-delivery amount, minimum order, hours, the pickup outlet and **flags**: `onlinePayments`, `whatsappConfirmation`                         |
| Store    | `GET /api/ordering`                                                                                 | none                     | Open today and the closure message (shop clock); its slots are for staff only                                                                 |
| Store    | `GET /api/store-hours`, `GET /api/health`                                                           | none                     |                                                                                                                                               |
| Cart     | `POST /api/cart/quote`                                                                              | none                     | `deliveryType` and `city`; not rate-limited                                                                                                   |
| Orders   | `POST /api/orders`                                                                                  | bearer, or `guest: true` | Limits: 30 / h / IP, 20 / h / session; guests 10 / h / IP and 5 placed / day / phone                                                          |
| Orders   | `GET /api/orders`, `GET /api/orders/{id}`                                                           | bearer                   | The customer's own only                                                                                                                       |
| Orders   | `POST /api/orders/{id}/guest` `{ token }`                                                           | guest token              | Any other order or token: the same 404                                                                                                        |
| Auth     | `POST /api/auth/user-login`                                                                         | none                     | Limits: 30 / 15 min / IP; 10 failures / 15 min / account                                                                                      |
| Auth     | `POST /api/auth/user-register`                                                                      | none                     | Limit 10 / h / IP; answers 201 and logs in                                                                                                    |
| Auth     | `POST /api/auth/refresh`, `POST /api/auth/logout`                                                   | refresh token / bearer   |                                                                                                                                               |
| Auth     | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/change-password` | none / none / bearer     | Limits: reset email 5 / h / IP and 3 / h / email; password 10 / h / IP                                                                        |
| Account  | `GET`, `POST /api/addresses`, `PATCH`, `DELETE /api/addresses/{id}`                                 | bearer                   | Max 5; limit 60 / h / IP                                                                                                                      |
| Checkout | `GET /api/cities`                                                                                   | none                     | The courier's cities; empty: pickup only (cached 5 min)                                                                                       |
| Account  | `POST /api/contact`                                                                                 | none                     | Limit 5 / h / IP                                                                                                                              |
| Payments | `POST /api/payments/start` / `status` / `cancel`                                                    | bearer or `guestToken`   | Only while `onlinePayments.enabled` ([§ 12](#12-payfast-in-the-app)); 120 / h / IP for the three together                                     |

### Product pictures

Checked against `main` at d0cd952 (PR #15, "multi product images"): `lib/product-images.ts`, `lib/server/backend/product-gallery.ts`, `controllers/products.ts` (`show`, `bySlug`), `pricing.ts`, `controllers/orders.ts`, `serializers.ts`, `lib/images.ts` and migration `20261119000001_product_images.sql`.

**Which answer carries which picture:**

| Answer                                                                                                                                         | Field           | Type                     | What it is                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every product: `GET /api/products` (lists, `?ids=`, `?featured=`), `/api/products/search` (suggestions), `/api/products/{id}/related`, details | `image`         | string, never null       | The **cover**'s URL. Without a picture: the made-up path `/products/<name>.jpg` (`isPlaceholderImage`)                                                                                      |
| `GET /api/products/{id}` and `GET /api/products/by-slug/{slug}` only                                                                           | `images`        | array, 2 to 5, or absent | Every picture `{ id, url, isCover }`, the cover first, then upload order. **Absent** with one picture (it is `image`) or none                                                               |
| `POST /api/cart/quote`                                                                                                                         | `lines[].image` | string or **null**       | The product's cover now (`image_file_url`, else the old-site `image`), null without a picture. **The app doesn't display it:** cart and checkout lines show the picture saved with the line |
| `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}/guest`                                                                       | `items[].image` | string or **null**       | The cover **when the order was placed** (the quote line's `image`, stored on the order item). It doesn't follow later cover changes; null without a picture                                 |

```json
{
  "id": 7,
  "name": "Eraser",
  "image": "https://res.cloudinary.com/<cloud>/image/upload/v1/bdh/production/abc.jpg",
  "images": [
    { "id": 41, "url": "https://res.cloudinary.com/<cloud>/image/upload/v1/bdh/production/abc.jpg", "isCover": true },
    { "id": 39, "url": "https://res.cloudinary.com/<cloud>/image/upload/v1/bdh/production/def.jpg", "isCover": false }
  ]
}
```

(Here picture 41 was made the cover after 39 was uploaded: the cover comes first, the others keep their upload order.)

**Rules for the app:**

- **Cover:** the cover is `image`. The `images` entry with `isCover: true` has the same URL. There is no separate cover field.
- **Gallery list:** `images` when present, in the order given (don't re-sort); else `[image]`; else nothing (the placeholder). This is the website's `galleryUrls()`.
- **No picture:**
  - A product's `image` is never null: a path starting `/products/` or `/categories/` is the made-up fallback. Draw the placeholder and never fetch it (`isPlaceholderImage`).
  - Quote lines and order items use **null** instead. Treat null the same way.
- **Old-site pictures:**
  - A product whose only picture is the old website's (`products.image`, a full URL not on Cloudinary) shows it as `image`.
  - Once staff upload a picture to it, that old URL stays **picture 1** in `images`, so `images[].url` can be a non-Cloudinary URL too.
  - Use such URLs as they are.
- **Size variants: none from the server.** Each picture is one URL. The app asks Cloudinary for a sized copy exactly as the website does (`cloudinaryUrl` in `lib/images.ts`): it inserts `f_auto,q_auto,c_limit,w_<width>/` after `/image/upload/`. A URL not on `res.cloudinary.com`, or one already transformed, is used as it is.
- **Sizes the app relies on** (decided 20 Nov 2026: only what the website's storefront already requests, so the app never depends on Cloudinary's strict-transformations setting):
  - the transformation string is exactly `f_auto,q_auto,c_limit,w_<width>`, with no other parameter (no `h_`, `c_fill`, `dpr_`, `ar_`, `e_` or named transformations);
  - `<width>` is one of **56, 112, 160, 320, 480, 640, 960, 1280**: the brand strip (56), brand tiles (112), the desktop gallery thumbnails (160) and the product photos' `srcset` and zoom (320 to 1280);
  - the website's admin-only sizes (96, and the workbook's `c_pad,b_white,w_240,h_240,f_jpg,q_75`) are never used by the app;
  - which width each screen uses: [NON_FUNCTIONAL.md](NON_FUNCTIONAL.md#images).
- **Not sent to customers:** `position` and `public_id`. Only the admin's `GET /api/products/{id}/images` (below, not for the app) answers `position`, `max` and `legacyImage`.
- **Cart lines on the device** keep the `image` they were added with (`CartItem.image`, as on the website), and send it back in quote and order requests. The server ignores it for pricing and stores the catalog's cover on the order, never the device's value.
- **Line pictures (decided 20 Nov 2026):**
  - Cart and Checkout's summary show the picture saved with each cart line, never the current cover, even when the quote's `lines[].image` differs.
  - Order confirmation and Order details show each order item's `image` from the order answer.
  - The thumbnails in Checkout, Order confirmation and Order details are an **app-only presentation addition**: the website lists those lines without pictures. They make **no extra API call**.
- **A missing file** (deleted from Cloudinary, so a 404; an old-site host that is gone; a network error) shows the placeholder: no error message, no broken-image icon, no retry loop and no crash report. Files that orders, carts and wishlists still use can be deleted today ([server follow-ups](#server-follow-ups-recommended-website-fixes)).

**Differences from what the app docs might have assumed** (none in the existing docs since 275ac1c; listed so nobody adds them):

- There is no `coverImage` / `coverImageUrl` field; the cover is `image`.
- There are no `thumbnail` / `sizes` / `variants` fields; sizes are Cloudinary URL transformations made by the client.
- `images` is not in lists, search, related, the cart quote or orders, and is absent from details with fewer than 2 pictures.
- `image` is a string on products but nullable on quote lines and order items.

## Not for the app

These handlers exist but the customer app must never call them:

- every `/api/admin/**` route
- the catalog writes (`POST`/`PUT`/`DELETE` on products, sizes, categories and brands)
- the product pictures routes (`GET`/`POST /api/products/{id}/images`, `PUT /api/products/{id}/images/{imageId}/cover`, `DELETE /api/products/{id}/images/{imageId}`): admins with `product.update` only
- `PUT /api/orders/{id}`, `PUT /api/settings`, `PUT /api/store-hours`, `GET /api/revenues`
- `/api/cron/*` (Vercel Cron with `CRON_SECRET`)
- `/api/whatsapp/webhook` (Meta)
- `/api/payments/payfast/notify` (PayFast)
- `/api/payments/return`: the website's own result page (`/payment/<result>`) sends PayFast's fields there. The app's customers come back to `/payment/app/<result>`, a page that checks them itself ([§ 12](#12-payfast-in-the-app)).

[openapi.yaml](openapi.yaml) leaves them out, so the generated client has no function for them. A CI check in `bdh-app` should fail if any `/api/admin` path appears in its code.

## NEW server work

All of it is built and merged into the website's `main` (December 2026). It was built in this order (milestones, also in [STACK_AND_PLAN.md](STACK_AND_PLAN.md#server-milestones-website-repo)):

| Milestone                     | Items below                                                                                                         | Needed before | State                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------- |
| **M0a Contract groundwork**   | 9 (`perPage` cap), the `X-App-*` logging, 3 (`/api/me`), 5 (`/api/app/config`), 10 (Sentry), test-stack host option | app M1        | Done (PR #21)                                                 |
| **M0b Order integrity**       | 1 (idempotency), 8 (phone required, email optional), 7 (Delivered is final)                                         | app M3        | Done (PR #22)                                                 |
| **M0c Account closing**       | 4 (`DELETE /api/account`, `/account/delete`, privacy policy)                                                        | app M4        | Done (PR #23)                                                 |
| **M0d Push**                  | 2 (tables, endpoints, sender, the five events)                                                                      | app M5        | Done (PRs #31 and #33); sends once `EXPO_ACCESS_TOKEN` is set |
| **M0e WhatsApp Confirm-only** | 11 (needs Meta's approval of the new template)                                                                      | release       | Done (PR #33); `order_confirmation_v2` approved by Meta       |
| **M0f App links**             | 6 (needs the domain, `APPLE_TEAM_ID` and the Play SHA-256)                                                          | app M4 / M6   | Done (PR #23); needs the domain, Team ID and SHA-256          |

Each item needs its own change in this repo, with tests and the usual migration rules: expand, then contract, with RLS on and no grants to `anon` or `authenticated`. The app's milestones depend on it ([STACK_AND_PLAN.md](STACK_AND_PLAN.md)).

### 1. Idempotent order placement

- **Header:** `Idempotency-Key: <uuid v4>` on `POST /api/orders` and `POST /api/payments/start`.
- **Table:** `order_requests` (`key uuid`, `actor text` = `user:<id>` or `guest:<sha256(phone)>`, `request_hash text`, `status` (`processing` | `done`), `response jsonb`, `order_id bigint`, `created_at`), `unique (actor, key)`.
- **How it works:**
  - The route handler claims the key **before** the rate-limit hit and the backend call.
  - **Same key, same body hash, done:** replay the stored answer (same `orderId`), with no new order and no WhatsApp send. A guest's `guestToken` is part of that answer: it is stored **encrypted** (AES-256-GCM, key from the NEW server secret `IDEMPOTENCY_SECRET`) and returned on replay, because the device has no copy when the first answer was lost. The row, and the token with it, is deleted after 24 h.
  - **Still processing:** 409 `idempotency_in_progress`.
  - **Different body:** 422 `idempotency_mismatch`.
- Rows expire after 24 h (daily cron).
- A request without the header behaves exactly as today, so the website and the parity golden master are unchanged.

### 2. Push notifications

Built in M0d (website `docs/PUSH.md`, `lib/server/push.ts`, `lib/server/backend/controllers/push.ts`). Shapes: [openapi.yaml](openapi.yaml) (`Push`).

- **Tables** (RLS on, no grants to `anon` or `authenticated`):
  - `push_devices` (`id`, `expo_token text unique`, `platform`, `user_id` nullable → `users`, `app_version`, `enabled`, `last_seen_at`, timestamps).
  - `push_order_subscriptions` (`device_id`, `order_id`, primary key on both) for guest orders. A guest order is linked only with its guest token.
  - `push_messages` (`order_id`, `device_id`, `event`, `ticket_id`, `status`, `error`, `receipt_checked_at`, `created_at`), unique on (`order_id`, `device_id`, `event`): each event reaches a device **once**, however often its trigger repeats.
- **Endpoints:**
  - `POST /api/push/devices` `{ token, platform, appVersion?, guestOrders? }` (at most 20 guest orders) answers `{ registered: true, orders }`; 401 for a bad bearer token, 422 `{ message, errors }`, 429 over 60 an hour per IP.
  - `DELETE /api/push/devices/{token}` (unsubscribe: logout, or the app's switch turned off) always answers 200 `{}`, except 429 over the same limit. The token is URL-encoded in the path (`ExponentPushToken[…]` holds brackets).
- **Who gets an order's pushes:** the devices registered with the customer's bearer token (`push_devices.user_id`), and for a guest order the devices linked through `guestOrders`. A guest's "placed" push usually goes out before the app links the order, so guests hear from "confirmed" on.
- **Sender:** `lib/server/push.ts` sends to the **Expo Push Service** (`expo-server-sdk`, which wraps FCM v1 and APNs) in `after()`, and never fails the request that triggered it.
  - It reads receipts and deletes tokens that answer `DeviceNotRegistered` (on a ticket, or in a receipt read 15 minutes later by `/api/cron/push-receipts`: Supabase pg_cron `bdh-push-receipts` every 30 minutes, Vercel Cron daily). Closing the account deletes all the customer's devices.
  - The access token (`EXPO_ACCESS_TOKEN`) is server-only. Unset, nothing is sent and `GET /api/app/config` answers `flags.push: false`: the app then doesn't ask for the permission.
  - On the test stack `PUSH_API_BASE` points the sender at a mock (like `WHATSAPP_API_BASE`); the control server's `GET /push` lists what was sent, `GET /push/devices` the devices, and `POST /push/overdue` makes receipts due now. A token containing `Unregistered` gets a `DeviceNotRegistered` receipt. `PUSH_API_BASE` on the live site turns push off.
- **Events** (`push_messages.event`), texts word for word, and where they fire:

  | Event                 | Message                                                                                              | Fires from (website code)                                                                                                                                                     |
  | --------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `placed`              | "Order #123 placed. Total ₨1,250 (cash on delivery)." An online order, once paid: "… (paid online)." | `app/api/orders/route.ts` after the 201 (cash on delivery; never staff's phone orders); online orders once paid (`lib/server/payments/http.ts`, then `confirmed` right after) |
  | `confirmed`           | "Order #123 is confirmed."                                                                           | Staff set Approved (`controllers/orders.ts` `update`); the WhatsApp Confirm tap (`app/api/whatsapp/webhook/route.ts`); a successful online payment                            |
  | `on_the_way`          | "Order #123 is on the way. Tracking number LE123456789." (the number only when the parcel is booked) | Staff set On the way (`update`); the courier reports pickup, in transit or out for delivery (`courier-tracking.ts` `followCourier`). **Booking alone sends nothing.**         |
  | `delivered`           | "Order #123 was delivered. Thank you!"                                                               | Staff set Delivered (`update`); the courier reports delivery (`followCourier`)                                                                                                |
  | `delivery_charge_set` | "Delivery for order #123 is ₨150. Total ₨1,400."                                                     | Staff set or correct the order's delivery charge (`app/api/admin/orders/[id]/delivery-charge`); once per order, so a later correction sends nothing                           |
  - Amounts are formatted as on the website (paisa only when present).
  - Each notification carries `data: { orderId, url }`: `orderId` is a **string**, `url` is `/orders/<id>` (guests: `/order-confirmation/<id>`). No personal data in the text beyond the order number and amounts.
  - **How phones show them:** `channelId: "order-updates"` (the app must create this Android channel, named "Order updates", importance high), `priority: "high"`, `sound: "default"`, `tag` and `threadId` `order-<id>` (Android replaces the order's earlier notification; iOS groups by order). **No title** (the text is the whole notification) and **no badge**.
  - Decided: these order updates are the only pushes. **No marketing pushes**, and **no quiet hours**, because the customer is waiting.

### 3. `GET /api/me`

- Returns `{ user: { id, email, name, phone_number, address } }`, the login's customer JSON.
- The app uses it to restore a session at launch and to notice a deleted account.

### 4. `DELETE /api/account`

Body `{ password }`. This is the "Delete my account" button. Decided: it **disables** the account.

- **What it does:**
  - checks the password
  - sets NEW `users.disabled_at` (an additive migration)
  - **frees the email and phone** (decided 20 Nov 2026), in one transaction: `users.email` (NOT NULL, unique) becomes a unique placeholder such as `disabled-<id>@<AUTH_INTERNAL_EMAIL_DOMAIN>`, `users.phone_number` (unique) becomes null, `auth_email` and the reset token are cleared
  - changes the Supabase Auth user's email to the same placeholder and bans the login (admin API `updateUserById` with `ban_duration`, as switching off a staff account does in `controllers/staff.ts`)
  - removes the customer's `push_devices` and their subscriptions
- **Effect:**
  - `currentUser()` returns null for a disabled customer, so every token stops working at once, as for a switched-off admin
  - the old email or phone now belongs to no account: login with it answers "Invalid email/phone number or password", forgot-password sends nothing (its answer is the same either way), and **register with it creates a new account** with no link to the old one
  - there is **no re-enable**, as on the website
  - staff see the old orders as before; the account's phone (`userPhoneNumber`, read from `users`) is empty from then on, and each order's own saved phone (`shipping_addresses.phone`, required by [item 8](#8-phone-required-email-optional-at-checkout)) remains
- **Kept in the database:** the name, saved addresses and all orders with the details saved with them (`shipping_addresses`: name, email, phone, address). There is no retention period and no purge job.
- **Web page:** `/account/delete` (NEW) does the same with the email or phone and the password. It is the "data deletion URL" Google Play asks for.
- **Honest wording:** the button, the page, the privacy policy and the store data forms say that the account is **disabled**, login stops, notifications stop, and order records and the details given with them are **kept**.
- **Store policy:** both stores say that disabling is not deleting:
  - Apple: "only offering to temporarily deactivate or disable an account is insufficient"
  - Google Play: "temporary account deactivation, disabling, or 'freezing' the app account does not qualify as account deletion"

  An app review may refuse this. The owner confirmed disabling and accepted that risk on 20 November 2026 ([YOU_MUST_DO.md](YOU_MUST_DO.md#decisions-recorded-19-november-2026-updated)).

### 5. `GET /api/app/config?platform=&version=`

- **Returns:**
  - `latestVersion` (soft prompt), `minimumVersion` (forced update) and an optional `message`, from env per platform: `APP_IOS_LATEST_VERSION`, `APP_IOS_MINIMUM_VERSION`, `APP_ANDROID_LATEST_VERSION`, `APP_ANDROID_MINIMUM_VERSION` (semver; unset = no prompt) and `APP_UPDATE_MESSAGE`
  - `storeUrl` from `APP_IOS_STORE_URL` / `APP_ANDROID_STORE_URL` (Android: `https://play.google.com/store/apps/details?id=pk.bdh.app`; iOS: known once the App Store record exists)
  - `flags`: `push`, `onlinePayments`, `courierTracking`
  - contact numbers
  - the help page URLs
- **Below `latestVersion`:** a dismissible "Update available".
- **Below `minimumVersion`:** "Please update" blocks checkout; browsing still works.
- The rules are under [API versioning](#api-versioning-and-the-90-day-support-window).

### 6. Links that open the app

- **iOS:** `/.well-known/apple-app-site-association` (universal links) for the paths in [SCREENS_AND_FLOWS.md](SCREENS_AND_FLOWS.md#deep-links), served as JSON by a route handler (`app/.well-known/apple-app-site-association/route.ts`) from the NEW env `APPLE_TEAM_ID` (app ID `<APPLE_TEAM_ID>.pk.bdh.app`); without it the route answers 404.
- **Android:** add the app signing key's SHA-256 (from Play Console, after the first upload), and the upload key's for internal builds, to the static `public/.well-known/assetlinks.json` (package `pk.bdh.app`, relation `delegate_permission/common.handle_all_urls`). It is empty today (`[]`). The fingerprints are public, so they are committed.
- The reset email already links to `<site>/reset-password?token=…`. It needs no change once the links open the app.

### 7. Delivered is final

Decided: orders can't be cancelled, by staff or by customers. The statuses stay Pending, Approved, On the way and Delivered.

**Built in M0b**, as planned below: delivered is final in the API, the database (`supabase/migrations/20261123000001_delivered_final.sql`) and the admin pages. The plan:

- **API:** `controllers/orders.ts` `update` refuses any change to a delivered order with 422 `{ errors: ["This order is delivered, so it can't be changed."] }`.
- **Database:** a `before update` trigger on `public.orders` raises the same error when `old.status = 'delivered'` and a business column changes (status, amounts, payment method, delivery slot, delivery charge and pin). `updated_at`, the `whatsapp_*` columns and the courier sync's fields stay writable.
- **Admin:** the order page's status select is disabled on a delivered order.
- **Tests:** pgTAP for the trigger; Playwright for the API and the page. The parity scenario `update.otherFields`, which moves the seeded delivered order 2 back to pending, gets a recorded expected difference.

### 8. Phone required, email optional at checkout

Decided, on the website and in the app: an order needs a phone number but not an email. Guests already work this way (`lib/guest-checkout.ts`). NEW for logged-in customers:

- The checkout page marks the email optional and validates the phone with `normalizePakistaniMobile` (`lib/phone.ts`).
- `POST /api/orders` (customer) requires `shippingAddress.name`, `.phone` (a valid Pakistani mobile, stored normalised as `03XXXXXXXXX`) and `.address`; `.email` is optional.
- A missing or invalid phone is a 422 with "Please enter a valid Pakistani mobile number, like 0300 1234567." Built in M0b: the address is always stored (`lib/server/backend/controllers/orders.ts` `create`).
- The parity scenarios for customer orders are checked; any change is recorded as an expected difference.

### 9. A `perPage` cap

Decided (20 November 2026): **100 for requests without an admin token**, as proposed below. I checked every caller, and a flat cap of 50 in the backend would **break**:

| Caller                                                          | Sends                                                    | What would break                                     |
| --------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| `app/admin/orders/page.tsx` (the "all" request beside the page) | `perPage=10000`                                          | the admin's order counts and totals                  |
| `app/admin/dashboard/page.tsx`                                  | orders `perPage=10000`, low-stock products `perPage=100` | dashboard totals; low-stock list cut at 50           |
| `app/admin/orders/new/page.tsx` (manual order product picker)   | `perPage=1000`                                           | only 50 products to pick from                        |
| `app/sitemap.ts` (in process, `backendFetch`)                   | `perPage=1000`, stops on a short page                    | the sitemap would list only 50 products              |
| `app/wishlist/client.tsx`                                       | `perPage=100` with `ids`                                 | a wishlist past 50 items would lose some             |
| Parity scenario `products.index.perPage1000`                    | `perPage=1000`                                           | `pagination.perPage` would differ from the recording |

**The decided cap, which breaks none of them:**

- Cap at **100** in the `/api/products` and `/api/orders` **route handlers**, for requests without an admin token.
  - The wishlist's 100 still fits.
  - Admin pages send an admin token and keep their sizes.
  - The sitemap and server pages call the backend in process and aren't affected.
- The one parity scenario gets a recorded expected difference (`scripts/parity/`).
- The app sends 20 or 10 as before.

### 10. Error emails for the website's server

Decided: Sentry, on the free plan.

- **What:** `@sentry/nextjs`, **server only**, initialised in `instrumentation.ts`. No browser script, so the CSP is unchanged.
- **Privacy:** no personal data: the SDK collects no user, cookies, headers, bodies or query strings (`dataCollection`), and every event has emails, phone numbers and tokens blanked (`lib/server/sentry.ts`). Names and addresses written into an error's text are not detected. In Sentry, Data Scrubber and "Prevent Storing of IP Addresses" are on too.
- **Email alerts:** a new issue, or one that comes back, emails the owner (setup in [YOU_MUST_DO.md](YOU_MUST_DO.md#6-sentry-and-error-emails)).
- **Keys:** the DSN is server-only (`SENTRY_DSN`), and `SENTRY_AUTH_TOKEN` is only for uploading source maps at build.

### 11. WhatsApp confirmation only

Done in M0e (website PR #33; `lib/server/whatsapp.ts`, `docs/WHATSAPP.md`). The WhatsApp message is a confirmation with one quick reply, **Confirm**:

- **Template:** `order_confirmation_v2` (Utility, English `en`; body {{1}} name, {{2}} order number, {{3}} delivery charge, {{4}} total; one quick reply, Confirm), approved by Meta. It is the code's default (`DEFAULT_TEMPLATE_NAME`), so `WHATSAPP_TEMPLATE_NAME` stays empty; the older two-button `order_confirmation` stays approved for a rollback.
- `TEMPLATE_SHAPE` and the Settings health check expect 4 variables and 1 quick reply (`APPROVED in en · 4 variables · 1 button`).
- **Confirm** turns a pending order Approved, the customer gets a short reply, and the `confirmed` push goes out.
- A **Cancel** tap on a message sent with the older template is ignored: no reply, the order stays Pending for staff to call. Older orders may still show `whatsapp.status: declined` (admin only); the app never reads it.
- The app sends nothing on WhatsApp. It shows the website's note while `GET /api/settings` says `whatsappConfirmation: true`.

### 12. PayFast in the app

Built in December 2026, after M6 (this repository's `lib/server/payments/app.ts`; `docs/PAYMENTS.md`, "The mobile app"). It stays off until the shop switches online payment on (`PAYFAST_ENABLED`; `flags.onlinePayments`). Leopards needs nothing here: the app reads `shipment` in the order JSON ("Your parcel").

PayFast's hosted page opens from a form the browser posts, and an in-app browser can only open an address. So the server gives the app a link, and nothing about the payment passes through the app:

1. **Place the order:** `POST /api/orders` with the chosen `paymentMethod` (`payfast_card`, `payfast_easypaisa` or `payfast_jazzcash`) and an `Idempotency-Key`, like a cash order. It is held unpaid for `onlinePayments.timeoutMinutes` (30).
2. **Start an attempt:** `POST /api/payments/start` with an `Idempotency-Key` of its own answers `{ reference, redirectUrl }`. `redirectUrl` (`/payment/open?s=…` on the website) works for 10 minutes and opens PayFast's page. What the link carries (the customer's email and phone, PayFast's one-time token) is encrypted.
3. **The customer pays** on PayFast's own page, in the in-app browser (`expo-web-browser`: Chrome Custom Tabs, Safari). The app sees no card, bank or wallet detail, and no field of PayFast's.
4. **Back to the app:** PayFast sends the customer to `/payment/app/success` or `/payment/app/failed`. That page checks PayFast's signed fields on the server, as PayFast's own notice is checked, then opens `bdh://payment/<orderId>`, with a button for browsers that ask for a tap first. So the order is paid even when the notice is lost, or the app was closed meanwhile.
5. **The answer:** `POST /api/payments/status`, always. The link back and the browser closing are never believed. With `check: true` the server asks PayFast about an attempt that is still open.
   - `paymentStatus` `paid`: paid, the order is Approved.
   - `pending_payment` with `processing: true`: the bank hasn't finished. The app offers no second payment.
   - `pending_payment` otherwise: that attempt didn't go through. The app offers another while `canRetry`, and to cancel the order.
   - `failed`, `cancelled`, `expired`: the order was released, nothing is owed.
6. **Giving up:** `POST /api/payments/cancel` cancels an order still awaiting its payment and gives its stock back. Paid orders can't be cancelled.

The app's orders send Meta no Purchase when they are paid, as when they are placed: `payment_events` records which orders came from the app. The two pages load no Meta Pixel.

## Server follow-ups (recommended website fixes)

These are website changes that the app doesn't need in order to work: it already copes with each case. Each is a **separate change in this repo** (with tests), not part of this documents pack.

| #   | Follow-up                                                     | Today                                                                                                                                                                                                                                                                                                                                                                                  | Recommended fix                                                                                                                                                                                                                                                                                                            | How the app copes meanwhile                                                                                                      |
| --- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Keep picture files that orders, carts and wishlists still use | When staff delete or replace a picture (the gallery's Delete, the product form, the workbook, the archive purge), `purgeUnlessShared` destroys the Cloudinary file unless another product, category or brand uses it (`imageShared` in `lib/server/backend/images.ts`). It doesn't look at `order_items.image`, and it can't see the pictures saved in carts and wishlists on devices. | Before destroying, also check `order_items.image` for the file's URL and keep the file while any order uses it. For carts and wishlists (which the server can't see), keep a replaced or deleted product picture for a grace period (for example 30 days) before destroying it. Add tests next to `product-images.spec.ts` | The placeholder for any file that no longer loads, with no error ([DATA_AND_SECURITY.md](DATA_AND_SECURITY.md#product-pictures)) |
