# Privacy answers: App Store "App Privacy" and Google Play "Data safety"

Both forms describe **what the app and its servers do with the data**. Apple and Google count the website's server as part of the app, since the app talks to it. This file is built from the code:

- the app's API calls (`src/api/`);
- `src/observability/sentry.ts`;
- `src/push/`;
- the website's privacy policy (`app/privacy-policy/client.tsx` in the website repo, updated 30 December 2026);
- [DATA_AND_SECURITY.md](../spec/DATA_AND_SECURITY.md#privacy).

Change it, and both forms, whenever what is collected or shared changes.

## Meta and app orders: decided and done

The spec ([DATA_AND_SECURITY.md](../spec/DATA_AND_SECURITY.md#privacy)) says no third-party tracking: no Meta app events, no tracking prompt, App Store label "Data Not Used to Track You". The website now matches it (website PR #39, deployed 28 December 2026):

- the website's server sends Meta's Conversions API no Purchase for an order placed with `X-App-Platform`, which the app sends on every call (`app/api/orders/route.ts`, `isAppRequest`);
- nor for an order the app pays online: its payment records that it was started in the app, and the Purchase sent when a payment is received leaves it out (website PR #49, 30 December 2026; the website's `docs/PAYMENTS.md`, "The mobile app");
- the privacy policy says that orders placed in the app are not reported to Meta for its ads, and that the app has no ads, advertising ID or analytics.

WhatsApp (Meta) still delivers the order confirmation, as for website orders: that is the shop's own message about the order, not advertising.

**Website pages the app opens** (help, tracking, the policy, terms) open in an in-app browser (`expo-web-browser`: Safari's or Chrome's view over the app) and are the website, so its Meta Pixel runs there; the policy says so. Whether to keep that is your decision ([YOU_MUST_DO.md](../YOU_MUST_DO.md) §3). The answers below describe the app, and treat those pages as the website.

## What the app sends, and where it goes

| Data                                                                                                        | When                                                                                                                     | Goes to                                                                                                                                                                                                                                                                                                           | Linked to the person                                                                                              |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Name, phone number, email (optional for guests), address, city                                              | Register, checkout, saved addresses                                                                                      | The shop (Supabase, Mumbai); the courier for delivery; WhatsApp (Meta) for the order confirmation, as the website                                                                                                                                                                                                 | Yes                                                                                                               |
| Account email and password                                                                                  | Register, login, password change                                                                                         | Supabase Auth (the password is never stored by the app; tokens only in the phone's secure store)                                                                                                                                                                                                                  | Yes                                                                                                               |
| Orders (products, amounts, delivery choice)                                                                 | Checkout                                                                                                                 | The shop                                                                                                                                                                                                                                                                                                          | Yes (or the guest's phone number)                                                                                 |
| Paying online: the order's number and amount, the customer's phone and email; the way chosen and the result | Only when the customer chooses to pay online                                                                             | PayFast, which takes the payment on its own page; the shop keeps the way, the result and PayFast's reference                                                                                                                                                                                                      | Yes                                                                                                               |
| Contact form: name, email, subject, message                                                                 | Contact screen                                                                                                           | The shop's inbox (Resend)                                                                                                                                                                                                                                                                                         | Yes                                                                                                               |
| Wishlist                                                                                                    | Logged in                                                                                                                | The shop                                                                                                                                                                                                                                                                                                          | Yes                                                                                                               |
| Push token, platform (Android/iPhone), app version                                                          | Only after the customer turns notifications on                                                                           | The shop; Expo and Google FCM or Apple APNs deliver the notification (its text holds the order number and amounts only)                                                                                                                                                                                           | Yes, to the account or to guest orders                                                                            |
| App version and platform headers                                                                            | Every request                                                                                                            | The shop's server logs                                                                                                                                                                                                                                                                                            | No                                                                                                                |
| Crash reports; a session note per use; timing data for 1 launch in 10                                       | When the app crashes or a server error reaches a screen; each use (crash-free rate); 1 launch in 10 (all of its screens) | Sentry. Scrubbed in the app (errors, timing data, breadcrumbs): no phone numbers, emails, tokens, push tokens, queries or search terms, nothing that was on a touched screen; names and addresses removed under their keys. IP addresses not stored (the project setting, [YOU_MUST_DO.md](../YOU_MUST_DO.md) §1) | No: Sentry's own random installation id, never the account (the app sets no Sentry user; a test fails if it does) |
| IP address                                                                                                  | Every request                                                                                                            | The shop's rate limits, scrambled, deleted after about a day                                                                                                                                                                                                                                                      | No                                                                                                                |

**Not collected** (the app has no code for them):

- device location (the city and address are typed);
- contacts, photos, files, the camera, the microphone;
- the advertising ID, analytics SDKs, ads;
- payment card, bank or wallet details. Paying online (offered only while the shop has switched it on) happens on PayFast's own page, in the phone's browser over the app: neither the app nor the shop's server ever receives them.

## App Store Connect: App Privacy

**Tracking:** "No, we do not use data to track".

Data types collected. None are used for tracking. All are linked to the user except Diagnostics, and the purpose is **App Functionality** unless noted:

| Category     | Type                  | Notes                                                                            |
| ------------ | --------------------- | -------------------------------------------------------------------------------- |
| Contact Info | Name                  | Orders, account                                                                  |
| Contact Info | Email Address         | Account (required); checkout (optional for guests); contact form                 |
| Contact Info | Phone Number          | Orders (required); account                                                       |
| Contact Info | Physical Address      | Delivery address and city, typed. **This is not "Location".**                    |
| User Content | Customer Support      | The contact form's message                                                       |
| Identifiers  | User ID               | The customer's account id                                                        |
| Purchases    | Purchase History      | Orders                                                                           |
| Diagnostics  | Crash Data            | Sentry; **not linked** (no account id, only Sentry's installation id)            |
| Diagnostics  | Performance Data      | Sentry timing data, 1 launch in 10; **not linked**                               |
| Diagnostics  | Other Diagnostic Data | Sentry's session note per use and the device context (model, OS); **not linked** |
| Other Data   | Other Data Types      | The push token, platform and app version, for order notifications                |

Not collected: Health and Fitness, Financial Info (payment details are entered on PayFast's page, outside the app, and the shop never has access to them), Location, Sensitive Info, Contacts, Browsing History, Search History (searches are sent to the server to answer them, not stored with the account), Usage Data, Device ID.

**Usage Data, and taps:** the app records no taps (Sentry's tap and rage-tap breadcrumbs are dropped before they are kept, and the touch boundary reads no text). A crash report's breadcrumbs name the screens shown before the error, for the crash only; that is Crash Data, not Product Interaction.

**Device ID, and why it differs from Play:** Apple's "Device ID" is a device-level identifier (the advertising identifier, the vendor identifier). The app reads neither. Sentry gives each installation of the app a random id of its own, which stays with the diagnostics and is never joined to the account, so it is declared with Diagnostics, not linked. Play counts app-instance ids as "Device or other IDs" (it names the Firebase installation id as an example), so it is declared there. Declaring Device ID on Apple anyway (not linked, for App Functionality and Analytics) is the cautious choice; it is your call.

## Google Play Console: Data safety

- **Does your app collect or share any of the required user data types?** Yes.
- **Is all of the user data collected by your app encrypted in transit?** Yes. Release builds refuse any address that isn't https (`app.config.ts`), and Android cleartext is off outside development.
- **Do you provide a way for users to request that their data is deleted?** Yes: in the app (Account, then Delete account) and on `<site>/account/delete`. See the deletion wording below.
- **Shared** (Play doesn't count service providers that work for the shop, such as Supabase, the courier, Expo/FCM, Sentry, Resend and PayFast): **none**.

Collected, all **processed**, not **ephemeral**:

| Data type (Play's name)               | Required or optional                                                                          | Purposes                                                                               |
| ------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Personal info: Name                   | Required to order                                                                             | App functionality, Account management                                                  |
| Personal info: Email address          | Required for an account; optional for guests                                                  | App functionality, Account management, Developer communications (password reset email) |
| Personal info: Phone number           | Required to order                                                                             | App functionality, Account management                                                  |
| Personal info: Address                | Required for delivery (not for pickup)                                                        | App functionality                                                                      |
| Personal info: User IDs               | Required for an account                                                                       | App functionality, Account management                                                  |
| Financial info: Purchase history      | Required to order                                                                             | App functionality                                                                      |
| Messages: Other in-app messages       | Optional (the contact form)                                                                   | App functionality                                                                      |
| App info and performance: Crash logs  | Collected automatically                                                                       | Analytics (crash diagnosis)                                                            |
| App info and performance: Diagnostics | Collected automatically (a session note per use; timing data for 1 launch in 10)              | Analytics (app health)                                                                 |
| Device or other IDs                   | Collected automatically (Sentry's installation id); the push token only with notifications on | App functionality (the push token), Analytics (Sentry's installation id)               |

Not collected: **User payment info** (card, bank and wallet details are entered on PayFast's own page, a payment service, and the shop never has access to them), Location (approximate or precise), Health and fitness, Photos and videos, Audio, Files and docs, Calendar, Contacts, Web browsing, App activity, Installed apps. ("App activity": no taps or page views are recorded for analytics; the screens named in a crash report's breadcrumbs belong to the crash log.)

## Account deletion: the same words everywhere

The decision ([YOU_MUST_DO.md](../spec/YOU_MUST_DO.md#decisions-recorded-19-november-2026-updated), "Delete my account") is to **disable** the account, not erase it. The forms must say exactly what happens:

> Deleting your account closes it at once: you can no longer log in, and notifications stop. Your email address and phone number are removed from it, so you can use them for a new account. Your name, saved addresses and orders, with the details you gave with each order, stay in the shop's records. A closed account can't be opened again.

- **Play Data safety, "data deleted":** the email address and phone number are deleted, and the push tokens are removed. The rest is kept (Play asks which data is kept and why: order records the shop needs).
- **Play's deletion URL** is `<site>/account/delete` (the website page). It works without the app.
- **Apple** asks only that deletion starts in the app (Account, then Delete account). The App Review notes say what it does ([APP_REVIEW.md](APP_REVIEW.md)).
- **The store-policy risk** of disabling rather than deleting was accepted on 20 Nov 2026.

## The website's privacy policy (live since 28 December 2026)

The policy (`app/privacy-policy/client.tsx`, website repo) covers what the app does:

- the push token, platform and app version; Expo, FCM and APNs;
- that the shop never asks for location;
- the deletion wording above;
- **Crash reports:** what a report holds (the screen, the app's version, the kind of phone), what is removed (email addresses, phone numbers, passwords, login tokens, the request's contents, headers and query), Sentry's random installation number (never the name or the customer number), the session note per use, timing data for about 1 in 10 uses, and that Sentry is set not to store the app's IP addresses;
- Sentry among "The services that run the shop for us";
- that orders placed in the app are not reported to Meta for its ads, and that the app has no ads, advertising ID or analytics; website pages the app opens run the website's Meta Pixel.

If what the app sends to Sentry changes (a customer id, a higher trace rate, screenshots), the policy and both forms change with it. `src/observability/__tests__/sentry.test.ts` and `sentryInit.test.ts` fail on a Sentry user, on per-trace sampling (a later draw changing a launch's answer), on taps being sent and on reading the touched element's text.
