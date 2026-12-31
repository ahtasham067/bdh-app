# BDH customer app

The customer app of Bharawan Di Hatti for iOS and Android: Expo SDK 58 (React Native 0.88), TypeScript,
Expo Router. It talks only to the website's `/api/*` route handlers. Development builds only, never Expo Go.

The specification is in [docs/spec](docs/spec) (snapshot of the website repository's `docs/APP`, see
[docs/spec/SOURCE.md](docs/spec/SOURCE.md)); the build plan is
[docs/spec/STACK_AND_PLAN.md](docs/spec/STACK_AND_PLAN.md).

## Status

**M1 Foundation** is done: theme tokens and Nunito, icon and splash, the five tabs, the typed API
client with error handling, the secure session with refresh, the persisted query cache with the
offline banner, Sentry (optional DSN, personal data scrubbed), EAS profiles, Jest, Maestro and CI.

**M2 Catalog and offline** is done (branch `milestone/m2-catalog-offline`): Home in the website's
phone order (banner and collage, brand strip with "+N more", categories, trust row, featured
products, Shop our products, WhatsApp band, Visit or call us, footer links, the day-off notice once a
day), Categories, Brands ("Find a brand" past 12), one product list for all products, a category and a
brand (search kept in the route, Filters sheet with its count, removable filter chips, Clear filters,
the website's empty words, cards or rows), the Search tab (suggestions, "Search in"), the product
screen (gallery with the large view and zoom, the picker, Add to cart, WhatsApp, call, share,
description, store hours, related products), the options sheet, and the wishlist (today's prices,
Undo, "No longer available"). The cart, wishlist and preferences live on the phone (MMKV); the
catalog is kept by the offline cache rules (NON_FUNCTIONAL "What is cached"). The Account screens are M4.

**M3 Cart and checkout (COD)** is done (branch `milestone/m3-cart-checkout`; the website's M0b order
integrity is live). It follows the website's checkout since courier delivery (December 2026):

- **Cart:** the server's quote on every change, with each line's problems and stock limit, and the bill
  with the rounding adjustment. Delivery reads "At checkout", or "Free" from the free-delivery amount.
  Also: the delivery and pickup notes, the minimum order, a changed price taken and said, the day off,
  and offline the saved prices.
- **Checkout:**
  - Your details: phone required, email optional; a customer's are filled in.
  - Delivery or pickup: Delivery by courier to a city from the courier's list (searchable) and the
    address, with a customer's saved addresses (pick, Remove, a city asked for when missing, "Save this
    address to my account", at most 5). Or Pickup from shop, free, with the outlet, its Google Maps
    link, the hours and the note.
  - Cash on delivery, instructions up to 500, and the order summary.
- **Place order:** the shop's hours and the quote are asked again first. One `Idempotency-Key` per tap,
  sent with the same body on every retry of a lost answer; "We couldn't confirm your order" with Try
  again. The closed-day, minimum, changed-charge, several-reasons, 401 and 429 refusals each show their
  message. Offline it waits.
- **Order confirmation:** a guest's is read with the link's token from the secure store, with Copy link;
  a customer's with the session. A pickup shows the outlet; also the WhatsApp note.

Nothing of a checkout is kept on the phone but the cart and a guest's order token (secure store).

Known gaps:

- Pictures are cleared with the saved catalog (30 days, or a new cache version). The 150 MB cap is set
  on iOS from JavaScript and on Android by a patch of expo-image (M6).
- Right after Metro restarts, the development build can start before MMKV is ready. The app then keeps
  the cart and wishlist in memory, opens MMKV as soon as it can and merges them in (development menu,
  **Check saved data**). A reload fixes it at once.
- Links opening the app from the website's addresses (a guest's Copy link, the reset email) need the
  app links below.
- The Maestro flows ([Maestro flows](#maestro-flows)) are written and checked by Jest, but **not run**:
  this machine has no phone, emulator, `adb` or Maestro.

## Requirements

- Node 22.13 or newer (22.18+ for `npm run assets:icons`), npm
- An Expo account with access to the project, and `eas-cli` (`npm i -g eas-cli`)
- The phone and this computer on the **same Wi-Fi network**. No USB cable is used anywhere.
- For the local API: the website repo's test stack (`supabase start`, then `PARITY_NEXT_PORT=3100 npm run parity:serve`)
- Optional: [Maestro](https://maestro.mobile.dev) for the flows in `maestro/`

## Test on my phone

One command starts everything the phone needs, over Wi-Fi (no cable, no `adb`): local Supabase, the
website's test stack, the Wi-Fi forwarder and Metro.

Once:

1. Install the development build on the phone: `eas build --profile development --platform android`, then
   open the build page's link or QR code on the phone. Again only after a native change.
2. Have the website repo next to this one (`../bdh`), with `npm ci` run in both, Docker running, and the
   `supabase` CLI and `psql` installed.
3. If this computer has a firewall on, open ports 8081, 3100 and 4014 ([Firewall](#firewall)). The command
   prints the exact lines for your network.

Every time, with the phone on the same Wi-Fi as this computer:

```bash
npm run phone
```

Wait for `the app is built` (a few minutes: it builds the website, then the app), then scan the QR code
with the phone's camera. Or open BDH, choose **Enter URL manually** and type the address it prints
(`http://<LAN IP>:8081`). **Ctrl+C** stops everything it started.

- **It keeps the website's local database as it is**: the delivery charges, minimum order, days off, hours,
  products, orders and accounts there stay, start after start. It never touches the live shop. To go back to
  the seed data yourself, while it runs: `curl -X POST http://127.0.0.1:4012/reset`, then `npm run phone:cities`.
- **Delivery works at checkout** because each start loads the real Leopards cities (the read-only
  `getAllCities`, with the key in the website's `.env.local`: `LEOPARDS_API_KEY`, `LEOPARDS_API_PASSWORD`,
  `LEOPARDS_ENV`). If that fails, the start goes on and a `[cities]` line says why and how to fix it;
  `npm run phone:cities` then loads them without a restart. The test stack itself never gets the key, so it
  can't book a parcel.
- Supabase stays running at the end; `npm run phone -- --stop-supabase` stops it too (its data stays).
- What already runs (Supabase, the test stack, the forwarder) is used, and then left running.
- It refuses to start when the app's `.env.local` names an API that isn't on this computer or the home network.
- `BDH_WEBSITE_DIR="/path/to/bdh"` names another website folder; `LAN_IP=192.168.x.y` another address of
  this computer (it picks the Wi-Fi one).
- The services' own output is in `logs/` (git-ignored): `website.log`, `forwarder.log`, `supabase.log`.
- The phone can't open it? Try `http://<LAN IP>:8081/status` and `http://<LAN IP>:3100/api/health` in the
  phone's browser, then see [If the phone can't reach the computer](#if-the-phone-cant-reach-the-computer).

The next section is the same by hand, step by step.

## Run on an Android phone over Wi-Fi

1. Build and install the development app (once per native change). The APK installs from the build
   page's link or QR code on the phone; no cable.
   ```bash
   eas build --profile development --platform android
   ```
2. Start the test stack in the website repo, and keep it running (its own terminal). The app shows
   nothing from the shop without it.
   ```bash
   cd ../bdh
   supabase start
   PARITY_NEXT_PORT=3100 npm run parity:serve     # wait for it to be ready (it builds first)
   ```
3. In this repo, write the API address with this computer's current Wi-Fi address, and make the test
   stack answer on it. The stack listens on `127.0.0.1` by default, so `api:lan` forwards
   `http://<LAN IP>:3100` to it; leave it running. (With `PARITY_NEXT_HOST=0.0.0.0` in the website's
   command the stack answers on the network itself and `api:lan` isn't needed.)
   ```bash
   npm ci
   npm run lan:env      # prints the LAN IP and writes EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3100 to .env.local
   npm run api:lan      # keep running (its own terminal)
   npm run lan          # checks everything below: each line must say [yes]
   ```
4. Start Metro (its own terminal) and connect the phone:
   ```bash
   npm start            # expo start --dev-client; prints a QR code
   ```
   Scan the QR code with the phone's camera (or Google Lens): it opens BDH on this computer's Metro.
   Or open BDH and, in its launcher, choose **Enter URL manually** and type `http://<LAN IP>:8081`.
   Metro serves the LAN address; if it picks the wrong network, start it with
   `REACT_NATIVE_PACKAGER_HOSTNAME=<LAN IP> npm start`.

After changing `.env.local`, restart Metro with `npm start -- --clear` (the values are built into the
JavaScript). The Wi-Fi address changes with the network (another router, a hotspot, a new lease): run
`npm run lan:env` again and restart Metro with `npm start -- --clear`.

`npm run lan` checks, over HTTP, what the phone needs and says how to fix what fails:

| Line                                 | `NO` means                                                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| test stack answers on 127.0.0.1:3100 | The website's test stack isn't running: start it (step 2)                                                                                 |
| the phone's API address answers      | `npm run api:lan` isn't running, or it runs but the stack behind it doesn't                                                               |
| products: GET …/api/products         | What Home asks for; an empty catalog is "0 on the first page" (Home: "No products found")                                                 |
| Metro on <LAN IP>:8081               | `npm start` isn't running                                                                                                                 |
| .env.local EXPO_PUBLIC_API_BASE_URL  | The app is built with an old Wi-Fi address or `localhost` (which is the phone itself): run `npm run lan:env`, then `npm start -- --clear` |

In development the Metro terminal shows the API address the app uses (`[api] base URL: …`) and every
failed request (`[api] GET http://…/api/products?page=1&perPage=20 -> no answer (offline)` or
`-> HTTP 500 …`), and each failed screen load (`[load] list failed: unreachable`). Bodies of account
and order calls are never printed.

What the app says when a load fails:

| Cause                                                                 | Message (for the products: "load the products")                                                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| The phone is offline (NetInfo)                                        | The offline banner; a list never opened says "This list isn't saved for offline use."                                                            |
| Online, but no server answers (the stack or `api:lan` stopped; a 502) | "We couldn't reach the shop to … Please try again in a moment.", and the banner "We can't reach the shop right now" until the shop answers again |
| No answer within 15 s                                                 | "The shop took too long to answer while trying to … Please try again in a moment.", and the same banner                                          |
| The server failed (500)                                               | "Something went wrong on our end while trying to … Please try again in a moment."                                                                |
| An answer the app can't read (not the contract's shape)               | "We got an answer we didn't expect while trying to … Please try again in a moment."                                                              |

Each comes with **Try again**. Products already on the phone stay shown instead of an error. When the
stack is down, `api:lan` answers the phone with a 502 and prints in its terminal what to start.

In the development build's menu (shake the phone): **Check API connection** (`GET /api/health` at
`EXPO_PUBLIC_API_BASE_URL`), **Check saved data** (whether MMKV is open) and **Send Sentry test error**.

The test stack has no brands at first. To see the brand strip, Brands and the brand filters, turn some
on through its control server (0 to 200; `{"count":0}` turns them off again):

```bash
curl -X POST http://127.0.0.1:4012/brands -d '{"count":13}'
```

### Check M2 on the phone

With the test stack, `npm run api:lan` and `npm start` running, open BDH from the QR code, then:

1. **Home**: the logo, the heart and the search pill; the banner with three products; "Shop by brand"
   with 4 brands and "+N more"; "Shop by category"; the trust row; "Featured products"; "Shop our
   products" with its count, Card/List view, search and category chips; the WhatsApp band; "Visit or
   call us"; the footer links. Pull down to refresh.
2. **+N more** opens Brands: "13 brands", tiles with an initial and "N products", and "Find a brand"
   (type `012`). A tile opens the brand's products with its categories as chips.
3. **Categories tab**: a tile per category, then Browse all products. A category opens its list with
   its description, the Filters button and the brand chips in the Filters sheet.
4. **Lists**: Filters shows Category, Brand, Sort by and Price range; pick a brand and a price (Min
   500, Max 100 is swapped to 100 to 500). The Filters button shows the count; the chips above the
   list remove one filter each ("Remove filter …"); Clear filters goes back to every product. A brand
   with nothing in the category says "No Brand 001 products in …". The Card/List choice is remembered.
5. **Search tab**: type `pen`: Brands and Products suggestions after a short pause, "View all results
   for “pen”". "Search in" (All products, a category or a brand) keeps the suggestions to it.
6. **Product**: the gallery (the test products have no pictures, so the kind's drawing shows, with no
   magnifier); the price, "Choose …" until a choice is made, the stock, the stepper and Add to cart in
   the bottom bar. Add to cart puts the count on the Cart tab and "N in cart" on the card. "Order on
   WhatsApp" opens WhatsApp with the product and choice; Share opens the share sheet with the web link.
7. A card's **Choose size / color / options** opens the options sheet; Add to cart closes it.
8. **Wishlist**: tap a heart, then the Home heart: "Your wishlist" with today's prices; take one off
   with its heart and **Undo**; empty, "Your wishlist is empty" and Back to shopping.
9. **Offline**: turn on airplane mode. The banner shows; Home says "Showing what you saw last" with
   "Saved … ago"; lists you opened still show their first page ("More products need a connection"
   below); a filter you never opened says "This list isn't saved for offline use."; the Search tab
   shows no suggestions; Add to cart still works. Turn airplane mode off: the banner goes and the
   lists refresh.

### Paying online on the phone

Online payment (`docs/plans/payfast.md`) shows at checkout only while the server offers it. The test stack
does, with a mock of PayFast: a page with buttons for each outcome. No real payment, no real PayFast. With
the test stack, `npm run api:lan` and `npm start` running, and port 4014 open too (below):

1. Put a product in the cart, choose **Pickup from shop**, fill in a name and a phone number, choose
   **Easypaisa** and press **Place order and pay**. The mock's page opens over the app.
2. **Decline**: the app comes back by itself (or with **Back to the BDH app**) and says "Payment not
   completed". **Try paying again**, then **Pay**: "Payment received", and the order says "Paid".
3. Order again and **close the browser** without paying: "Payment not completed". **Cancel the order**: its
   items are back in the cart.
4. Order again and, on the mock's page, **stop the app** (swipe it away). Open it again: it goes to the
   Payment screen by itself.
5. **Airplane mode** on the Payment screen: its buttons wait and it says so; back online, it checks by itself.
6. With **TalkBack**: the title and each change of state are read, and while a payment is processing no pay button is offered.

`npm run api:lan` forwards the mock (`http://<LAN IP>:4014`) and changes the stack's own addresses in its pages
to this computer's; the real sandbox needs neither.

### Firewall

The phone must reach two TCP ports on this computer: **8081** (Metro) and **3100** (the test stack), and
**4014** to pay on the PayFast mock. With
`ufw` (Ubuntu), allow them from the home network only (adjust `192.168.1.0/24` to yours; `npm run lan`
shows the address):

```bash
sudo ufw allow from 192.168.1.0/24 to any port 8081 proto tcp
sudo ufw allow from 192.168.1.0/24 to any port 3100 proto tcp
sudo ufw allow from 192.168.1.0/24 to any port 4014 proto tcp   # only to pay on the PayFast mock
```

With `firewalld`: `sudo firewall-cmd --add-port=8081/tcp --add-port=3100/tcp` (add `--permanent` to keep
it). Check from the phone: open `http://<LAN IP>:8081/status` in its browser; it should show
`packager-status:running`. Use this only on a network you trust: the test stack holds test data only, but
anyone on the same network can reach it while the ports are open.

### If the phone can't reach the computer

Some routers keep Wi-Fi devices apart ("AP isolation", "client isolation", or any guest network). The
phone's browser then can't open `http://<LAN IP>:8081/status` even with the firewall open.

- Turn off AP or client isolation in the router's Wi-Fi settings, or join both devices to the main
  (not guest) network.
- Or use the phone's hotspot: connect this computer to it, then run `npm run lan:env` again (the address
  changes) and restart Metro with `npm start -- --clear`.
- Or `npm run start:tunnel` (`expo start --dev-client --tunnel`; the first run installs `@expo/ngrok`).
  This tunnels **Metro only**: the app's screens load, but the API on port 3100 isn't tunnelled, so API
  calls still need the phone on the same network (the hotspot above). Don't expose the test stack to the
  internet with a public tunnel.

### Maestro on the phone, without a cable

Maestro drives an Android phone through `adb`. Over Wi-Fi this works with Android 11+ **Wireless
debugging** (Settings, Developer options, Wireless debugging, "Pair device with pairing code"):

```bash
adb pair <phone IP>:<pairing port>      # enter the 6-digit code shown on the phone
adb connect <phone IP>:<port>           # the port shown on the Wireless debugging screen
npm run e2e:smoke:dev                   # Metro running; opens the app on http://<LAN IP>:8081
```

`adb` comes with Android platform-tools (`sudo apt install adb`). Phones on Android 7 to 10 have no
wireless pairing. Other ways to run the flows:

- **EAS Workflows** (`eas workflow:run .eas/workflows/e2e-smoke.yml`, an Android emulator and an iOS
  simulator in the cloud): Maestro jobs need a **paid Expo plan** (on the free plan EAS answers "Running
  maestro_test jobs requires a paid plan"). This is also the only way to run the iOS flows from Linux.
- **An Android emulator on this computer:** needs hardware virtualization (Intel VT-x enabled in the
  BIOS, so that `/dev/kvm` exists) and about 6 GB of free disk for the Android SDK, emulator and image.

### What else used a cable, and the wireless way

| Step                                      | Wireless way                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| Installing the development APK            | The EAS build page's link or QR code, opened on the phone                        |
| Loading the JavaScript                    | Metro over Wi-Fi (`npm start`), or `npm run start:tunnel`                        |
| Reaching the local API                    | `http://<LAN IP>:3100` with `npm run api:lan`                                    |
| Maestro on a physical phone               | Wireless debugging (Android 11+), or EAS Workflows                               |
| iPhone against the test stack (later)     | The same LAN address and forwarder; the iPhone needs the Apple Developer Program |
| Push and links that open the app (M4, M5) | Physical phones over Wi-Fi or mobile data; nothing needs a cable                 |

**M4 Account and orders** is done (same branch; the website's M0c account closing and M0f app-link
routes are live):

- **Account tab** (designs 28, 28b): logged in, the name and contact details, My orders, Wishlist,
  Change password, Log out, Stores and hours, Contact us, Rate us on Google, About BDH, the Help pages
  and Delete account; logged out, "Log in to see your orders" with Log in and Create account.
- **Log in, Create account, Forgot password, Reset password, Change password** (designs 24 to 30, 52)
  inside the Account tab, with the website's checks and words. A page that needs a login sends the
  customer there with its reason ("Please log in to see your orders.") and back after.
- **Session:** tokens in the secure store only; a session at launch is checked with `GET /api/me`;
  logging out (or a session the server ended) forgets the profile, addresses and orders, in memory and
  saved, and keeps the cart, wishlist and catalog. A wrong password while changing it or closing the
  account is only a wrong password: it never logs out.
- **Delete account** (design 32): the closing text, the password, then the website's "Account closed".
- **My orders** (designs 22, 41): 10 at a time with Show more orders; the status and Pickup pills, the
  day, items, payment and phone, the charge still to be set, and the parcel line with Track.
- **Order details** (design 23), sharing one view with the order confirmation: "Your parcel" once the
  courier has it (the consignment number with Copy, the courier's events, Track your parcel) and
  Track your order on delivery orders. Track opens the website's `/track` page in the in-app browser.
  The last 20 orders and 20 order details are saved 3 days for offline.
- **Stores and hours, Contact us, About BDH** (designs 34 to 36): the outlets, the hours, Call and
  WhatsApp; the contact form (`POST /api/contact`); only the website's own words on About.
- **Update prompts** (designs 54, 55): `GET /api/app/config` (never saved). A newer version shows
  "Update available" on Home once per version; below the minimum, checkout shows "Please update the
  app to place an order." with Update the app, and browsing and My orders still work.

Known gaps in M4:

- **App links** (the website's `https://…/reset-password?token=…`, `/orders/…` opening the app) are
  configured since M6 but off: `APP_LINKS_HOST` turns them on (`intentFilters` and
  `associatedDomains` for the website's 11 paths). They still need the production domain,
  `APPLE_TEAM_ID` (website env, for its `/.well-known/apple-app-site-association`), the Play
  app-signing SHA-256 in the website's `public/.well-known/assetlinks.json` (now `[]`) and a new build.
  Until then the app's own scheme works: `bdh://reset-password?token=…`, `bdh://orders`.
- Contact us leaves out design 34's embedded map (a map module and a new build; Open in Google Maps
  covers it) and the FAQ answers (worded by the website with its own address): Help > FAQ opens them.
- The forced update needs `APP_ANDROID_STORE_URL` / `APP_IOS_STORE_URL` on the server for its Update
  button; without them the button is off.

**Online payment (PayFast)** is done in the app, and off until the shop switches it on
(`docs/plans/payfast.md`; the website's PR #49):

- **Checkout** offers card or bank account, Easypaisa and JazzCash only while `flags.onlinePayments` and the
  settings both say so; cash on delivery stays the default.
- **PayFast's own page** opens in the in-app browser, through a link from the website. No card, bank or wallet
  detail passes through the app.
- **The Payment screen** (`/payment/<id>`) shows only what the server says: received, processing, not
  completed, expired, failed or cancelled. It never believes the browser. A payment under way when the app was
  closed is looked up when it opens again.

**M5 Push notifications** is done in the app (branch `milestone/m5-push`; the website's M0d push is
live, and sends once `EXPO_ACCESS_TOKEN` is set):

- **Registration** (`src/push/`): `POST /api/push/devices` with the Expo push token, the platform,
  the app version and the guest orders placed on this phone (each with its guest token, the newest 20).
  At every launch while the switch is on and the permission granted, after a login (the customer's
  bearer token: the phone follows their orders), after a guest order, when Android rolls the token,
  and when the phone is back online after a registration that didn't go through.
- **Unsubscribe:** `DELETE /api/push/devices/{token}` (URL-encoded) on logout, before the session ends,
  and when the switch is turned off; offline, it is kept and sent first once the server answers. A
  closed account's phones are removed by the server; the app forgets its token.
- **The explainer** (design 56): on the confirmation of the first order placed on this phone, while the
  server sends pushes (`flags.push`) and the system has never asked: "Order updates", Turn on (then the
  system prompt) or Not now. Never shown again after it is answered, never on first launch.
- **Account → Notifications** (design 31), logged in and out: the "Order updates" switch for this phone,
  "Only order updates. No offers or marketing.", and when the phone's settings block them
  "Notifications are off in your phone's settings." with Open settings.
- **Taps** open the order: `/orders/<id>` Order details (logged out: Log in first, then the order),
  `/order-confirmation/<id>` a guest's confirmation with its saved token; from a cold start, the
  background or the foreground. Anything else opens Home.
- **Foreground:** the push shows as a banner (sound, no badge) and the order's screens refresh.
- **Android:** the channel `order-updates` ("Order updates", importance high), the white status-bar icon
  tinted navy; `google-services.json` only from the EAS file variable `GOOGLE_SERVICES_JSON`, and no
  other Firebase SDK. **A new development build is needed** (the expo-notifications plugin).
- The push token is kept in the secure store and only ever logged or reported masked
  (`ExponentPushToken[abcd…]`), as the website does.

Known gaps in M5:

- **No real push yet.** Android needs Firebase (a project with the app `pk.bdh.app`, its
  `google-services.json` as the EAS file variable `GOOGLE_SERVICES_JSON`, and the FCM v1 service-account
  key uploaded with `npx eas-cli@latest credentials`), then a new build. iOS needs the Apple Developer
  Program and an APNs key in EAS. The website needs `EXPO_ACCESS_TOKEN` (Production). Until then the
  development build checks against the test stack's push mock with a stand-in token (below).
- Guest orders placed before M5 aren't in the phone's list of guest orders, so they aren't followed.
- Phones without Google Play services (Huawei) get no pushes; the order's state shows when it is opened.
- A guest's "placed" push usually goes out before the app links the order, so guests hear from
  "confirmed" on (the website's design).

**M6 Hardening and release** is done in the repo (branch `milestone/m6-release`). What only phones,
stores and your accounts can finish is in the [release checklist](#release-checklist-m6) and
[docs/release/RELEASE_PLAN.md](docs/release/RELEASE_PLAN.md).

- **Accessibility:**
  - Every Jest test ends with an audit of what it rendered (`src/test/a11y.ts`, run from
    `jest.setup.ts`). It checks that each control has a name and a role and a 48-point touch target,
    counting `hitSlop`. Switches and links inside text are exempt, as WCAG allows.
  - The audit found small targets: the wishlist heart, chips, the view toggle, swatches, the footer
    links, the card's brand and name links, and the search field. Each now reaches 48 points.
  - Large text: fixed heights around text became minimum heights. A test allows
    `allowFontScaling={false}` only on the logo tile, the cart badge and the About logo, and a font
    limit only on the tab labels (1.4×, as the system tab bars).
  - Contrast: a test checks the WCAG ratios of the token pairs in use (text ≥ 4.5, icons and borders
    ≥ 3).
- **Performance:**
  - Android's picture cache is capped at 150 MB: `patches/expo-image+58.0.19.patch` (patch-package,
    run at `npm install`) sizes Glide's disk cache. A test fails if expo-image changes without the
    patch.
  - The gallery doesn't prefetch the next picture on an expensive connection. NetInfo's
    `isConnectionExpensive` means mobile data on iOS, and a metered network on Android (mobile data,
    a hotspot or metered Wi-Fi).
  - Icons are imported one by one. The production JavaScript (Hermes bytecode) went from 9.98 MB to
    7.51 MB on Android, and from 9.72 MB to 7.28 MB on iOS. Assets are 1.8 MB.
- **Hardening:**
  - Sentry's scrubbing is tested per kind of data, for errors, timing data (transactions) and breadcrumbs. The query of every address is cut, push tokens are masked, and taps are never sent.
  - Release builds refuse a missing or http `EXPO_PUBLIC_API_BASE_URL`.
  - EAS Update: `expo-updates`, runtime version `fingerprint`. Each report is tagged
    `expo-update-id`, `expo-is-embedded-update` and `expo-channel`.
- **Release config:**
  - `eas.json`: each profile reads its EAS environment; preview builds number themselves; submit
    profiles `internal`, `closed` (Play alpha) and `production` (10% staged rollout).
  - Unused Android permissions are blocked: storage, biometrics, and outside development the overlay.
  - The iOS privacy manifest repeats every required-reason API of the installed packages; a test
    checks it.
  - App links are ready behind `APP_LINKS_HOST`.
- **Store material** in [docs/release](docs/release):
  - the listing text;
  - the screenshots to take;
  - the App Privacy and Data safety answers;
  - the App Review notes;
  - the release plan.

Known gaps in M6:

- **Nothing was run on a phone here:** this machine has no emulator (no KVM), no `adb` and no Maestro.
  Still to do on your devices: the device targets, VoiceOver and TalkBack, the Android cache cap and the
  F/S flows (see the release checklist).
- **Meta and the privacy policy (closed 28 December 2026, website PR #39):** the website's server no
  longer reports the app's orders to Meta (Conversions API), and the privacy policy covers the app's crash
  reports. [PRIVACY_ANSWERS.md](docs/release/PRIVACY_ANSWERS.md#meta-and-app-orders-decided-and-done) has
  the store answers that follow.
- Android Data Saver and iOS Low Data Mode aren't readable from JavaScript. "Expensive" is the closest
  signal, and it is stricter on iOS: no prefetch on mobile data at all.
- `npm run shared:check` stays local: CI doesn't have the website repo next to this one.
- **A new development build is needed:** `expo-updates`, the expo-image patch and the permission list
  are native.

### Check M3 on the phone

The test stack must run on the website's `main` (with M0b and courier delivery). Its city list starts
empty (then only Pickup works); give it some cities through its control server:

```bash
curl -X POST http://127.0.0.1:4012/courier-cities -H 'Content-Type: application/json' \
  -d '{"cities":[{"id":"1","name":"Sahiwal"},{"id":"2","name":"Lahore"},{"id":"7","name":"Okara"},{"id":"9","name":"Karachi"}]}'
```

With it, `npm run api:lan` and `npm start` running, open BDH, then:

1. **Cart**: add two products (one with a choice). The Cart tab shows:
   - the lines with their pictures (or drawings), "₨X each", the stepper and the bin;
   - the "Order summary": Subtotal, "Delivery charges: At checkout", "Total ₨… + delivery";
   - "Add ₨… more for free delivery." and the notes ("Delivery: worked out at checkout from your city and
     your parcel's weight…", "Or pick up from our shop (Urdu Bazar, Sahiwal) for free", "Cash on
     delivery available");
   - Continue shopping, and the bar with **Proceed to checkout**.

   Change a quantity: the bill follows. Remove every line: "Your cart is empty".

2. **Checkout**: "Your details" with "No account needed". Tap **Place order** with everything empty: each
   field says what is wrong, the city too. Fill in a name and `0300 1234567`.
3. **Delivery**: tap "City *", type `lah` and pick Lahore. "Delivery charges" shows the server's charge
   (e.g. ₨240.12), with the rounding adjustment and a whole-rupee Total. Type an address of 10+
   characters.
4. **Pickup from shop**: the outlet "Outlet 1, Urdu Bazar" with **Open in Google Maps**, the hours and
   "We will call you when your order is ready to collect…"; no address or city; Delivery charges
   "Free"; payment "Cash at pickup".
5. **Order instructions**: the counter "n / 500".
6. **Place order**: the button says "Placing order..."; then **Order confirmation**:
   - "Order confirmed!" and "Thank you for your order · Order #N";
   - the items; "Shipping address" with the address and city (a pickup: "Pickup from shop" with the
     outlet); "Delivery" and "Payment method";
   - the bill, then "Keep this page's link…" with **Copy link** ("Link copied"), Continue shopping, and
     "What happens next?".

   The Cart tab's count is gone.

7. **No cities** (`curl -X POST http://127.0.0.1:4012/reset` brings the stack back to its seed): Delivery
   says "Delivery is not available right now, please choose Pickup." and Pickup is chosen.
8. **Offline**: with items in the cart, turn on airplane mode.
   - The Cart says "Prices will be checked when you're online."
   - The bar says "You're offline. Connect to the internet to check prices and place your order.", with
     Proceed to checkout off.
   - On Checkout, Place order is off with the same words and Try again.

   Turn airplane mode off: the prices are checked again.

9. **Day off** (an admin day off for today on the stack): the cart shows "The shop is closed today" and
   the dialog once; Proceed to checkout is off.

### Check M4 on the phone

Same set-up as M3 (test stack, `npm run api:lan`, `npm start`). No new native module: the current
development build is enough. The seeded customer is `ali@example.com` (or `03001234567`) with
`password123`.

1. **Account tab, logged out**: "Log in to see your orders" with Log in and Create account, then
   Wishlist (with its count), Shop (Stores and hours, Contact us, Rate us on Google, About BDH) and Help.
2. **Log in**: tap Log in. "Log in to your account". Wrong password: "Invalid email/phone number or
   password." Then `ali@example.com` / `password123`: back on Account with "Ali Customer" and
   "email · phone". The eye shows the password. Log in again with the phone number `03001234567`.
3. **My orders**: the orders newest first, each with its pill (Pending amber, Approved violet, On the way
   blue, Delivered green), "day · n items · COD · phone", and View details. More than 10: Show more
   orders. A pickup order shows "Pickup".
4. **Order details**: "Thank you for your order", "Order #N · day", the pill, the items, the address (or
   the outlet), the bill, View my orders, Continue shopping, and Track your order on a delivery order
   (opens the website's `/track` in the in-app browser). An order the shop booked with the courier
   shows "Your parcel" with Copy and the events.
5. **Checkout logged in**: your details filled in, the saved addresses; after Place order, "View my
   orders" opens My orders. Logged out, checkout's "Have one? Log in" opens Log in with "Please log in
   to place your order." and comes back to checkout.
6. **Change password**: a short one: "New password must be at least 8 characters long."; different
   ones: "New password and confirm password do not match."; a wrong current one: "Current password is
   incorrect." (still logged in); then the change: "Password updated successfully". Change it back.
7. **Log out**: back to the logged-out Account; My orders now asks to log in ("Please log in to see your
   orders."). The cart and wishlist are still there.
8. **Create account and delete it** (a new email, e.g. `app+1@example.com`, and a new phone number):
   different passwords say "The passwords don't match…"; an email already used shows under the field and
   on top. Created: logged in at once. Then Delete account: a wrong password says "Password is
   incorrect."; the right one shows "Account closed". Log in with it again: refused.
9. **Forgot password**: any email: "If an account exists with that email, a reset link has been sent."
10. **Reset password link**: in the phone's browser open `bdh://reset-password?token=x`: Reset password
    opens in the Account tab. Short or different passwords give their messages; the token `x` gives
    "This password reset link is invalid or has expired. Please request a new one."
11. **Stores and hours, Contact us, About BDH**: the outlets with Open in Google Maps, the hours, Call
    and WhatsApp. Contact: Send message stays off until every field is filled; sent: "Your message has
    been sent successfully!" and the form clears; offline, Send message is off but Call and WhatsApp
    work.
12. **Update prompts**: the test stack sets them for iOS only (newest 1.3.0, oldest allowed 1.0.0) and
    keeps Android unset whatever the shell holds, so on an Android phone neither shows: Home has no
    "Update available" and checkout is as usual. The dialog (once per version, Not now) and the blocked
    checkout are covered by Jest. The server's answer can be seen with
    `curl 'http://127.0.0.1:3100/api/app/config?platform=ios&version=1.0.0'`.
13. **Offline**: with My orders opened once, turn on airplane mode: the list and the opened orders still
    show, with "Saved … ago".

### Check M5 on the phone

**A new development build is needed** (the expo-notifications plugin):
`npx eas-cli@latest build --profile development --platform android`, then install it from the build
page. Same set-up as M4 (test stack, `npm run api:lan`, `npm start`). The test stack sends to its Expo
mock (`PUSH_API_BASE`), never to Expo; its control server on `127.0.0.1:4012` shows what was sent.

Without Firebase the phone gets no real Expo token, so development builds take a stand-in: put
`EXPO_PUBLIC_PUSH_TEST_TOKEN=ExponentPushToken[bdh-dev-phone]` in `.env.local` and restart Metro
(release builds ignore it).

1. **The whole server side, without the phone:** `npm run push:check`. It registers as
   `ali@example.com` and as a guest, places, sets the charge, confirms, ships and delivers an order,
   and checks that each push went once with its channel, tag and link; then unsubscribes. At its end it
   puts the stack back to its seed (as `e2e:api` does), so run it before the steps below, and give the
   cities again ([Check M3](#check-m3-on-the-phone)) if you gave them before.
2. **Explainer:** log out, place a guest order. On the confirmation: "Order updates" with Turn on and
   Not now. Turn on, then Allow on Android 13+ (Android 7 to 12 never ask: the sheet doesn't show).
   `curl -s 127.0.0.1:4012/push/devices` lists `ExponentPushToken[bdh-dev-phone]` following the order.
   A second order: no explainer.
3. **Switch:** Account → Notifications: "Order updates" on. Turn it off: `/push/devices` no longer lists
   the phone. Turn it on: listed again.
4. **Login moves the phone:** log in as `ali@example.com` / `password123`: `/push/devices` shows the
   phone with ali's user id.
5. **Events:** on the website's admin (`http://127.0.0.1:3100/admin`, `superadmin` / `superadmin123`),
   set the delivery charge, then Approved, On the way, Delivered on ali's order.
   `curl -s 127.0.0.1:4012/push` lists one push per event, each with `channelId` `order-updates`,
   `tag` and `threadId` `order-<id>` and `data.url` `/orders/<id>`. Setting one again sends nothing.
6. **Taps** (no real push without FCM): the development menu's **Show a sample order push in 8 s**
   schedules a local notification with an order's data (the newest of My orders when logged in, else
   the newest guest order). Within the 8 seconds put the app in the background, or swipe it away (a cold
   start), or keep it open (shown as a banner); tap it: Order details opens (a guest's order: its
   confirmation). Logged out, a customer's order asks to log in first, then opens.
7. **Blocked:** in the phone's settings turn notifications off for BDH. Account → Notifications says
   "Notifications are off in your phone's settings." with Open settings; turn them on there and come
   back: the switch is on.
8. **Log out:** `/push/devices` no longer lists the phone; it is registered again (no customer) at the
   next launch.

### Check M6 on the phone

**A new development build is needed:** `npx eas-cli@latest build --profile development --platform android`.
The set-up is the same as M4 and M5. A development build ignores EAS Update, so updates are checked
in internal testing.

1. **Touch targets:** tap the wishlist heart on a card, the chips in Filters, the grid and list
   toggle, the colour swatches and the footer links, each near its edge. Each one responds.
2. **Large text:** in Android Settings → Display → Font size, choose the largest, and Display size the
   largest too. Then check Home, a product, Cart and Checkout: the text wraps, nothing is cut, prices
   are whole, and the buttons grow.
3. **Picture cache:** browse many products and categories with pictures. Then Settings → Apps → BDH →
   Storage: the cache stays under about 150 MB (plus the saved catalog).
4. **Mobile data:** turn Wi-Fi off and open a product with several pictures. The next picture loads
   only when it is swiped to. With Wi-Fi on, it is ready before the swipe.
5. **Permissions:** Settings → Apps → BDH → Permissions lists only Notifications.
6. **TalkBack:** the checklist in [Release checklist (M6)](#release-checklist-m6).

## Release checklist (M6)

The release gate of [TEST_PLAN.md](docs/spec/TEST_PLAN.md#release-gate), item by item. The order of
the store steps and their commands are in [docs/release/RELEASE_PLAN.md](docs/release/RELEASE_PLAN.md).

| Gate item                                                                                                   | Where it stands                                                                                                                                                                                                    | What is left                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All **F** flows pass on the emulator and simulator matrix; the **S** subset passes on the physical devices  | Covered by Jest and React Native Testing Library; Maestro has the smoke flow and 10 main journeys, checked by Jest, not run                                                                                        | Write the flows ([End-to-end checks to add later](#end-to-end-checks-to-add-later)), then run them (Wireless debugging, or EAS Workflows)                                                                                                                                                                                        |
| Contract tests against the test stack and CI, parity included (176 match, 125 expected, 0 diff, 16 skipped) | This repo's CI: lint, formatting, types, Jest (with the accessibility audit) and the API types. `npm run e2e:api` (every answer checked against the contract) and `npm run push:check` pass against the test stack | Parity runs in the website repo's CI: check that it is green on the commit that goes live                                                                                                                                                                                                                                        |
| Crash-free sessions ≥ 99.5% in internal testing for 3 days                                                  | Sentry is wired, scrubbed, and tagged with the update id                                                                                                                                                           | Internal testing, then Sentry → Releases                                                                                                                                                                                                                                                                                         |
| Manual VoiceOver and TalkBack                                                                               | The audit checks names, roles and targets in every test                                                                                                                                                            | The checklist below, on one iPhone and one Android phone                                                                                                                                                                                                                                                                         |
| Manual check that nothing personal appears in Sentry                                                        | Scrubbing is tested per kind of data, for errors, timing data and breadcrumbs; taps are never sent (`src/observability/__tests__/sentry.test.ts`, `sentryInit.test.ts`)                                            | Force an error on a preview build while logged in, after a guest order and with a search; touch your name and address on an order and on Account. In Sentry, check that no name, phone, email, address, token or search term appears, in the error, its breadcrumbs or a transaction's spans, and that no tap breadcrumb appears |
| Google Play, first release: closed test, 12+ testers for 14 days in a row, then Apply for production        | `eas.json` submit profiles `internal`, `closed`, `production`                                                                                                                                                      | [RELEASE_PLAN.md](docs/release/RELEASE_PLAN.md) steps 1 to 4                                                                                                                                                                                                                                                                     |

Also before the first store build:

- [x] The Meta decision: no Meta for the app's orders, deployed on the website 28 December 2026 ([PRIVACY_ANSWERS.md](docs/release/PRIVACY_ANSWERS.md#meta-and-app-orders-decided-and-done)).
- [ ] Whether website pages the app opens keep the website's Meta Pixel ([YOU_MUST_DO.md](docs/YOU_MUST_DO.md) §3).
- [ ] The production site address, then `EXPO_PUBLIC_API_BASE_URL` in the production EAS environment.
- [ ] The test backend, then `EXPO_PUBLIC_API_BASE_URL` in the preview EAS environment.
- [ ] Sentry, Firebase (`GOOGLE_SERVICES_JSON`) and the APNs key in EAS.
- [ ] The store listing and the privacy forms filled in from [docs/release](docs/release).
- [x] The website's privacy policy covers crash reports and online payment (30 December 2026).
- [ ] The demo account in App Store Connect and Play Console only.
- [ ] Android cache cap confirmed on a phone ([Check M6](#check-m6-on-the-phone), step 3).
- [ ] The device targets measured (below).
- [x] SDK 58 updates taken on 30 December 2026: `npx expo-doctor` passes 20 of 20. Run
      `npx expo install --check` again before the first store build. A new expo-image needs its patch
      re-made: edit `ExpoImageAppGlideModule.kt` again, then `npx patch-package expo-image`. The
      picture-cache test fails until that is done.
- [ ] A new development build for your phone: these updates change native code
      (`npx eas-cli@latest build --profile development --platform android`).

### VoiceOver and TalkBack

Turn on VoiceOver (iPhone: Settings → Accessibility → VoiceOver) or TalkBack (Android: Settings →
Accessibility → TalkBack). Then go through the app with swipes only.

1. **Home → a category → a product → Add to cart → Cart → Checkout as a guest → Place order → the
   confirmation.** Each control reads its name and role, for example "Add to cart, button", "Filters,
   button" or "Card view, selected". No control reads only "button" or "unlabelled".
2. **The product gallery** reads "<name>, image 2 of 5", and the price reads as a price.
3. **The reading order follows the screen**, top to bottom. The offline banner, a notice and an error
   message are read where they appear. A notice with text only reads as one element; a notice with a
   button (Try again, Undo) lets each part be reached.
4. **What is said without moving the focus** (docs/plans/announcements.md). Each should be heard once,
   after the control's own name, and not again when nothing changed:
   - a form sent with fields wrong (Log in, Create account, Checkout): their errors in one sentence;
     a refusal from the server, and the form's outcome (Contact, the password pages, Delete account);
   - going offline on a form: the banner, then "You're offline. Connect to the internet and try again.";
   - a card's Add to cart: "<name> added to your cart", then "2 in cart" after + and "<name> removed
     from your cart" after the last −; a refusal for stock on each press;
   - a quantity's − and + (the product screen, the options sheet, the cart): "Quantity 3 pieces";
   - the cart's problems ("Only 3 pieces…", "One item needs your attention…") when they appear, not
     again while the cart checks the same answer;
   - the wishlist heart and Remove; Copy (the consignment number, the order link): on each copy;
   - the gallery: "Image 2 / 5" as the pictures change (iPhone: said by the app; Android: its live
     region);
   - on another tab or under another screen, a change isn't said, nor when you come back to it;
   - Home failing to load: one announcement, "Couldn't load. Pull to refresh.";
   - on Android, after a quantity change in the cart: whether "Checking prices and stock…" is read
     too, and whether Add to cart, while focused, reads "Added to cart" (note either for a later fix);
   - on Android 16 and later, that TalkBack still speaks these (the platform lets screen readers
     ignore app announcements; if it does, note it: the fallback is in the plan's "Not in this
     change").
5. **Sheets and dialogs** (Filters, the options sheet, the closure notice, the notification explainer):
   - focus moves into them;
   - the close button is read;
   - the back gesture closes them (Android back; the two-finger scrub on iOS).
6. **Account:**
   - log in with the keyboard, one field after the other;
   - the Notifications switch reads "Order updates, switch, on";
   - Delete account reads its warning before the button.
7. **Search:** typing and the suggestions are read, and choosing one opens the results.
8. **Reduce motion** on (iOS Accessibility → Motion; Android Remove animations): the gallery doesn't
   animate.

### Device targets

[NON_FUNCTIONAL.md](docs/spec/NON_FUNCTIONAL.md#performance-targets) sets targets for the reference
devices. They can only be measured on phones and store builds; fill in the last column.

| Measure                                     | Target                                                      | How to measure                                                                                                                                                                                                                                                                                                    | Measured |
| ------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Cold start to Home with cached content      | ≤ 2 s mid-range Android and iPhone 8; ≤ 4 s low-end Android | Sentry → Performance → app start (1 launch in 10 traced, all of its screens; Sentry shows about a tenth of the real traffic, as each traced launch reports a sample rate of 1, while durations are as measured) in internal testing. On Android also `adb shell am start -W pk.bdh.app/.MainActivity` (TotalTime) |          |
| First launch to Home with network data (4G) | ≤ 4 s mid-range                                             | The same, after clearing the app's data                                                                                                                                                                                                                                                                           |          |
| Product list scrolling                      | 60 fps; < 1% janky frames, mid-range                        | Sentry slow and frozen frames. On Android, `adb shell dumpsys gfxinfo pk.bdh.app` after scrolling a long list (Janky frames)                                                                                                                                                                                      |          |
| Tap to visual response                      | < 100 ms                                                    | By eye on the low-end phone: buttons, chips, Add to cart                                                                                                                                                                                                                                                          |          |
| Download size                               | ≤ 30 MB                                                     | Play Console → App bundle explorer (download size per device); App Store Connect → the build → App Store file sizes. JavaScript is 7.5 MB of it, assets 1.8 MB                                                                                                                                                    |          |
| Memory while browsing                       | < 250 MB on low-end                                         | `adb shell dumpsys meminfo pk.bdh.app` (TOTAL PSS) after 5 minutes of browsing; Xcode Instruments on iPhone                                                                                                                                                                                                       |          |
| Battery and data                            | No background polling                                       | Settings → Battery → BDH after a day: no background use                                                                                                                                                                                                                                                           |          |
| Crash-free sessions                         | ≥ 99.5% per release                                         | Sentry → Releases                                                                                                                                                                                                                                                                                                 |          |

## Environment

Names only in git. Development values go in `.env.local`. Build values go in EAS environment variables:
each build profile reads its own environment (`eas.json` `environment`: development, preview,
production). Use `eas env:create`, with visibility "secret" for keys. `eas.json` `env` keeps only
what isn't secret and never changes (`EXPO_PUBLIC_APP_ENV`). `eas update --environment …` doesn't read
`eas.json`'s `env`, so `EXPO_PUBLIC_APP_ENV` is also set in the preview and production EAS environments
([RELEASE_PLAN.md](docs/release/RELEASE_PLAN.md) step 5).

| Name                                                | What                                                                                                                                                                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_APP_ENV`                               | `development`, `preview` or `production` (cleartext HTTP only in development)                                                                                                                                        |
| `EXPO_PUBLIC_API_BASE_URL`                          | The API: the website itself, or `https://api.<domain>`; development: `http://<LAN IP>:3100` (`npm run lan:env`). Preview and production: an https address in their EAS environment (the build refuses anything else) |
| `EXPO_PUBLIC_SITE_URL`                              | Optional: the website's address for its pages and shared links when the API has its own host; unset, the API's address. https and no path in preview and production (the build refuses anything else)                |
| `EXPO_PUBLIC_SENTRY_DSN`                            | The `bdh-app` Sentry project's DSN; empty turns reporting off                                                                                                                                                        |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Source-map upload at build (EAS env; the token as a secret)                                                                                                                                                          |
| `EXPO_PUBLIC_PUSH_TEST_TOKEN`                       | Development builds only: a stand-in Expo push token for the test stack's push mock, before Firebase (README "Check M5")                                                                                              |
| `GOOGLE_SERVICES_JSON`                              | EAS file variable: Firebase's `google-services.json` for Android push (FCM); unset, the build gets no push token                                                                                                     |
| `APP_LINKS_HOST`                                    | Production EAS environment, once the domain is decided: the site's host (`www.example.com`). Set, the website's links open the app (App Links, universal links); unset, nothing changes                              |

Build profiles (`eas.json`):

- `development`: the dev client, as an APK.
- `preview` and `production`: store builds, numbered by EAS. They refuse to build until
  `EXPO_PUBLIC_API_BASE_URL` is an https address. Their update channels are `preview` and
  `production`.
- `e2e`: test only, an APK and an iOS simulator build for Maestro on EAS; never distributed.

Submit profiles: `internal` (Play internal testing, TestFlight), `closed` (Play closed testing) and
`production` (Play production at 10%, then raised by hand).

JavaScript-only fixes can ship as an EAS Update to builds with the same fingerprint:

```bash
npx eas-cli@latest update --channel production --environment production --message "Fix: …"
npx sentry-expo-upload-sourcemaps dist
```

Anything native needs a new store build ([RELEASE_PLAN.md](docs/release/RELEASE_PLAN.md#4-staged-rollout)).

## Scripts

| Script                         | What                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `npm start`                    | Metro for the development build (Wi-Fi, prints the QR code)                                                   |
| `npm run start:tunnel`         | Metro through a tunnel (when the router isolates devices; Metro only)                                         |
| `npm run phone`                | Everything for a phone over Wi-Fi, in one command ([Test on my phone](#test-on-my-phone))                     |
| `npm run phone:cities`         | Load the real Leopards cities into the running test stack again (`npm run phone` does it at each start)       |
| `npm run lan`                  | Print this computer's LAN IP and the phone's addresses; check the ports                                       |
| `npm run lan:env`              | Also write `EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3100` into `.env.local`                                  |
| `npm run api:lan`              | Forward `http://<LAN IP>:3100` to the test stack on `127.0.0.1:3100`, and its PayFast mock on 4014            |
| `npm run lint`                 | ESLint                                                                                                        |
| `npm run format:check`         | Prettier (the website's settings)                                                                             |
| `npm run typecheck`            | TypeScript                                                                                                    |
| `npm test`                     | Jest + React Native Testing Library                                                                           |
| `npm run api:sync -- <commit>` | Pin `openapi/openapi.yaml` from the website repo (`../bdh`) at a commit, regenerate the types                 |
| `npm run api:types`            | Generate `src/api/schema.d.ts` from the pinned contract                                                       |
| `npm run api:check`            | Fail when the generated types are out of date (CI)                                                            |
| `npm run shared:check`         | Compare `src/shared/` with the website repo at the recorded commit                                            |
| `npm run assets:icons`         | Redraw the icon, splash and notification icon from the logo mark                                              |
| `npm run push:check`           | Live check of order updates against the test stack's push mock (M5); resets the stack to its seed at the end  |
| `npm run e2e:api`              | Live end-to-end runs of the app's API layer against the test stack, every answer checked against the contract |
| `npm run e2e:smoke`            | Maestro smoke flow on a release-like (`e2e`) build                                                            |
| `npm run e2e:smoke:dev`        | Maestro smoke flow on the development build over Wi-Fi (Metro running)                                        |
| `npm run e2e:flows`            | The Maestro flows on the website's test stack, each after a reset ([Maestro flows](#maestro-flows))           |

CI: `.github/workflows/ci.yml` (lint, format, types, tests, API types) and
`.eas/workflows/e2e-smoke.yml` (Maestro on an Android emulator and an iOS simulator:
`eas workflow:run .eas/workflows/e2e-smoke.yml`; Maestro jobs need a paid Expo plan).

### Live end-to-end runs of the API layer

`npm run e2e:api` runs the app's own API code against the website's test stack, in Node: no phone and no
simulator. It covers:

- config and the update prompts;
- the catalog and the contact form;
- register, the session and its refresh, log out and in, forgotten and changed passwords, saved addresses;
- the cart, quotes, a customer's order sent twice with one key (one order), a guest's order and its link, refusals;
- My orders and tracking;
- push registration (a guest's orders, then the customer's, unsubscribed at logout);
- account deletion.

After each file, every answer the stack gave is checked against the pinned contract (`openapi/openapi.yaml`) with Ajv. An answer whose status, path or body isn't in the contract fails the run. Such a mismatch is fixed in the website's `docs/APP/openapi.yaml`, then pinned here, never silenced.

1. Start the stack in the website repository: `supabase start`, then `PARITY_NEXT_PORT=3100 npm run parity:serve` (it builds first).
2. Run `npm run e2e:api` here. On other ports, set `LIVE_API_BASE_URL` (the API) and `LIVE_CONTROL_URL` (the control server, default `http://127.0.0.1:4012`).

Every file starts from the seed (`POST /reset`), and the run ends with one more reset. The stack uses the website's local Supabase, so **a run empties any local data you made there**. The run refuses to start unless the API and the control server are on this computer.

Nothing reaches a real service: the stack's own mocks stand in for Resend, WhatsApp, Expo push and the courier. The run isn't in CI: it would need the website's repository and its test stack in this repo's workflow (see docs/YOU_MUST_DO.md).

## Project structure

```
app/                  Expo Router screens (paths as on the website)
  _layout.tsx         providers: Sentry, query cache, session, splash, bottom sheets, options sheet
  (tabs)/             Home (with brands and the brand's page), Categories, Search (with the
                      product list), Cart (with the order confirmation), Account (with the wishlist,
                      log in and password pages, My orders and order details, stores, contact, about)
  products/[slug].tsx the product screen, over the tabs
  checkout.tsx        the checkout, over the tabs
  +not-found.tsx      unknown paths open on the website in the in-app browser
src/
  a11y/               what VoiceOver and TalkBack are told as things change: one announcer (queued,
                      held under the splash), the screen's scope (in view, first render done), the
                      hooks for a message, a control's own press and a changing counter
                      (docs/plans/announcements.md)
  api/                schema.d.ts (generated), client.ts, errors.ts, catalog.ts, checkout.ts, orders.ts
                      and contact.ts (calls), queries.ts (hooks)
  auth/               secure-store session, single-flight refresh, guest tokens, the account calls,
                      the redirect after logging in, forgetting the customer's data on logout
  cart/, wishlist/    the website's cart and wishlist on the phone (MMKV)
  checkout/           the checkout's queries and Place order (one Idempotency-Key per tap, retries)
  components/         ui/ (the design kit), home/, catalog/ (lists, filters), product/ (cards,
                      gallery, picker, options sheet), search/, wishlist/, cart/ (cart, bill),
                      checkout/ (checkout, city picker, delivery or pickup, confirmation), account/ (Account
                      tab, log in and password pages, delete account, notifications), push/ (the
                      notification explainer), orders/ (My orders, order view),
                      shop/ (stores, contact, about), headers, tab bar
  config/             EXPO_PUBLIC_* settings
  navigation/         the website's pages and the phone's apps (calls, WhatsApp, maps)
  offline/            NetInfo state, query client, cache rules and picture cache
  orders/             how an order reads (statuses, pills, the shop's clock), its queries, app versions
  push/               order updates: permission and channel, registration and unsubscribe, the
                      switch and explainer state, tap routing and foreground pushes
  observability/      Sentry with scrubbing, development-menu tools
  shared/             byte-identical copies of the website's helpers (imported as @/lib/...)
  storage/            MMKV stores with the in-memory fallback, preferences
  update/             the update prompts (GET /api/app/config)
  test/               Jest fixtures and render helpers
  theme/              tokens, Nunito, type scale
assets/               icon, adaptive and monochrome icon, splash, notification icon (npm run assets:icons)
maestro/              Maestro flows (A9; checked by Jest, not run here)
openapi/              the pinned API contract and its commit
docs/spec/            the specification snapshot
```

## Maestro flows

The main journeys as Maestro flows, in `maestro/` (A9, `docs/plans/maestro-flows.md`). They run against
the website's local test stack (TEST_PLAN "Test stack and seed data"), whose data `npm run e2e:flows`
resets before each flow.

**Status: not run.** This machine has no phone, no emulator (no `/dev/kvm`), no `adb` and no Maestro,
and Maestro jobs on EAS need a paid plan. So the flows are only checked by Jest
(`src/test/__tests__/maestroFlows.test.ts`, with the checker in `src/test/maestro.ts`). The check
covers:

- every file parses, names `pk.bdh.app` and has known tags;
- every subflow and script exists;
- every `id` is a `testID` of the app, and every text is one the app, the API or the stack's data
  shows;
- every variable is passed by `npm run e2e:flows`;
- airplane mode is only turned on by an offline flow that turns it off when it ends.

The first run on a phone may still find timing or layout problems the check can't see.

| Flow                             | Tags                  | What it checks                                                                                                     |
| -------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `maestro/smoke.yaml`             | smoke                 | The app shell, without a server: Home and every tab (the EAS workflow runs it)                                     |
| `maestro/smoke-dev.yaml`         | smoke-dev             | The same on a development build (`npm run e2e:smoke:dev`)                                                          |
| `maestro/browse.yaml`            | stack                 | Categories, Stationery's list, Blue Ball Pen's screen, Search's suggestions and results                            |
| `maestro/guest-checkout.yaml`    | stack, writes         | A guest's pickup order: the website's messages for missing details, then the confirmation and Copy link            |
| `maestro/payfast.yaml`           | stack, writes         | Online payment on the PayFast mock: declined, paid at the second try; the app closed meanwhile, the order given up |
| `maestro/checkout-delivery.yaml` | stack, writes, cities | A guest's delivery: a city, the server's charge (₨250, set by the runner), the address, COD, the order             |
| `maestro/account.yaml`           | stack, writes         | Create account, Log out, a wrong password refused, Log in, an order, My orders, Log out                            |
| `maestro/cart-count.yaml`        | stack                 | Add to cart and + on a card: the Cart tab says 2 items, also after the app is stopped and opened again             |
| `maestro/wishlist.yaml`          | stack                 | A card's heart, the header's count, the wishlist, Remove                                                           |
| `maestro/deep-links.yaml`        | stack                 | `bdh://` links: a product, one that doesn't exist, a category, Reset password; a cold start (release build)        |
| `maestro/offline-browse.yaml`    | stack, offline        | Airplane mode: the banner, the saved list and product, a list not saved, Add to cart (Android)                     |
| `maestro/offline-checkout.yaml`  | stack, offline        | Airplane mode: Proceed to checkout and Place order off with the same words, back on when online (Android)          |

**Tags:**

- `stack`: needs the stack.
- `writes`: changes its data (orders, accounts), so it runs only after a reset that answered.
- `cities`: is given the courier's test cities (`maestro/stack.json`).
- `offline`: turns airplane mode on. Offline flows are left out unless `--offline` is given: airplane
  mode cuts Wireless debugging and Metro, so they need an Android emulator with the `e2e` build.

No flow holds a login or a password: `account.yaml` makes its own account, with a unique email and
phone number.

**Safety:** the runner runs only against a stack on this computer. It stops unless the control server
is on a loopback address and the app's API answers the stack's health check: on a development build
the address in `.env.local` (this computer's LAN address), on the `e2e` build `http://127.0.0.1:3100`. A
flow that changes data never reaches another server.

**Running them on an Android phone over Wi-Fi** (development build, Android 11+):

1. In the website repo, start the test stack: `PARITY_NEXT_PORT=3100 npm run parity:serve`. Its Next
   build takes a few minutes; it is ready when `http://localhost:3100/api/health` answers.
2. Here, in a second terminal: `npm run api:lan`. It forwards `http://<LAN IP>:3100` to the stack, which
   listens on 127.0.0.1 only.
3. `npm run lan:env`, which writes that address into `.env.local`, then `npm start` (Metro).
4. Pair the phone: [Maestro on the phone, without a cable](#maestro-on-the-phone-without-a-cable).
5. `npm run e2e:flows -- --dev`. One flow: `npm run e2e:flows -- --dev --flow browse`.

The runner prints `passed` or `FAILED` for each flow. Maestro keeps the screenshots and logs of a
failed one in `~/.maestro/tests/`.

**Other ways:**

- **An emulator:** install the `e2e` build profile's APK (API `http://10.0.2.2:3100`), then
  `npm run e2e:flows -- --offline`.
- **Without a reset:** `--no-reset` runs only the flows tagged neither `writes` nor `cities`.
- **Maestro itself:** `maestro test maestro/` runs the flows that change no data, keep the network on
  and need no Metro (`maestro/config.yaml`).

## End-to-end checks to add later

The main journeys have Maestro flows ([Maestro flows](#maestro-flows)). The checks below are covered by
Jest and React Native Testing Library for now, and are to be written as end-to-end checks later: browse (Home, category, product), search with filters and Clear
filters, the brand strip and Brands, cards and the list view, the options sheet and its stock messages,
the cart count, the product gallery (5, 1 and no pictures; the large view and zoom), the product
description, products that are gone, the wishlist with Undo, offline browsing, pictures loading lazily
at their sizes, and small and large phone layouts.

From M3:

- **Ordering:** a COD order from the Home screen to the confirmation (smoke); the cart count across
  screens and restarts; the bill (paisa, the rounding adjustment only when it isn't ₨0); the minimum
  order (hint, checkout held, the server's refusal).
- **Delivery and pickup:** no city means "Choose your city"; a city gives the server's charge; the free
  amount makes it Free; a city not on the list is refused; no cities means pickup only; pickup is free
  with the outlet; a changed charge is refused and re-quoted. Also the day-off notice and refusal.
- **Checkout details:** instructions (500 and the counter); the guest checkout (validation, the order,
  the confirmation through the guest token, Copy link opening the same order, no "View my orders");
  errors (a session that ended at Place order, Try again); the WhatsApp note; visibility (a deleted
  product refused in the cart); offline checkout.
- **Robustness:** the idempotent retry (a time-out after the server took the order: the same `orderId`,
  one order, stock taken once); a price change between the quote and the order; saved addresses (pick,
  Remove, a sixth refused, a missing city added after the order).
- **Display:** pictures in the cart, checkout and confirmation (the one saved with the line or order),
  and large text at 200%.

From M4:

- **Account:** register (and a duplicate email or phone), log in with the email and with the phone, a
  wrong password, 429 after too many tries, change password (wrong current one keeps the session), log
  out (the cart stays, My orders asks to log in), forgot and reset password by the email's link.
- **Session:** a refresh before the token expires; a session the server refused goes to Log in; a
  session ended at Place order, Log in, then back to checkout.
- **Deep links:** `reset-password` and `orders/<id>` from a cold start (the scheme now; app links once set
  up).
- **Account deletion:** the closed account can't log in, its email and phone register again.
- **Orders:** My orders lists no guest orders; paging; order details offline; the courier parcel and
  Track.
- **Shop:** stores and hours, the contact form's states (sent, 503, 429, offline), the version gate (soft
  prompt once per version, checkout blocked below the minimum).

From M5:

- **Notifications:** the explainer after the first order only (Turn on, Not now, never on first launch,
  not when the server sends no pushes); the switch off and on; blocked in the settings with Open
  settings; a login moving the phone; logout unsubscribing.
- **Taps:** each event's push opening Order details (customer) or the confirmation (guest), from a cold
  start, the background and the foreground; logged out, Log in first; an unknown link opening Home.

From M6 (the release gate, TEST_PLAN "Device matrix"):

- **F, the full suite,** runs on the emulators and simulators: every flow above. It also includes
  TEST_PLAN's accessibility assertions (labels, 44 pt and 48 dp targets) and large text at 200% (Home,
  product, cart, checkout).
- **S, the physical-device subset,** has three parts:
  - **smoke:** `maestro/smoke.yaml` grown to Home, a category, a brand, a product, Add to cart and a
    COD checkout;
  - **offline:** browsing and checkout;
  - **push:** permission, the events, taps from cold and warm starts, and unsubscribe, with real
    pushes once Firebase and APNs exist.
- **Also:** the picture cache cap (also with a test build capped at 5 MB), app links once
  `APP_LINKS_HOST` is set, and that a full run talks only to the site's API, Cloudinary, Expo push and
  Sentry.
- **Running them:**
  - an Android 11+ phone over Wireless debugging with Maestro on this computer
    ([Maestro on the phone, without a cable](#maestro-on-the-phone-without-a-cable));
  - or EAS Workflows (`.eas/workflows/e2e-smoke.yml` on the `e2e` build profile).

  This machine can't run emulators.
