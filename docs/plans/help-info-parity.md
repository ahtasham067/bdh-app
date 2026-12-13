# Plan: help and info pages, footer, contact and Home wording as on the website (A3)

## Context

The parity audit (2026-12-13) found the app's help, info and Home wording behind the website's. The website is the reference: the same links, labels and sentences, unless an intended difference says otherwise. Research notes: the website's footer (`components/ink/footer.tsx`), checkout (`app/checkout/client.tsx:601-621`), account deletion (`app/account/delete/client.tsx:92-99`), contact (`app/contact/client.tsx`, `components/home/visit-us.tsx`, `lib/faq.ts`), hero (`components/home/hero.tsx:171-249`), Home list (`app/page-client.tsx:167, 209`), WhatsApp band (`components/home/whatsapp-band.tsx`), and day-off notice (`components/ink/closure-notice.tsx`, cart `app/cart/client.tsx:286-290`).

## Changes

**1. Help pages, as the website footer's "Help" column.**

- `src/navigation/links.ts`:
  - `SITE_PAGES` keeps its keys and gains:
    - `track` (`TRACK_PATH` from the vendored `@/lib/tracking-stages`);
    - `shippingPolicy` (`/shipping-policy`);
    - `terms` (`/terms`).
  - Vendored constants replace literals where they exist (`ORDER_TUTORIAL_PATH`, `RETURN_POLICY_PATH`, `FAQ_PATH`).
  - "Track your order" opens the website's `/track` page, as the order screens already do (an intended difference: the app has its own order screens, and the website's tracking page needs no account).
  - A new `HELP_PAGES` list, in the website's order and with its labels:
    1. How to order
    2. Track your order
    3. FAQ
    4. Shipping policy
    5. Return & refund policy
    6. Privacy policy
    7. Terms & conditions
- A `HelpMenu` component (`src/components/account/HelpMenu.tsx`) draws these rows, each with its icon and "external". Both the Account screen's Help list and the About screen use it.
- The Home footer's Help column shows the same seven, then "Contact" (the website's label; the in-app screen).
- **Spec deviation:** SCREENS_AND_FLOWS (`docs/spec/SCREENS_AND_FLOWS.md:32, 307, 344`) lists four rows. The website has seven, and parity wins. Recorded for the `docs/APP` follow-up (W3/A10).

**2. Checkout agreement line.**

- Under Place order, whether it is enabled or disabled (offline). Not under Try again, Update the app or Log in:
  > By placing your order you agree to our Terms & conditions and Return & refund policy.
- The two names are links to the website's pages: nested `Text`s with the link role inside the sentence, in the cobalt link style HeroBanner's return line already uses. The accessibility audit names them and leaves their height to the line (`src/test/a11y.ts`); a `Pressable` inside a sentence would break the line and need 48 points.

**3. Account deletion.**

- After "Keep my account", centred: "What we keep and why: our privacy policy" (a nested link, as in 2).

**4. Home footer, as the website's.**

- The blurb: "Toys, school, office and art supplies and everyday essentials from your neighbourhood store in Sahiwal. Order online or on WhatsApp."
- The chips: Cash on delivery, Home delivery, WhatsApp orders.
- **Shop column:**
  - All products, All categories, Brands;
  - then up to three live categories. Home passes the first three names of the categories it already loads (`HomeFooter categories`); each opens `categoryPath(name)`, as the category tiles do. Offline with nothing saved, there are none.
- **Contact column:**
  - the phone;
  - "Chat on WhatsApp";
  - the email (`STORE_CONTACT.email`, mailto);
  - "Get directions";
  - Rate us on Google.
- **Our locations:** each outlet's area (bold), its full address (`outletAddress`), and "Open in Google Maps" (named "Open in Google Maps: {area}").
- **Bottom:** "© {year} {BRAND.name}" and "Sahiwal, Pakistan".
- **Intended difference:** the website's "This website is built by …" credit stays off the app.
- Home's hours card shows the hours note (`showNote`), as the website always does. The Stores screen already does.

**5. Contact us, as the website's contact page.**

- A lead under the header: "Reach out to our store for inquiries, orders, or any questions about our products. We're here to help with all your stationery and household needs."
- Under the Call and WhatsApp buttons, in this order:
  - "Our outlets" (the existing card: each outlet's name and area, with "Open in Google Maps");
  - store hours with the note;
  - "Call, WhatsApp or email" (`CallCard`, with the email);
  - the message form;
  - "Frequently asked questions";
  - "See all questions about ordering" (the website's FAQ page).
- The FAQ shows the website's own four entries (`CONTACT_FAQ_IDS`), as `faqText` words them.
- **Vendored at website `main` (`0edb15e`), byte-identical:** `lib/faq.ts`, `lib/order-tutorial.ts` and `lib/return-policy.ts`.
- **`lib/site.ts` reads Next's environment, so it is not vendored.** A non-vendored shim, `src/shared/site.ts`, gives `siteUrl()` from the app's `EXPO_PUBLIC_SITE_URL` (`env.siteUrl`). It falls back to `http://localhost:3000` (the website's own local fallback), so `siteName()` in the "buy-online" answer never throws. AGENTS.md names the shims.
- **The settings passed to `faqEntries`:** only free delivery, the minimum order and the hours, never `onlinePayments`.
  - The server sends `onlinePayments` as an object (`{enabled: …}`), which `payment()` reads as true even when disabled. `fetchSettings` passes every field through.
  - The app has no online payments (an intended difference), so the payment answer is the cash-on-delivery one.
  - Without both amounts (settings not loaded), `faqEntries` gets null and gives its general answers. A missing amount is never guessed as 0, which would say "No minimum".
- **The website's "Find us on the map" section:**
  - The embedded map stays out (header comment).
  - Its address list stays: "Find us", with each outlet's full address (`outletAddress`) and one "Open in Google Maps" (`STORE_CONTACT.mapsUrl`). It comes after the form.
- **Recorded differences:**
  - The website's outlets card says "Directions"; the app keeps the spec's "Open in Google Maps" (SCREENS_AND_FLOWS:344).
  - The header stays "Contact us" (the website's page title is "Contact {BRAND.name}, Sahiwal").
  - The FAQ on Contact reverses the screen's earlier choice to leave it to Help > FAQ (its header comment changes).
- **The site address in the FAQ:** when `EXPO_PUBLIC_SITE_URL` is unset, `env.siteUrl` is the API's address. With the API on its own host, the "buy-online" answer would then name the API's host. The owner's steps already require the site address in that case (docs/YOU_MUST_DO.md "Addresses"); the plan documents this limit and adds no new check.
- The website's own tests (`lib/__tests__/faq.test.ts`, `site.test.ts`) are not vendored; the app tests the Contact screen and the shim.

**6. Hero.**

- "Get it delivered to your door" (the app says "Get delivered").
- A "Sahiwal, Punjab" pill (`STORE_CONTACT.shortAddress`, butter with navy text) above the title.
- About shares the corrected text.

**7. Home list and WhatsApp band.**

- **The count:**
  - "Showing {n} of {total} product(s)", where n is the products loaded;
  - shown only when the list has loaded and has products (empty while loading, as on the website).
- **The empty list:**
  - "No products found in this category";
  - with a search term, "No products found matching your search" (the website's `/products` wording). The search field on Home is the app's own, so this is an intended difference.
- The WhatsApp band shows the phone number under its button.

**8. Day off.**

- The dialog adds "You can still browse the shop." after the admin's message.
- **The cart:**
  - its notice ends with "Your cart is kept for then.";
  - it no longer opens the dialog too, because the website shows no day-off banner on the cart or checkout (`ORDER_PAGES`) and the cart already says it.
  - A cart visit then doesn't mark the day's notice as seen, so Home still shows it, as the website's banner shows on its other pages.
- AGENTS.md names both non-vendored shims in `src/shared/`: `client/cart.ts` and `site.ts`.

## Tests

React Native Testing Library, per screen:

- **Help:** the Account, About and footer Help rows (their labels, in order, and the address each opens).
- **Checkout:** the agreement line's two links, under Place order online and offline; no line with Try again, Update the app or Log in.
- **Account deletion:** the privacy link.
- **Footer:**
  - the email;
  - the addresses;
  - three category links (pressing one opens it);
  - the blurb and chips;
  - "Contact".
- **Contact:**
  - the lead, the hours note, the email;
  - the four `CONTACT_FAQ_IDS` questions in the FAQ page's order (as the website's `app/contact/page.tsx` filters them), as `faqText` words them;
  - the payment answer when the server's settings say `onlinePayments: {enabled: false}` (cash on delivery, not online);
  - no amounts guessed while the settings are missing;
  - "Find us", with the addresses;
  - "See all questions about ordering".
- **Hero:** the pill and the text.
- **Home list:**
  - "Showing n of total";
  - both empty texts;
  - the WhatsApp phone.
- **Day off:**
  - the dialog's sentence;
  - the cart's notice (the existing cart test, which asserted the dialog, is rewritten);
  - no dialog on the cart.
- **The site shim:** `https://www.example.com` (the tests' value) gives "example.com" in the answer; with no address, the local fallback.
- **`npm run shared:check`:** checks the three new vendored files.

Before done:

- `npm run lint`, `format:check`, `typecheck`, `npm test`, `api:check`, `shared:check`;
- `npm run e2e:api` (unchanged API calls).

## Not in this change

- Cart and checkout wording beyond the agreement line (A4).
- Order screens (A5).
- Account forms (A6).
- Catalog headings (A7).

## Review

An independent review (8 should-fix, 6 nits) is folded in above:

- the contact outlets and the website's map section;
- the `onlinePayments` object and the missing amounts;
- the site address limit, and the website tests not vendored;
- the cart test that changes;
- the agreement line's branches;
- nested link texts;
- how Home passes its categories;
- vendored path constants, with Track your order recorded;
- the Home search wording recorded;
- the count rule, the hours note, the recorded contact differences, and AGENTS.md's shims.
