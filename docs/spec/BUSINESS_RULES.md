# BDH customer app: business rules

> **As built (28 December 2026).** This specification was written before the app was built (November 2026). The app is now built and merged in `bdh-app` (M1 to M6, then the parity work A1 to A9b), and so are the server milestones in this repository (M0a to M0f, then W1 to W7). **"NEW"** marks what was new when the spec was written: every such server change is built, and some need the owner's settings before they work: push sends nothing until `EXPO_ACCESS_TOKEN` is set; the server ignores `Idempotency-Key` until `IDEMPOTENCY_SECRET` is set; the update prompts need the app-version variables (`APP_IOS_*` and `APP_ANDROID_*`: minimum, latest, store link); and app links open the app only once the domain, `APPLE_TEAM_ID` and the Play SHA-256 are set (`public/.well-known/assetlinks.json` is `[]`). `GET /api/app/config` also returns the shop's contact, which the app doesn't use: it shows the contact from its vendored `lib/store-contact.ts`. **Nothing has run on a phone yet:** the device matrix, the Maestro flows and the release gate ([TEST_PLAN.md](TEST_PLAN.md#release-gate)) are still to do. What was built and decided: `bdh-app`'s README and `docs/AUTOPILOT_STATE.md` (up to date since the app's A10); the owner's current steps, in order: `bdh-app/docs/YOU_MUST_DO.md`. Where a sentence below says "as built", it describes the app as it is.

These rules are enforced by the **server**. The app may show them as hints, but the server's answer always wins. Never let the app's own arithmetic decide a price, a charge or a total. Each rule names its source in this repo.

## Money and rounding

Sources: `lib/money.ts`, `lib/bill.ts`, `lib/currency.ts`.

- Amounts are added in whole **paisa**, never as floating-point rupees.
- Unit prices, % discounts, lines and delivery charges are kept to the paisa. For example, ₨8 at 5% off is ₨7.60.
- **Only the final total is rounded**, to the nearest whole rupee, .50 up (₨500.40 → ₨500; ₨500.50 → ₨501).
- The difference is its own bill line, **"Rounding adjustment"**. It is shown only when it is not ₨0, and it is never more than ±₨0.50. Subtotal + delivery + adjustment = total.
- A bill that rounds to ₨0 is refused: the total must be more than 0.
- **Display:** ₨ with thousands separators. Paisa are shown only when an amount has some (₨1,250 and ₨7.60).
- `orders.total` (whole rupees, set by the server) is what is collected.

## Discounts

Sources: `lib/discount.ts`, the views `products_api` / `product_sizes_api`.

- A product or size (and, separately, its pack) has either a discounted price or a "% off". The percentage gives the discounted price to the paisa, rounding half up.
- A discounted price of 0 is no discount.
- The API sends `price` (what it sells for), `sellingPrice` (before the discount), `hasDiscount`, `discountPercentage` and `savingsAmount`. The app shows these and never recomputes them.
- Staff-only "extra discounts" exist only on staff's phone orders. A customer order that sends one is refused.

## What can be bought: sizes, colors, single, pack, bulk

Sources: `lib/client/purchase.ts`, `lib/server/backend/pricing.ts`.

- A product with sizes: each size is a variant with its own price, stock, discount and selling options.
- **Starting choice** (`startingChoice`):
  - A size or a color is preselected only when there is exactly one.
  - With several, the customer must pick, and Add to cart does nothing until they have.
  - The card then says "Choose size", "Choose color" or "Choose options".
- **Colors:** the server refuses a line without a color for a product that has several, and gives a lone color to the line itself. With `colorDisclaimer` the app shows the "colors may vary" note.
- **Single piece:** quantity of 1 or more.
- **Pack:** a box of `packSize` pieces at `packPrice`. The quantity counts packs.
- **Bulk** (`packMode: "bulk"`):
  - single pieces at `packPrice` each, from a minimum of `packSize` pieces, any quantity above that
  - the quantity counts pieces
  - the order line's name ends "(Bulk)"
- **Server messages** (shown as given):
  - "Please choose a quantity of at least 1 for "X"."
  - "Please select a size of "X" before adding it to your cart."
  - "Please select a color of "X" before adding it to your cart."
  - "This size of "X" is no longer available."
  - "The color "Blue" of "X" is no longer available."
  - "Bulk orders of "X" start at 12 pieces."
  - "This pack of "X" is unavailable because there are not enough pieces in stock."
  - "Only 3 pieces of "X" are available."
  - "The price of "X" has changed to ₨120."

## Stock

- Stock counts **pieces**, per size or per product. A pack takes `packSize` of them.
- Only a product with `trackStockQuantity` is limited. Otherwise it is always in stock.
- The quote's `available` gives the units a line can still have, after the cart's other lines. `null` means not tracked.
- `create_order` locks the stock and takes it in one transaction. When another order took the last pieces in between, the answer is 422 with what is left now, or "Some items sold out just now. Please review your cart and try again."
- Drafts and archived products are never sold: they are not in the API.

## Minimum order

Source: `lib/minimum-order.ts`.

- Set by the admin (`minimumOrderAmount`; 0 = none). It is measured on the items' subtotal after discounts and before delivery.
- **Cart hint:** "Add ₨200 more to reach the minimum order of ₨1,000." Checkout is held until the minimum is reached.
- **Server refusal:** "The minimum order is ₨1,000 (items, before delivery). Add ₨200 more to place your order."

## Delivery or pickup

Sources: `lib/delivery-type.ts`, `lib/delivery-cities.ts`, `lib/server/backend/delivery.ts`, `lib/server/courier-tariff.ts`, the website's `docs/DELIVERY_AND_GUEST_CHECKOUT.md` (courier delivery, December 2026; it replaced the fixed, distance and urgent delivery and the delivery times).

An order is **delivered by courier** or **picked up from the shop** (`deliveryType`: `delivery` or `pickup`).

- **Delivery** (Leopards, cash on delivery):
  - only to a city of the courier's list (`GET /api/cities`, Leopards' own names, refreshed by the shop); the customer chooses the **City** from the list and types the **address**: both required, by the app and the server
  - priced by the server from the courier's rate card by the parcel's **weight** (each product's catalog weight, or the admin's default per piece) and the **city** (the shop's own city gets the local prices): every courier service is priced and the cheapest charged, with its fuel surcharge and GST, to the paisa
  - customers never see the courier service, the weight or its time: one "Delivery charges" amount and the shop's promise "Delivery will be available within 7 days"; the order stores "Normal delivery (within 7 days)"
  - **free** when the items' subtotal reaches `freeDeliveryThreshold` (0 = never); the cart and checkout say "Add ₨X more for free delivery."
  - no city chosen yet: no charge (`deliveryCharges: null`, "Please choose your city from the list, so we can work out the delivery charge."); a city not on the list: "Please choose your city from the list."
  - **no cities at all:** "Delivery is not available right now, please choose Pickup." (pickup only)
- **Pickup from shop:** collected from Outlet 1 (Urdu Bazar, Sahiwal), **free**; only the name and phone are needed. The order stores "Pickup from shop". The checkout and the order show the outlet, its Google Maps link, the opening hours and "We will call you when your order is ready to collect. Please bring your order number." (`GET /api/settings` `pickup`).
- **Changed charge:** the app sends the charge of its latest quote (`deliveryCharges`; 0 for pickup). If the server's differs, the order is refused with "The delivery charge to Lahore is now ₨240.12. Please check your order and place it again." The app then re-quotes.
- **Refusals:** "Please choose delivery or pickup from the shop."; "Urgent delivery isn't offered any more. Please choose delivery or pickup from the shop." (an older request).
- **Older orders** keep their fixed or distance charge, pin, urgent option, time slot and "to be confirmed" state (`deliveryChargePending`); the app only shows them.

## Days off

Sources: `lib/delivery-slots.ts`, `lib/server/backend/schedule.ts`.

- **Everything runs on the shop's clock, `Asia/Karachi`**, never the phone's.
- Customers no longer choose a delivery time (the slots of `GET /api/ordering` are for staff's phone orders); checkout reads only whether the shop takes orders today.
- **Days off** (weekdays every week, or single dates, each with an optional message):
  - The app shows the notice once per day and holds the cart and checkout.
  - The server refuses with 422 `code: store_closed`, using the admin's message or "We are not accepting orders today because the store is closed. Please visit us on our next available business day."

## Order statuses

Sources: `lib/client/orders.ts`, `controllers/orders.ts`, `release_unpaid_order`.

| Status                                  | Meaning                                                                                                                            | Set by                                                                                                                                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pending`                               | Placed by a customer or guest                                                                                                      | `POST /orders`                                                                                                                                                                             |
| `approved`                              | Confirmed                                                                                                                          | Staff; the customer's WhatsApp **Confirm**; a successful online payment. Staff's phone orders start here.                                                                                  |
| `on-the-way` (older rows: `on_the_way`) | Out for delivery                                                                                                                   | Staff                                                                                                                                                                                      |
| `delivered`                             | Delivered                                                                                                                          | Staff                                                                                                                                                                                      |
| `cancelled` (API value)                 | Only an **online** order that was not paid: its payment time ran out, or the customer gave it up. Never used for cash on delivery. | `release_unpaid_order` (stock returned), only while online payments are switched on. The app shows the payment status instead: "Payment expired", "Payment failed" or "Payment cancelled". |

- **The statuses staff use stay as they are:** Pending, Approved, On the way, Delivered (decided).
- **Orders can't be cancelled** (decided): not by staff, not by customers, and not through WhatsApp. The one exception is an online order that isn't paid yet: its customer can give it up instead of paying (the website's result page, and the app since PayFast was added to it).
- **Delivered is final (decided):** once an order is `delivered`, nothing about it may change again: status, amounts, payment method, delivery slot or delivery charge.
  - **Enforced since M0b** in the API, the database (`supabase/migrations/20261123000001_delivered_final.sql`) and the admin pages. Before it, as the spec found it: `PATCH /orders/:id` (`controllers/orders.ts` `update`) changes the status, and even the amounts, of a delivered order, and the database has no guard. Only the delivery-charge route (`setDeliveryCharge`) and courier booking (`courier-rules.ts`) already refuse delivered orders.
  - **The server work as planned (M0, built):**
    - the API refuses any change to a delivered order with 422 "This order is delivered, so it can't be changed."
    - a `before update` trigger on `public.orders` raises the same error when the old status is `delivered` and any column other than `updated_at`, `whatsapp_*` or the courier sync's fields changes
    - pgTAP and Playwright tests
    - the admin's status select disables every option on a delivered order
    - the parity scenario `update.otherFields`, which today moves the seeded delivered order 2 back to pending, gets a recorded expected difference

## Payment statuses (online payments, behind `onlinePayments`)

Sources: `lib/payments.ts`, `docs/PAYMENTS.md`.

- **Methods:** `cod`, `payfast_card`, `payfast_easypaisa`, `payfast_jazzcash`. Only the ones in `onlinePayments.methods` are offered.
- **`paymentStatus` (online orders only):**
  - `pending_payment`, then `paid`, `failed`, `cancelled` or `expired` (`lib/payments.ts`: "Awaiting payment", "Paid", "Payment failed", "Payment cancelled", "Payment expired")
  - a declined attempt, or one cancelled on PayFast's page, leaves the order `pending_payment`: the customer can try again until its time runs out
  - while the bank hasn't finished an attempt (`processing`), no second payment is offered
  - unpaid orders expire after `timeoutMinutes` (30 by default)
  - there are at most 5 attempts per order
- **Paid** only when the server has verified it with PayFast's status API, then the order turns `approved`. In the app, neither the return from PayFast's page nor the closed browser says anything: it shows what `POST /api/payments/status` answers.
- An order whose delivery charge is to be confirmed can't be paid online: "Online payment isn't available while the delivery charge is to be confirmed. Please choose cash on delivery."
- No WhatsApp confirmation and no "placed" push until an online order is paid.

## WhatsApp order confirmation (behind `whatsappConfirmation`)

Sources: `lib/server/whatsapp.ts`, `docs/WHATSAPP.md`.

- **When:** after a customer's or guest's **cash-on-delivery** order, the server sends an approved template to the order's phone. An order whose delivery charge is to be confirmed gets it once staff set the charge. Staff's phone orders get nothing.
- **Template body** (4 variables): {{1}} name, {{2}} order number (`#123`), {{3}} delivery charge (`Free` or `₨150`), {{4}} total.
- **Confirmation only (decided):** one quick reply, **Confirm**.
  - **Done (M0e, website PR #33):** the template `order_confirmation_v2` (approved by Meta) has only Confirm; `TEMPLATE_SHAPE` and the Settings health check expect 1 quick reply; the webhook's Cancel path is gone. A Cancel tap on a message sent with the older two-button template is ignored (no reply; the order stays Pending for staff to call). Details: [API_CONTRACT.md](API_CONTRACT.md#11-whatsapp-confirmation-only).
- **Replies:**
  - Confirm: "Thank you! Your order #123 is confirmed. We'll deliver it as planned." The order becomes `approved`.
  - Confirm again: "Your order #123 is already confirmed. Thank you!"
- **App:** it sends nothing on WhatsApp itself. It tells the customer to expect the message when the flag is on.
- **Push mirrors WhatsApp:** Confirm sends the "order confirmed" push.

## Push notifications (NEW)

Decided by the owner:

- **Order updates only, never marketing.** The pushes are:
  - placed
  - confirmed
  - shipped (with the tracking number when a courier booked it)
  - delivered
  - delivery charge set (orders outside the radius)
- **No quiet hours.** The customer is waiting for these updates.
- Pushes go to the customer's devices and, for a guest order, to the phone it was placed on (proved with the guest token).

## Accounts

- **Customers** register themselves (`POST /api/auth/user-register`), exactly as on the website (decided: **don't change it**; an **email is required**, as it is the password-reset address, while an order needs only a phone). The server creates the Supabase Auth user with the admin API, **already confirmed**, so **no confirmation email** is sent. Registration is limited to 10 an hour per IP. Register needs a name and an email (the login and password-reset address); the phone is optional and must be unique.
- **Staff** accounts are created only by the super admin (Store → Team, `staff.manage`), or by the developer's `npm run admin:create` script on the server. The app has no staff sign-up or login.
- **Guests** have no account, so there is nothing to delete. Their order data stays in the database, and a guest can ask the shop by phone or email to remove something.
- **"Delete my account" = disable (decided):**
  - The customer can no longer log in. Their sessions end at once, and their push tokens are removed.
  - **The email and phone are freed** (decided 20 Nov 2026): cleared or anonymised on the account, so the same email or phone can register a **new** account. There is no re-enable, as on the website.
  - **Kept in the database:** the name, saved addresses and orders, each order with the details saved with it. There is no retention period.
  - The deletion page and the in-app button stay, because both stores require a visible option.
  - The privacy policy and the store data forms say honestly that **the account is disabled, its email and phone are removed, and order records are kept**.
  - **Store-policy risk:** both stores say disabling is not deletion. The owner confirmed disabling and accepted the risk on 20 November 2026 ([YOU_MUST_DO.md](YOU_MUST_DO.md#decisions-recorded-19-november-2026-updated)).

## Phone and email at checkout (decided)

- **On the website and in the app, an order needs a phone number but not an email.**
- **The phone is validated as the website validates a guest's:** a Pakistani mobile (`lib/phone.ts`, `normalizePakistaniMobile`), refused with "Please enter a valid Pakistani mobile number, like 0300 1234567."
- **When the spec was written** (both are so since M0b):
  - **Guests: already so.** Email optional; phone required and validated in the page and on the server (`lib/guest-checkout.ts`).
  - **Logged-in customers: not yet.** The checkout page asks for an email ("Email \*") and checks only that a phone is present. The server checks no phone format, and when the email or phone is missing it still places the order but **silently stores no address** (`controllers/orders.ts` `create`).
- **Built in M0b (a website change too):**
  - The logged-in checkout makes the email optional.
  - It validates the phone with `normalizePakistaniMobile` in the page and on the server.
  - The server refuses an order without a valid phone (422) instead of dropping the address.
  - The parity scenarios for customer orders are checked; any change is recorded as an expected difference.

## Validation rules (same on the website and the server)

| Field                          | Rule                                                                                                                                                                                                                  | Source                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Pakistani mobile (guest phone) | `03XXXXXXXXX` after removing spaces, dashes, dots and brackets. Accepts `+92`, `0092`, `92` or `0` before `3` and 9 digits. Landlines are refused: "Please enter a valid Pakistani mobile number, like 0300 1234567." | `lib/phone.ts`                           |
| Guest name                     | 2–100 characters after trimming and collapsing spaces: "Please enter your full name."                                                                                                                                 | `lib/guest-checkout.ts`                  |
| Guest address                  | Delivery only: 10–500 characters: "Please enter your full address: house number, street, area and a nearby landmark."                                                                                                 | same                                     |
| Guest email                    | Optional; ≤ 254 characters and `x@y.z`                                                                                                                                                                                | same                                     |
| Customer order address         | Name and phone (valid Pakistani mobile) required, email optional ([above](#phone-and-email-at-checkout-decided)); a delivery also needs the address and a city from the list                                          | `controllers/orders.ts`                  |
| Order instructions             | Optional text, ≤ 500 characters (an emoji counts as 1). Invisible and control characters are removed. "Order instructions can be at most 500 characters."                                                             | `lib/order-instructions.ts`              |
| Password                       | ≥ 8 characters, ≤ 72 bytes: "Password is too short (minimum is 8 characters)", "New password must be at least 8 characters long"                                                                                      | `lib/password-policy.ts`, `customers.ts` |
| Register                       | name and email required; email and phone unique ("Email has already been taken")                                                                                                                                      | `customers.ts`                           |
| Login                          | email if the input has "@", otherwise phone number; exact match (case counts)                                                                                                                                         | `controllers/auth.ts`                    |
| Search text                    | Control characters removed, trimmed, ≤ 100 characters                                                                                                                                                                 | `lib/listing-query.ts`                   |
| Brand slug                     | Letters, marks, digits and `-`, ≤ 100 characters, lower case. Anything else is ignored.                                                                                                                               | `lib/listing-query.ts`                   |
| Saved address                  | label 1–40 ("Home"), address ≤ 300, a city from the list ("Please choose your city from the list."), ≤ 5 per customer: "You can save at most 5 addresses. Remove one first."                                          | `controllers/addresses.ts`               |
| Contact form                   | all required; name ≤ 100, email ≤ 254, subject ≤ 150, message ≤ 5,000                                                                                                                                                 | `app/api/contact/route.ts`               |
| Delivery city                  | One of `GET /api/cities` (case, dots and punctuation ignored; stored as the list writes it): "Please choose your city from the list."                                                                                 | `lib/delivery-cities.ts`                 |
| Wishlist                       | ≤ 100 products; stores no price                                                                                                                                                                                       | `lib/client/wishlist.ts`                 |

## Product pictures

The website's model, checked against `main` (d0cd952): `lib/product-images.ts`, migration `20261119000001_product_images.sql` (table `product_images`), `controllers/product-images.ts`. The database enforces the count and the cover itself, so no client can break them.

| Rule                               | What happens                                                                                                                                                 | Enforced by                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| How many                           | 0 to **5** pictures per product. A sixth upload is refused: "A product can have at most 5 pictures." (422)                                                   | `product_images_before_insert` (locks the product row, so two uploads at once can't both pass) |
| Exactly one cover                  | A product with pictures always has **exactly one** cover; one without has none                                                                               | Unique index `index_product_images_one_cover`, deferred trigger `product_images_settle`        |
| The first cover                    | The first picture uploaded becomes the cover. Later uploads never take it over                                                                               | `product_images_before_insert`                                                                 |
| Choosing the cover                 | Staff pick any picture as the cover ("Set as cover"); the old cover becomes an ordinary picture                                                              | `product_image_set_cover`                                                                      |
| Order                              | The cover first, then the others in upload order (`position`). There is no other reordering                                                                  | `coverFirst()`                                                                                 |
| The cover is deleted               | The remaining picture with the **lowest position (the earliest uploaded)** becomes the cover at once                                                         | `product_images_settle`                                                                        |
| The last one is deleted            | No pictures: the product shows the placeholder everywhere                                                                                                    | `product_images_settle` (clears `products.image_file_url`)                                     |
| The cover is the product's picture | The cover's URL is mirrored to `products.image_file_url`, so every product answer's `image`, the cart quote and new orders show it                           | `product_images_settle`                                                                        |
| Older single-picture edits         | The product form's single picture, the workbook's `Image Changed` and the seed replace the **cover** (or add it as picture 1); removing it deletes the cover | `products_image_to_gallery`                                                                    |
| Old-site picture                   | A product whose only picture is the old website's URL shows it as its one picture; once a picture is uploaded, that URL stays picture 1                      | `product_image_add`                                                                            |
| Files                              | JPEG, PNG or WebP (judged by their bytes), at most 4 MB each, one per request                                                                                | `controllers/product-images.ts`                                                                |
| Who                                | Only staff who may edit products (`product.update`), on the website's product form                                                                           | `admin_can_edit_products` (checked again in SQL)                                               |
| Archive                            | An archived product keeps its pictures (restored with it); deleting it permanently removes every picture's file                                              | `archive-actions.ts`                                                                           |

What the app shows:

- **Where:** the product screen shows every picture. Everywhere else shows the cover only, one image per product: cards, list rows, search suggestions, related products, the options sheet, cart lines, the checkout summary, wishlist, order confirmation and order details. My orders (the list) shows no pictures, as on the website.
- **No picture:** `image` in the product JSON is then a made-up path (`/products/<name>.jpg`, `isPlaceholderImage`), and quote lines and order items carry null. The app draws the placeholder (the kind's tint and drawing).
- **Orders** keep the picture stored when they were placed (the cover then), so a later cover change doesn't change them. If staff later delete that picture's file, the order's picture no longer loads and the placeholder shows ([DATA_AND_SECURITY.md](DATA_AND_SECURITY.md#product-pictures)).
- **Cart lines** keep the picture saved when they were added, exactly as on the website, in the Cart and in Checkout's summary. They are never switched to the current cover. If that file is no longer available, the placeholder shows (decided 20 Nov 2026).
- **Line thumbnails** in Checkout's summary, Order confirmation and Order details are an app-only presentation addition (the website lists those lines without pictures). They use the picture saved with the line and make no extra API call.
- **A missing file** never shows an error: the placeholder takes its place. The website can delete files that orders, carts and wishlists still use; keeping them is a recommended website fix ([API_CONTRACT.md S1](API_CONTRACT.md#server-follow-ups-recommended-website-fixes)).
- **Alt text:** "{name}, image 2 of 5"; just the name when there is one picture.
- The app never uploads, deletes or chooses a cover.

## Catalog visibility

- Customers see only published, non-archived products, live categories and **active** brands.
- A switched-off brand's products still sell, without the brand.
- Brands without products on sale are never shown. The app filters `productCount > 0`, as `lib/brand-strip.ts` does.
- `%` and `_` in a search are LIKE wildcards, as the website does. The app sends the text as typed.
