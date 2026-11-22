# BDH customer app

The customer app of Bharawan Di Hatti for iOS and Android: Expo SDK 58 (React Native 0.88), TypeScript,
Expo Router. It talks only to the website's `/api/*` route handlers. Development builds only, never Expo Go.

The specification is in [docs/spec](docs/spec) (snapshot of `bdh-app-design` `docs/APP`, see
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
catalog is kept by the offline cache rules (NON_FUNCTIONAL "What is cached"). The Cart screen is M3;
the Account screens are M4.

Known gaps:

- Android's 150 MB picture-cache cap needs a native setting: it comes with M6 (iOS is capped from
  JavaScript now). Pictures are already cleared with the saved catalog (30 days, or a new cache version).
- Right after Metro restarts, the development build can start before MMKV is ready. The app then keeps
  the cart and wishlist in memory, opens MMKV as soon as it can and merges them in (development menu,
  **Check saved data**). A reload fixes it at once.
- Maestro is not used for now: the end-to-end checks below are to be written later.

## Requirements

- Node 22.13 or newer (22.18+ for `npm run assets:icons`), npm
- An Expo account with access to the project, and `eas-cli` (`npm i -g eas-cli`)
- The phone and this computer on the **same Wi-Fi network**. No USB cable is used anywhere.
- For the local API: the website repo's test stack (`supabase start`, then `PARITY_NEXT_PORT=3100 npm run parity:serve`)
- Optional: [Maestro](https://maestro.mobile.dev) for the flows in `maestro/`

## Run on an Android phone over Wi-Fi

1. Build and install the development app (once per native change). The APK installs from the build
   page's link or QR code on the phone; no cable.
   ```bash
   eas build --profile development --platform android
   ```
2. Start the test stack in the website repo (`supabase start`, then `PARITY_NEXT_PORT=3100 npm run parity:serve`).
3. In this repo, write the API address with this computer's Wi-Fi address, and make the test stack
   answer on it. The stack listens on `127.0.0.1` only (until the website's M0a adds `PARITY_NEXT_HOST`),
   so `api:lan` forwards `http://<LAN IP>:3100` to it; leave it running.
   ```bash
   npm ci
   npm run lan:env      # prints the LAN IP and writes EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3100 to .env.local
   npm run api:lan      # keep running (its own terminal)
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
JavaScript). `npm run lan` prints the addresses and checks the ports at any time.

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

### Firewall

The phone must reach two TCP ports on this computer: **8081** (Metro) and **3100** (the test stack). With
`ufw` (Ubuntu), allow them from the home network only (adjust `192.168.1.0/24` to yours; `npm run lan`
shows the address):

```bash
sudo ufw allow from 192.168.1.0/24 to any port 8081 proto tcp
sudo ufw allow from 192.168.1.0/24 to any port 3100 proto tcp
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

## Environment

Names only in git. Development values go in `.env.local`; build values in `eas.json` (per profile) or
EAS environment variables (`eas env:create`, visibility "secret" for keys).

| Name                                                | What                                                                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_APP_ENV`                               | `development`, `preview` or `production` (cleartext HTTP only in development)                                                          |
| `EXPO_PUBLIC_API_BASE_URL`                          | The site; development: `http://<LAN IP>:3100` (`npm run lan:env`); https outside development (preview and production: not decided yet) |
| `EXPO_PUBLIC_SENTRY_DSN`                            | The `bdh-app` Sentry project's DSN; empty turns reporting off                                                                          |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Source-map upload at build (EAS env; the token as a secret)                                                                            |

Build profiles (`eas.json`): `development` (dev client, APK), `preview` and `production` (store builds;
they refuse to build until `EXPO_PUBLIC_API_BASE_URL` is an https address), and `e2e` (test only:
APK and iOS simulator for Maestro on EAS, never distributed).

## Scripts

| Script                         | What                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `npm start`                    | Metro for the development build (Wi-Fi, prints the QR code)                        |
| `npm run start:tunnel`         | Metro through a tunnel (when the router isolates devices; Metro only)              |
| `npm run lan`                  | Print this computer's LAN IP and the phone's addresses; check the ports            |
| `npm run lan:env`              | Also write `EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3100` into `.env.local`       |
| `npm run api:lan`              | Forward `http://<LAN IP>:3100` to the test stack on `127.0.0.1:3100`               |
| `npm run lint`                 | ESLint                                                                             |
| `npm run format:check`         | Prettier (the website's settings)                                                  |
| `npm run typecheck`            | TypeScript                                                                         |
| `npm test`                     | Jest + React Native Testing Library                                                |
| `npm run api:sync -- <commit>` | Pin `openapi/openapi.yaml` from `bdh-app-design` at a commit, regenerate the types |
| `npm run api:types`            | Generate `src/api/schema.d.ts` from the pinned contract                            |
| `npm run api:check`            | Fail when the generated types are out of date (CI)                                 |
| `npm run shared:check`         | Compare `src/shared/` with the website repo at the recorded commit                 |
| `npm run assets:icons`         | Redraw the icon and splash from the logo mark                                      |
| `npm run e2e:smoke`            | Maestro smoke flow on a release-like (`e2e`) build                                 |
| `npm run e2e:smoke:dev`        | Maestro smoke flow on the development build over Wi-Fi (Metro running)             |

CI: `.github/workflows/ci.yml` (lint, format, types, tests, API types) and
`.eas/workflows/e2e-smoke.yml` (Maestro on an Android emulator and an iOS simulator:
`eas workflow:run .eas/workflows/e2e-smoke.yml`; Maestro jobs need a paid Expo plan).

## Project structure

```
app/                  Expo Router screens (paths as on the website)
  _layout.tsx         providers: Sentry, query cache, session, splash, bottom sheets, options sheet
  (tabs)/             Home (with brands and the brand's page), Categories, Search (with the
                      product list), Cart, Account (with the wishlist)
  products/[slug].tsx the product screen, over the tabs
  +not-found.tsx      unknown paths open on the website in the in-app browser
src/
  api/                schema.d.ts (generated), client.ts, errors.ts, catalog.ts (calls), queries.ts (hooks)
  auth/               secure-store session, single-flight refresh, guest tokens
  cart/, wishlist/    the website's cart and wishlist on the phone (MMKV)
  components/         ui/ (the design kit), home/, catalog/ (lists, filters), product/ (cards,
                      gallery, picker, options sheet), search/, wishlist/, headers, tab bar
  config/             EXPO_PUBLIC_* settings
  navigation/         the website's pages and the phone's apps (calls, WhatsApp, maps)
  offline/            NetInfo state, query client, cache rules and picture cache
  observability/      Sentry with scrubbing, development-menu tools
  shared/             byte-identical copies of the website's helpers (imported as @/lib/...)
  storage/            MMKV stores with the in-memory fallback, preferences
  test/               Jest fixtures and render helpers
  theme/              tokens, Nunito, type scale
assets/               icon, adaptive and monochrome icon, splash (npm run assets:icons)
maestro/              Maestro flows (M1; paused)
openapi/              the pinned API contract and its commit
docs/spec/            the specification snapshot
```

## End-to-end checks to add later

Maestro is paused; these flows are covered by Jest and React Native Testing Library for now, and are to
be written as end-to-end checks later: browse (Home, category, product), search with filters and Clear
filters, the brand strip and Brands, cards and the list view, the options sheet and its stock messages,
the cart count, the product gallery (5, 1 and no pictures; the large view and zoom), the product
description, products that are gone, the wishlist with Undo, offline browsing, pictures loading lazily
at their sizes, and small and large phone layouts.
