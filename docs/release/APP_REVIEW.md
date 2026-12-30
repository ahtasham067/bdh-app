# App Review: demo account and review notes

## Demo account (you create it; it never goes in git, an issue or a chat)

Apple's reviewers need a login with content. Google Play asks for one too if any part is behind a login (Play Console → App content → App access).

1. On the **production** site, register a customer account for the review, for example `review@<your domain>`, with a strong password.
2. Log in on the website and save one delivery address (Sahiwal works best: pickup and delivery are both offered).
3. Don't place an order with it, unless you then take that order through to Delivered yourself. Orders can't be cancelled.
4. Enter the email and password **only** in:
   - App Store Connect → the app → App Review Information → Sign-in required.
   - Play Console → App content → App access → "All or some functionality is restricted" → add the instructions with the same login.
5. Don't paste them anywhere else: not in this repo, a chat or a ticket.

## Review notes (paste in App Store Connect → App Review Information → Notes)

> Bharawan Di Hatti is a toy and stationery shop in Sahiwal, Pakistan. The app is our storefront: customers browse products, order physical goods, and follow their orders. Orders are paid in cash on delivery. If online payment is offered at checkout, it is taken on our payment provider PayFast's own page in the browser; the app sells no digital content.
>
> • No login is needed to browse or to order as a guest. The demo account shows the logged-in screens: Account, My orders, Wishlist and saved addresses at checkout.
> • Placing an order creates a real order in our shop. Please stop at the checkout screen, or note "App Review" in the address so our staff can recognise it.
> • Notifications are for order updates only. The app asks for permission only after the first order, or from Account → Notifications, after a screen explaining why.
> • Account deletion: Account → Delete account (password needed). It closes the account at once: login stops, notifications stop, and the email address and phone number are removed. Order records are kept by the shop, as our privacy policy says.
> • The app doesn't use the device's location, camera, contacts or photos, and contains no ads or tracking.
> • Support: the contact email in App Store Connect, or Account → Contact us in the app.

## Export compliance

The app uses only the system's standard HTTPS (`ITSAppUsesNonExemptEncryption: false` in `app.config.ts`), so App Store Connect asks no encryption questions for each build.

## Things reviewers often check, and where the app answers them

| Check                                         | Where                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| Account deletion inside the app               | Account → Delete account (`app/(tabs)/(account)/account/delete.tsx`)         |
| Permission asked with a reason, not at launch | The notification explainer (`src/components/push/NotificationExplainer.tsx`) |
| Privacy policy link inside the app            | Account → Privacy policy (opens the website)                                 |
| The app works without the login               | Browse, cart and guest checkout                                              |
| No placeholder content                        | Uses the live catalogue (the production backend)                             |
