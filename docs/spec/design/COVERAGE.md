# BDH customer app: design coverage

Every feature in [FEATURES.md](../FEATURES.md) and every rule in [BUSINESS_RULES.md](../BUSINESS_RULES.md), with the PNG (in this folder) that shows it.

- **Server-only** rules have nothing to draw. They are listed with the screen pattern that shows their message.
- **Not shown on phones** means the website itself hides it at phone width, and the app keeps the phone layout.

## Features (FEATURES.md)

### Feature flags

| Feature                             | PNG                                                                 | Note                                        |
| ----------------------------------- | ------------------------------------------------------------------- | ------------------------------------------- |
| `onlinePayments.enabled` (off / on) | `19-bill-rounding.png` (off: COD only), `20-payfast-later.png` (on) | On is LATER                                 |
| `onlinePayments.methods`            | `20-payfast-later.png`                                              | Card, Easypaisa, JazzCash                   |
| `whatsappConfirmation`              | `21-order-confirmation.png`                                         | The WhatsApp note shows only when on        |
| `placesEnabled`                     | `15-location.png`, `13-checkout-full.png`                           | Off: the same card without the search field |
| `urgentEnabled`, `urgentCharge`     | `18-urgent-slot.png`                                                | Off: the Urgent option is not listed        |
| Courier tracking (Leopards)         | `23-order-detail.png`                                               | "Your parcel", LATER                        |
| Push notifications                  | `31-notifications.png`, `56…59`                                     | NEW                                         |

### Home

| Feature                                    | PNG                                               | Note                                                                                                                                                |
| ------------------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hero banner                                | `02-home.png`                                     | With its collage of 3 product covers, as the website's phone layout; the deal / delivery promo cards are not shown on phones (website: from 1280px) |
| "Shop by brand" strip, 4 chips + "+N more" | `02-home.png`, `00b-design-system-components.png` | Label "View all 8 more brands"; opens `07-brands.png`                                                                                               |
| No brands → no strip                       | `02b-home-no-brands.png`                          |                                                                                                                                                     |
| "Shop by category" tiles                   | `02-home.png`, `02-home-full.png`                 |                                                                                                                                                     |
| Trust row                                  | `02-home-full.png`                                |                                                                                                                                                     |
| Featured products row                      | `02-home-full.png`                                |                                                                                                                                                     |
| "Shop our products"                        | `02-home-full.png`                                | View toggle, name search, category chips, Show more products                                                                                        |
| WhatsApp band and "Visit or call us"       | `02-home-full.png`, `35-stores-hours.png`         |                                                                                                                                                     |
| Day-off notice                             | `51-day-off.png`                                  |                                                                                                                                                     |
| Search box                                 | `02-home.png`                                     |                                                                                                                                                     |

### Catalog

| Feature                                          | PNG                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| All categories                                   | `06-categories.png`                                                           |
| A category's products, with its brands as chips  | `08-category.png`, `04-filters.png`                                           |
| All brands (logo or initial; "Find a brand")     | `07-brands.png`                                                               |
| A brand's products, with its categories as chips | `09-brand.png`                                                                |
| All products list with category and brand chips  | `05-results.png`, `04-filters.png`                                            |
| Sort and price range                             | `04-filters.png`                                                              |
| Active filter chips with ✕, Clear filters        | `05-results.png`                                                              |
| Empty lists with Clear filters                   | `43-no-results.png`, `43b-no-brand-in-category.png`, `43c-no-price-range.png` |
| Card or list view                                | `02-home-full.png` (toggle), `08b-list-view.png`                              |

### Search

| Feature                                       | PNG                           |
| --------------------------------------------- | ----------------------------- |
| Suggestions: products plus matching brands    | `03-search.png`               |
| "Search in": all, one category, one brand     | `03b-search-in.png`           |
| Results with category and brand filters (AND) | `05-results.png`              |
| A search also matches brand names             | `03-search.png` (Brands rows) |

### Product

| Feature                                                                                                                                                                                                  | PNG                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Details: pictures, price, discount, savings, description, brand link                                                                                                                                     | `10-product.png`, `10-product-full.png`                                                                                                         |
| Pictures: five, cover first, swipe with "1 / 5", zoom hint                                                                                                                                               | `10-product.png`, `00b-design-system-components.png`                                                                                            |
| Pictures: the last of five, "5 / 5" (the swipe stops; no dots or thumbnails)                                                                                                                             | `10g-product-five-last.png`                                                                                                                     |
| Pictures: one (no counter), none (the placeholder)                                                                                                                                                       | `10c-product-one-picture.png`, `10d-product-no-picture.png`, `10b-product-bulk.png`                                                             |
| Pictures: loading (the placeholder until the photo arrives, counter and hint at once)                                                                                                                    | `10h-product-loading.png`, `00b-design-system-components.png`                                                                                   |
| Pictures: the large view, "2 / 5", previous / next, tap or pinch to zoom                                                                                                                                 | `10e-product-zoom.png`                                                                                                                          |
| Pictures offline (or failed): saved ones show, an unsaved one the placeholder without the hint                                                                                                           | `10f-product-offline.png`                                                                                                                       |
| The cover only, one image per card: Home, Category, Brand, Search results, related                                                                                                                       | `02-home-full.png`, `05-results.png`, `08-category.png`, `08b-list-view.png`, `09-brand.png`, `10-product-full.png`                             |
| The cover only in rows and lines: suggestions, options sheet, cart, checkout summary, confirmation, order details, wishlist                                                                              | `03-search.png`, `11-options.png`, `12-cart.png`, `13-checkout-full.png`, `21-order-confirmation.png`, `23-order-detail.png`, `33-wishlist.png` |
| Cart and checkout lines: the picture saved with the cart line, never the current cover; order lines: the one saved with the order (checkout, confirmation and details thumbnails: app-only presentation) | `12-cart.png`, `13-checkout-full.png`, `21-order-confirmation.png`, `23-order-detail.png`                                                       |
| A missing file (deleted, 404): the placeholder, no error                                                                                                                                                 | `10f-product-offline.png` (same look), every line's placeholder                                                                                 |
| Product not found: "Product not found", "This product is no longer available.", Shop products, Go to the home page                                                                                       | `46-product-not-found.png`                                                                                                                      |
| No product pictures: My orders list, Categories and Brands directories (as the website)                                                                                                                  | `22-orders.png`, `06-categories.png`, `07-brands.png`                                                                                           |
| Sizes, colours (with the "colors may vary" note), single / pack / bulk, stock                                                                                                                            | `10-product.png`, `10b-product-bulk.png`                                                                                                        |
| Quantity rules: at least 1, bulk from its minimum, never past stock                                                                                                                                      | `10b-product-bulk.png`, `11-options.png`, `12b-cart-attention.png`                                                                              |
| Related products                                                                                                                                                                                         | `10-product-full.png`                                                                                                                           |
| Add to cart; quick add opens the options sheet                                                                                                                                                           | `10-product.png`, `11-options.png`                                                                                                              |
| Colour swatches on cards ("+N")                                                                                                                                                                          | `02-home-full.png`, `00b-design-system-components.png`                                                                                          |
| Wishlist heart                                                                                                                                                                                           | `10-product.png` (Save to wishlist), cards                                                                                                      |
| Opening hours                                                                                                                                                                                            | `10-product-full.png`                                                                                                                           |
| Share product                                                                                                                                                                                            | `10-product-full.png`                                                                                                                           |

### Cart

| Feature                                                         | PNG                                                            |
| --------------------------------------------------------------- | -------------------------------------------------------------- |
| Cart lines: change quantity, remove                             | `12-cart.png`                                                  |
| Live prices, stock and per-line problems                        | `12b-cart-attention.png`                                       |
| Bill (subtotal, delivery or "To be confirmed", rounding, total) | `12-cart.png`, `17-outside-radius.png`, `19-bill-rounding.png` |
| Minimum order hint, checkout held                               | `12b-cart-attention.png`                                       |
| Free-delivery hint                                              | `12-cart.png` (summary line)                                   |
| Checkout held on a day off                                      | `51-day-off.png`                                               |

### Checkout

| Feature                                                                        | PNG                                                                           |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Customer or guest; phone required and validated, email optional                | `13-checkout.png`, `14-checkout-guest-full.png`, `14b-checkout-errors.png`    |
| Saved addresses: pick, or save this one                                        | `13-checkout.png`                                                             |
| Delivery pin on a map; place search                                            | `13-checkout-full.png`, `15-location.png`                                     |
| Delivery charge from the server: fixed, by distance, outside → to be confirmed | `16-delivery-fixed-full.png`, `13-checkout-full.png`, `17-outside-radius.png` |
| Normal or urgent delivery with a time slot                                     | `18-urgent-slot.png`                                                          |
| Order instructions (≤ 500)                                                     | `13-checkout-full.png`, `14b-checkout-errors.png`                             |
| Payment: cash on delivery                                                      | `19-bill-rounding.png`                                                        |
| Payment: card, Easypaisa, JazzCash (LATER)                                     | `20-payfast-later.png`                                                        |
| Place order: re-priced, never twice for one tap                                | `13-checkout.png`, `50c-unconfirmed-order.png`                                |
| Disabled offline, with a message                                               | `50-offline-checkout.png`                                                     |

### Order confirmation and tracking

| Feature                                                                                                                                      | PNG                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Confirmation: number, items, bill, delivery, status                                                                                          | `21-order-confirmation.png`, `21-order-confirmation-full.png` |
| WhatsApp note ("We'll send you a WhatsApp message… Tap Confirm…")                                                                            | `21-order-confirmation.png`                                   |
| My orders and statuses (Pending, Approved, On the way, Delivered)                                                                            | `22-orders.png`                                               |
| "Your parcel" (LATER)                                                                                                                        | `23-order-detail.png`                                         |
| Delivery charge to be confirmed                                                                                                              | `22-orders.png` (order #117), `17-outside-radius.png`         |
| Guest confirmation as on the website ("Keep this page's link…"; Copy link is app-only, as the phone has no address bar); no guest order list | `21b-order-confirmation-guest-full.png`                       |
| Push: placed, confirmed, shipped, delivered, delivery charge set                                                                             | `59-push-samples.png`                                         |

### Account

| Feature                                                                  | PNG                                                                    | Note                                            |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------- |
| Log in (email or phone)                                                  | `24-login.png`, `52-rate-limited.png`                                  |                                                 |
| Register                                                                 | `25-register.png`, `25b-register-error.png`                            |                                                 |
| Stay logged in                                                           | `53-session-expired.png`                                               | Silent when it works; the failure path is drawn |
| Log out                                                                  | `28-account.png`                                                       |                                                 |
| Forgot and reset password                                                | `26-forgot-password.png`, `27-reset-password.png`                      |                                                 |
| Change password                                                          | `30-change-password.png`                                               |                                                 |
| Profile shown                                                            | `28-account.png`                                                       |                                                 |
| Saved addresses                                                          | `13-checkout.png`                                                      | Only at checkout, as on the website             |
| Delete my account (disables it)                                          | `32-delete-account.png`                                                | NEW                                             |
| Notification settings (logged in, and logged out for guest-order pushes) | `31-notifications.png`, `28-account.png`, `28b-account-logged-out.png` | NEW                                             |
| Update available / please update                                         | `54-update-available.png`, `55-please-update.png`                      | NEW                                             |

### Wishlist, help and info

| Feature                                                              | PNG                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Wishlist with live prices; "No longer available"                     | `33-wishlist.png`, `42-empty-wishlist.png`                                      |
| Contact form                                                         | `34-contact.png`                                                                |
| Call or WhatsApp, three outlets with "Open in Google Maps"           | `34-contact-full.png`, `35-stores-hours.png`, `02-home-full.png`                |
| FAQ, How to order, Return policy, Privacy policy (logged in and out) | `37-help-browser.png`, `28-account-full.png`, `28b-account-logged-out-full.png` |
| About BDH (website content only)                                     | `36-about.png`                                                                  |
| Stores and hours (the website's Visit us and footer Our locations)   | `35-stores-hours.png`, `28-account.png`                                         |
| Rate us on Google (the footer's link, `reviewUrl`)                   | `28-account.png`, `28b-account-logged-out.png`, `02-home-full.png`              |

## Rules (BUSINESS_RULES.md)

| Rule                                                                                       | PNG                                                                                               | Note                                                     |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Money: paisa kept, only the total rounded (.50 up), "Rounding adjustment" line             | `19-bill-rounding.png`, `21-order-confirmation-full.png`                                          |                                                          |
| A bill that rounds to ₨0 is refused                                                        | `50b-checkout-error.png` (pattern)                                                                | Server-only; shown as a checkout error notice            |
| Discounts: price, old price, Save ₨X, -N% tag                                              | `02-home-full.png`, `10-product.png`, `00b-design-system-components.png`                          |                                                          |
| Starting choice (preselect only a single option; "Choose …" button)                        | `11-options.png`, `02-home-full.png` (Choose color)                                               |                                                          |
| Colours, sizes, pack, bulk messages                                                        | `11-options.png`, `10b-product-bulk.png`                                                          |                                                          |
| Stock: out of stock, "N available", "Only N … are available."                              | `00b-design-system-components.png`, `10-product.png`, `12b-cart-attention.png`, `33-wishlist.png` |                                                          |
| Minimum order (hint and refusal)                                                           | `12b-cart-attention.png`                                                                          |                                                          |
| Delivery: fixed charge                                                                     | `16-delivery-fixed-full.png`                                                                      |                                                          |
| Delivery: by distance inside the radius                                                    | `13-checkout-full.png`                                                                            |                                                          |
| Outside the radius / no pin: "Delivery charges will be discussed…", COD only, "+ delivery" | `17-outside-radius.png`, `17-outside-radius-full.png`                                             |                                                          |
| No pin yet                                                                                 | `14b-checkout-errors.png`                                                                         |                                                          |
| Distance not set up; changed charge                                                        | `50b-checkout-error.png` (pattern)                                                                | Server messages; the same error notice                   |
| Free delivery threshold                                                                    | `12-cart.png` (summary line)                                                                      |                                                          |
| Normal vs urgent; slots; shop clock; urgent only inside the area                           | `18-urgent-slot.png`, `17-outside-radius.png`                                                     |                                                          |
| Days off (`store_closed`)                                                                  | `51-day-off.png`                                                                                  |                                                          |
| Slot no longer on offer (`slot_unavailable`)                                               | `50b-checkout-error.png`                                                                          |                                                          |
| Order statuses (Pending, Approved, On the way, Delivered); no cancel                       | `22-orders.png`, `00b-design-system-components.png`                                               | No cancel control anywhere                               |
| Delivered is final                                                                         | `22-orders.png`                                                                                   | Nothing on a delivered order can be changed; server rule |
| Payment statuses (LATER)                                                                   | `20-payfast-later.png`                                                                            | "Payment expired" when shown later                       |
| WhatsApp confirmation (Confirm only)                                                       | `21-order-confirmation.png`                                                                       |                                                          |
| Push: order updates only, no quiet hours, no marketing                                     | `59-push-samples.png`, `31-notifications.png`                                                     |                                                          |
| Customers register as on the website; staff never in the app                               | `25-register.png`                                                                                 |                                                          |
| Guests: no account; data stays                                                             | `14-checkout-guest-full.png`, `21b-order-confirmation-guest-full.png`                             |                                                          |
| "Delete my account" = disable, honest wording                                              | `32-delete-account.png`                                                                           |                                                          |
| Phone required and validated, email optional (website and app)                             | `13-checkout.png`, `14b-checkout-errors.png`                                                      |                                                          |
| Validation: guest name, address, email, phone                                              | `14b-checkout-errors.png`                                                                         |                                                          |
| Validation: order instructions ≤ 500                                                       | `14b-checkout-errors.png`                                                                         |                                                          |
| Validation: password ≥ 8; email and phone unique                                           | `25b-register-error.png`, `30-change-password.png`                                                |                                                          |
| Validation: login by email or phone                                                        | `24-login.png`                                                                                    |                                                          |
| Validation: search text ≤ 100; brand slug                                                  | `03-search.png`                                                                                   | Brand slug is a URL rule (nothing to draw)               |
| Validation: saved address (name it, max 5)                                                 | `13-checkout.png`                                                                                 |                                                          |
| Validation: contact form                                                                   | `34-contact.png`                                                                                  |                                                          |
| Validation: delivery pin                                                                   | `15-location.png`                                                                                 |                                                          |
| Wishlist ≤ 100, no price stored                                                            | `33-wishlist.png`                                                                                 |                                                          |
| Product pictures: up to 5, one cover, cover first then upload order; cover only elsewhere  | `10-product.png`, `10c…10h-product-*.png`; every list screen (one cover per card or line)         | Upload, cover choice and delete are admin-only (website) |
| Catalog visibility: only brands with products, active brands                               | `02-home.png`, `07-brands.png`, `02b-home-no-brands.png`                                          |                                                          |

## Not in the designs on purpose

- **Admin screens:** the app is for customers only.
- **Any cancel or on-hold control or push:** owner's decision.
- **A "Cancelled" order pill:** orders can't be cancelled.
- **"Coming soon" payment options:** the website hides them while switched off.
- **Recent searches and a separate Saved addresses screen:** the website has neither; removed (decided 20 Nov 2026).
- **A guest order list ("On this phone"):** the website has none; removed (decided 20 Nov 2026).
- **The home deal and WhatsApp promo cards:** the website shows them only from 1280 px.
