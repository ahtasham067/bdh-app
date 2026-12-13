# Privacy answers: App Store "App Privacy" and Google Play "Data safety"

Both forms describe **what the app and its servers do with the data**. Apple and Google count the website's server as part of the app, since the app talks to it. This file is built from the code:

- the app's API calls (`src/api/`);
- `src/observability/sentry.ts`;
- `src/push/`;
- the website's privacy policy (`app/privacy-policy/client.tsx` in the website repo, updated 12 December 2026);
- [DATA_AND_SECURITY.md](../spec/DATA_AND_SECURITY.md#privacy).

Change it, and both forms, whenever what is collected or shared changes.

## The decision before any form: Meta and app orders

**The spec and the website differ here, and only you can decide.**

- **The spec** ([DATA_AND_SECURITY.md](../spec/DATA_AND_SECURITY.md#privacy), [YOU_MUST_DO.md](../spec/YOU_MUST_DO.md#decisions-recorded-19-november-2026-updated)) says no third-party tracking: no Meta app events, no tracking prompt, App Store label "Data Not Used to Track You".
- **The website's server** sends Meta's Conversions API a Purchase for every checkout order when `META_CAPI_TOKEN` is set. That includes orders placed in the app (`app/api/orders/route.ts`, after the order is saved; `lib/server/payments/http.ts` `whenPaid`). The event carries:
  - the order's value and products;
  - the customer's email and phone number (SHA-256 hashed);
  - the IP address and the user agent.

  Nothing checks whether the order came from the app (the app sends `X-App-Platform` on every call).

Sending hashed contact details to an ad network to measure ads is **tracking** in Apple's definition, and **data shared for advertising** in Google's. With it, the app would need:

- the App Tracking Transparency prompt on iOS, before any such order (the decision says no prompt);
- "Data Used to Track You: Email Address, Phone Number, Purchase History" on the App Store;
- "Shared with third parties: Email address, Phone number, Purchase history, for Advertising or marketing" in Play's Data safety.

**Recommended (a small website change, in the website repo, not here):** skip `sendPurchaseEvent` when the order request carries `X-App-Platform`, in both places. The browser's Meta Pixel never runs in the app, so the website's own ad measurement is unchanged. The answers below assume this change is made and deployed **before the first closed-test build**.

If you decide to keep Meta for app orders instead:

- apply the "with Meta" lines marked below;
- the iOS app needs the tracking prompt, which is new app work and a new decision;
- remove "no tracking" from the store description ([STORE_LISTING.md](STORE_LISTING.md)).

## What the app sends, and where it goes

| Data                                                           | When                                                    | Goes to                                                                                                                   | Linked to the person                                           |
| -------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Name, phone number, email (optional for guests), address, city | Register, checkout, saved addresses                     | The shop (Supabase, Mumbai); the courier for delivery; WhatsApp (Meta) for the order confirmation, as the website         | Yes                                                            |
| Account email and password                                     | Register, login, password change                        | Supabase Auth (the password is never stored by the app; tokens only in the phone's secure store)                          | Yes                                                            |
| Orders (products, amounts, delivery choice)                    | Checkout                                                | The shop                                                                                                                  | Yes (or the guest's phone number)                              |
| Contact form: name, email, subject, message                    | Contact screen                                          | The shop's inbox (Resend)                                                                                                 | Yes                                                            |
| Wishlist                                                       | Logged in                                               | The shop                                                                                                                  | Yes                                                            |
| Push token, platform (Android/iPhone), app version             | Only after the customer turns notifications on          | The shop; Expo and Google FCM or Apple APNs deliver the notification (its text holds the order number and amounts only)   | Yes, to the account or to guest orders                         |
| App version and platform headers                               | Every request                                           | The shop's server logs                                                                                                    | No                                                             |
| Crash reports and 10% of performance traces                    | When the app crashes or a server error reaches a screen | Sentry. Scrubbed in the app: no names, phone numbers, emails, addresses, tokens or search terms; IP storage off in Sentry | Yes: the customer's numeric id only (`Sentry.setUser({ id })`) |
| IP address                                                     | Every request                                           | The shop's rate limits, scrambled, deleted after about a day                                                              | No                                                             |

**Not collected** (the app has no code for them):

- device location (the city and address are typed);
- contacts, photos, files, the camera, the microphone;
- the advertising ID, analytics SDKs, ads;
- payment card or bank details (cash on delivery only).

## App Store Connect: App Privacy

**Tracking:** "No, we do not use data to track". With Meta for app orders (see above): **Yes**, and the types listed there.

Data types collected. All are linked to the user, none are used for tracking (unless the Meta decision says otherwise), and the purpose is **App Functionality** unless noted:

| Category     | Type             | Notes                                                             |
| ------------ | ---------------- | ----------------------------------------------------------------- |
| Contact Info | Name             | Orders, account                                                   |
| Contact Info | Email Address    | Account (required); checkout (optional for guests); contact form  |
| Contact Info | Phone Number     | Orders (required); account                                        |
| Contact Info | Physical Address | Delivery address and city, typed. **This is not "Location".**     |
| User Content | Customer Support | The contact form's message                                        |
| Identifiers  | User ID          | The customer's account id                                         |
| Purchases    | Purchase History | Orders                                                            |
| Diagnostics  | Crash Data       | Sentry; linked by the numeric customer id only                    |
| Diagnostics  | Performance Data | Sentry traces (10%)                                               |
| Other Data   | Other Data Types | The push token, platform and app version, for order notifications |

Not collected: Health and Fitness, Financial Info, Location, Sensitive Info, Contacts, Browsing History, Search History (searches are sent to the server to answer them, not stored with the account), Usage Data, Device ID (no advertising or vendor identifier is read).

## Google Play Console: Data safety

- **Does your app collect or share any of the required user data types?** Yes.
- **Is all of the user data collected by your app encrypted in transit?** Yes. Release builds refuse any address that isn't https (`app.config.ts`), and Android cleartext is off outside development.
- **Do you provide a way for users to request that their data is deleted?** Yes: in the app (Account, then Delete account) and on `<site>/account/delete`. See the deletion wording below.
- **Shared** (Play doesn't count service providers that work for the shop, such as Supabase, the courier, Expo/FCM, Sentry and Resend): **none**. With Meta for app orders: Email address, Phone number, Purchase history, shared for **Advertising or marketing**.

Collected, all **processed**, not **ephemeral**:

| Data type (Play's name)               | Required or optional                         | Purposes                                                                               |
| ------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Personal info: Name                   | Required to order                            | App functionality, Account management                                                  |
| Personal info: Email address          | Required for an account; optional for guests | App functionality, Account management, Developer communications (password reset email) |
| Personal info: Phone number           | Required to order                            | App functionality, Account management                                                  |
| Personal info: Address                | Required for delivery (not for pickup)       | App functionality                                                                      |
| Personal info: User IDs               | Required for an account                      | App functionality, Account management                                                  |
| Financial info: Purchase history      | Required to order                            | App functionality                                                                      |
| Messages: Other in-app messages       | Optional (the contact form)                  | App functionality                                                                      |
| App info and performance: Crash logs  | Collected automatically                      | Analytics (crash diagnosis)                                                            |
| App info and performance: Diagnostics | Collected automatically (10% of sessions)    | Analytics (app health)                                                                 |
| Device or other IDs                   | Optional (only with notifications on)        | App functionality (the push token)                                                     |

Not collected: Location (approximate or precise), Health and fitness, Photos and videos, Audio, Files and docs, Calendar, Contacts, Web browsing, App activity, Installed apps.

## Account deletion: the same words everywhere

The decision ([YOU_MUST_DO.md](../spec/YOU_MUST_DO.md#decisions-recorded-19-november-2026-updated), "Delete my account") is to **disable** the account, not erase it. The forms must say exactly what happens:

> Deleting your account closes it at once: you can no longer log in, and notifications stop. Your email address and phone number are removed from it, so you can use them for a new account. Your name, saved addresses and orders, with the details you gave with each order, stay in the shop's records. A closed account can't be opened again.

- **Play Data safety, "data deleted":** the email address and phone number are deleted, and the push tokens are removed. The rest is kept (Play asks which data is kept and why: order records the shop needs).
- **Play's deletion URL** is `<site>/account/delete` (the website page). It works without the app.
- **Apple** asks only that deletion starts in the app (Account, then Delete account). The App Review notes say what it does ([APP_REVIEW.md](APP_REVIEW.md)).
- **The store-policy risk** of disabling rather than deleting was accepted on 20 Nov 2026.

## The website's privacy policy: what it still needs

The policy (`app/privacy-policy/client.tsx`, website repo) already covers:

- the push token, platform and app version;
- Expo, FCM and APNs;
- that the shop never asks for location;
- the deletion wording above.

It still lacks crash reports. Add this to "What we collect automatically" in the website repo (a website task; not done here):

> **Crash reports:** when our app or website runs into an error, Sentry receives a report of what went wrong: the screen or page, the app or browser version and the kind of phone. Before it leaves your phone or our server, we remove names, phone numbers, email addresses, addresses, passwords and links with personal details; if you are logged in, the report carries only your customer number. Sentry doesn't store your IP address.

Add "Sentry (error reports, as above)" to "The services that run the shop for us", and change `PRIVACY_POLICY_UPDATED`.

**Stale in the spec:** YOU_MUST_DO §7 lists "location on request" among the policy's additions. Neither the app nor the website reads the device's location (you confirmed "not collected" on 13 Dec 2026), so it isn't added.

If you keep Meta for app orders, its "Meta Pixel" paragraph must also say that orders placed in the app are reported to Meta.
