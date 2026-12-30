# Store listing (draft for your approval)

The text both stores show, drafted from the website's own words (`lib/brand.ts`, `lib/faq.ts`, `lib/llms-txt.ts`) and the decisions in [YOU_MUST_DO.md](../spec/YOU_MUST_DO.md#7-identity-assets-and-store-listing). Nothing here is entered in a console yet: you paste it in App Store Connect and Play Console once you approve it. Each limit is the console's; the console is the final word.

Only facts the app and the shop really have are written here. Change any of them if the shop's settings change. Examples are the delivery promise, free pickup and cash on delivery (`lib/faq.ts`).

## Names and identifiers

| Field                  | Value                                                                                                              | Limit        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------ |
| Store name (both)      | Bharawan Di Hatti                                                                                                  | 30 (17 used) |
| Home-screen name       | BDH (`app.config.ts` `name`)                                                                                       |              |
| iOS subtitle           | Kids, Toys & Stationery                                                                                            | 30 (23 used) |
| Play short description | Toys, stationery and school supplies from Sahiwal, delivered across Pakistan.                                      | 80 (77 used) |
| Bundle ID / package    | `pk.bdh.app` (permanent once published)                                                                            |              |
| Category               | Shopping (both stores)                                                                                             |              |
| Content rating         | Everyone / 4+: no user-generated content shown, no ads, no gambling                                                |              |
| Price                  | Free; no in-app purchases (orders are for physical goods, paid on delivery or through PayFast, outside the stores) |              |

## iOS promotional text (170, editable without a review)

> Order toys, stationery and school supplies from our Sahiwal shop. Cash on delivery anywhere in Pakistan, or pick up free in Sahiwal.

## Full description (both stores; Play limit 4,000, App Store 4,000)

> Bharawan Di Hatti is a neighbourhood shop in Sahiwal, Punjab, for toys, stationery, school, office and art supplies and everyday essentials. This is our own app: the same shop, prices and stock as our website.
>
> SHOP THE WAY YOU LIKE
> • Browse every category and brand, or search by name.
> • See each product's sizes, packs, colours and stock before you add it.
> • Save products to your wishlist for later.
> • Your cart stays on your phone, even without an account.
>
> ORDER IN A FEW STEPS
> • Order as a guest with just your name, phone number and address, or log in to use your saved addresses.
> • The checkout shows the delivery charge for your city before you place your order.
> • Pay cash on delivery. Delivery arrives within 7 days, anywhere in Pakistan, by courier.
> • Or pick up your order free from our shop in Sahiwal: we call you when it is ready.
>
> KNOW WHERE YOUR ORDER IS
> • Turn on notifications to hear when your order is placed, confirmed, on its way and delivered.
> • See all your orders and their details in My orders.
>
> WORKS ON A WEAK CONNECTION
> • Pages you have opened stay readable when the signal drops, and the app tells you when it shows saved information.
>
> NEED HELP?
> • Find our outlets and shop timings, call or message us on WhatsApp, or send us a message from the app.
>
> Your privacy: no ads and no tracking. We use your details only to deliver your orders. Read our privacy policy on our website.

Before pasting:

- "No tracking" holds: since 28 December 2026 the website sends Meta nothing for orders placed in the app ([PRIVACY_ANSWERS.md](PRIVACY_ANSWERS.md#meta-and-app-orders-decided-and-done)).
- Say "online payment" only once the shop has switched it on (`PAYFAST_ENABLED` on the website, `flags.onlinePayments` in `GET /api/app/config`). The app can take it, but it is off, so the text above names cash on delivery only. Once it is on, add after that line: "• Or pay online by card, bank account, Easypaisa or JazzCash, on PayFast's secure page."

## iOS keywords (100 characters, commas, no spaces after them)

```
stationery,toys,school supplies,art supplies,office supplies,kids,Sahiwal,Pakistan,cash on delivery
```

Apple already searches the app name and subtitle, so their words ("Bharawan", "Hatti", "Stationery") aren't repeated here.

## Contact and URLs

| Field                               | Value                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Support email (public, both stores) | The address decided in [YOU_MUST_DO.md §4](../spec/YOU_MUST_DO.md#4-contact-email-and-phone-for-the-store-listings-and-play-console) |
| Store listing phone                 | **Empty** on both stores (decided 20 Nov 2026)                                                                                       |
| Support URL                         | `<site>/contact`                                                                                                                     |
| Marketing URL (iOS, optional)       | `<site>`                                                                                                                             |
| Privacy policy URL (both)           | `<site>/privacy-policy`                                                                                                              |
| Account deletion URL (Play)         | `<site>/account/delete`                                                                                                              |

`<site>` is the production address (`NEXT_PUBLIC_SITE_URL`), still an open question ([YOU_MUST_DO.md](../spec/YOU_MUST_DO.md#remaining-open-questions)). No listing can be finished before it is decided.

## Graphics

- **App icon:** the BDH mark on navy `#1E2A78`, already in `assets/` (iOS 1024×1024, Android adaptive and monochrome layers). Play also asks for a 512×512 PNG of the same icon.
- **Screenshots and the Play feature graphic:** [SCREENSHOTS.md](SCREENSHOTS.md).
