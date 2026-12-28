# BDH customer app: non-functional requirements

> **As built (28 December 2026).** This specification was written before the app was built (November 2026). The app is now built and merged in `bdh-app` (M1 to M6, then the parity work A1 to A9b), and so are the server milestones in this repository (M0a to M0f, then W1 to W7). **"NEW"** marks what was new when the spec was written: every such server change is built, and some need the owner's settings before they work: push sends nothing until `EXPO_ACCESS_TOKEN` is set; the server ignores `Idempotency-Key` until `IDEMPOTENCY_SECRET` is set; the update prompts need the app-version variables (`APP_IOS_*` and `APP_ANDROID_*`: minimum, latest, store link); and app links open the app only once the domain, `APPLE_TEAM_ID` and the Play SHA-256 are set (`public/.well-known/assetlinks.json` is `[]`). `GET /api/app/config` also returns the shop's contact, which the app doesn't use: it shows the contact from its vendored `lib/store-contact.ts`. **Nothing has run on a phone yet:** the device matrix, the Maestro flows and the release gate ([TEST_PLAN.md](TEST_PLAN.md#release-gate)) are still to do. What was built and decided: `bdh-app`'s README and `docs/AUTOPILOT_STATE.md` (up to date since the app's A10); the owner's current steps, in order: `bdh-app/docs/YOU_MUST_DO.md`. Where a sentence below says "as built", it describes the app as it is.

## Offline and cache

**Goal:** browsing works offline from what the customer has already seen. Ordering never does.

### Network state

- `@react-native-community/netinfo` (`isConnected && isInternetReachable`) drives one app-wide state.
- **Offline:** a banner under the header on every screen reads **"You are offline, showing saved items"**. Its accessibility role is alert, and it is announced once.
- **Back online:** the banner leaves, stale queries refetch, and the cart is re-quoted.
- **Online, but the shop doesn't answer** (as built): a load that gets no answer, a time-out, or a 502, 503 or 504 from a proxy, while the phone is online, shows **"We can't reach the shop right now"** in the same place, with the saved data (`bdh-app/src/offline/reachability.ts`). Any answer from the shop clears it.

### What is cached, and for how long

The cache is TanStack Query, persisted to MMKV (`react-native-mmkv`) through a persister with an allow-list of query keys.

| Data                                                        | Cached when               | Fresh for (`staleTime`) | Kept for (`gcTime` / persisted)                                                                                                                                                                        | Cap                               |
| ----------------------------------------------------------- | ------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| Categories, brands                                          | App start                 | 1 h                     | 7 days                                                                                                                                                                                                 | whole list (small)                |
| Home: featured, newest page 1                               | Home shown                | 5 min                   | 3 days                                                                                                                                                                                                 | 1 page each                       |
| A list's **first page** (category, brand, search + filters) | The list is opened        | 5 min                   | 3 days                                                                                                                                                                                                 | 20 most recent lists (LRU)        |
| Product details                                             | The product is **viewed** | 10 min                  | 7 days                                                                                                                                                                                                 | 200 products (LRU)                |
| Related products                                            | Product viewed            | 10 min                  | 3 days                                                                                                                                                                                                 | with its product                  |
| Settings, store hours                                       | App start                 | 1 min                   | 3 days                                                                                                                                                                                                 | 1 (for display only)              |
| Ordering status, quotes, cities, payment status             | **never persisted**       | always fetched          | memory only                                                                                                                                                                                            | none                              |
| My orders (list and details)                                | Shown, while logged in    | 1 min                   | 3 days                                                                                                                                                                                                 | last 20 orders; cleared on logout |
| A guest's order confirmation (as built)                     | **never persisted**       | 1 min                   | memory only, about 5 min after the screen closes (it holds the guest's name, phone and address, so after a restart it needs a connection); a customer's confirmation reads the saved My orders details | none                              |

- **Stale-while-revalidate:** cached data shows at once and refetches in the background when stale and online. Pull to refresh forces a refetch.
- **Size limit:** the persisted cache is capped at **5 MB**. Above that, the oldest lists and then the oldest products are evicted first. Everything persisted is wiped after 30 days unused, and on an app version change that changes the cache schema (persister `buster`).
- **Pages 2+** of lists are memory only. Offline they show "More products need a connection".
- **Images** (product pictures and brand logos):
  - `expo-image` with `cachePolicy: "memory-disk"` (Glide on Android, SDWebImage on iOS).
  - **Disk cap: 150 MB** (decided 20 Nov 2026) for all pictures together, least recently used evicted first. This sits apart from the 5 MB data cache above.
    - expo-image's native caches are not sized from JavaScript, so the cap **must be set in native code**: SDWebImage's `maxDiskSize` on iOS and Glide's disk cache size on Android. As built: `Image.configureCache` on iOS, and a `patch-package` patch of expo-image on Android (`bdh-app/patches/expo-image+58.0.18.patch`; a config plugin can't override the library's Glide module).
    - **Confirm it in the first build** on both platforms (fill the cache past the cap and check its size on disk). Until then, the 30-day and eviction rule below still bounds the cache.
  - **What gets saved:** only pictures the customer has actually seen, plus the one prefetched gallery picture. Nothing is downloaded in the background for offline use.
    - **Covers of viewed lists:** each card or row rendered on screen (Home, Category, Brand, Search results, related products, suggestions, wishlist, cart and order lines) saves its cover at its list size.
    - **Gallery pictures of viewed products:** each picture shown in a product's gallery, plus the next one prefetched, saved at the gallery size. Large-view copies are saved too, within the same cap.
  - The app keeps the footprint small by asking Cloudinary for sized copies only ([below](#images)).
  - When the persisted catalog is evicted or reaches 30 days, the app clears the image disk cache.
  - There is no "Clear saved data" control (the website has none): the caps and the 30-day rule keep both caches bounded, and the phone's own "Clear storage" / "Offload app" empties them.
- **Cart** (MMKV key `cart`) and **wishlist** (`wishlist`): the same shapes as the website (`lib/client/cart.ts` `CartItem`, `lib/client/wishlist.ts` `WishlistEntry`). They are saved on the device, have no TTL, and survive offline use and app updates.
- **Secrets** (tokens, guest order tokens) and a guest's remembered checkout details live only in `expo-secure-store`, never in the cache.

### Ordering needs the internet

- **Offline cart:** lines show their last known price, marked "Prices will be checked when you're online". **Checkout** is disabled: "You're offline. Connect to the internet to check prices and place your order."
- **Checkout:** going offline disables **Place order** with the same message. Nothing is queued to send later.
- **Online:** every checkout step asks the server. The quote prices lines, delivery, the rounding adjustment and the total, and the order is priced again on create. The app never sends a total it calculated itself as the truth.
- **Retry without duplicates:**
  - "Place order" makes one `Idempotency-Key` (UUID v4), stored with the attempt. As built, the attempt lives in memory only (it holds the address), never on the phone's storage: killing the app loses it, and My orders then shows whether the order was placed.
  - A timeout or network error retries up to 3 times (1 s, 3 s, 9 s) with the same key.
  - If the result is still unknown, the app shows "We couldn't confirm your order. Check My orders before trying again." and keeps the key for a manual retry.
  - The key is dropped once a 201 or a final 4xx arrives.
- **Other calls:** a GET retries twice with backoff. No other POST retries automatically. Every request times out after 15 s.

## Performance targets

Reference devices:

- **Low-end Android:** Android 7 to 10, 2 GB RAM.
- **Mid-range Android:** Android 13, 4 GB RAM.
- **Older iPhone:** iPhone 8 on iOS 16.4.
- **Recent iPhone:** iOS 26 or 27.

| Measure                                       | Target                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Cold start to Home showing cached content     | ≤ 2 s mid-range Android and iPhone 8; ≤ 4 s low-end Android                                             |
| First launch to Home with network data (4G)   | ≤ 4 s mid-range                                                                                         |
| Product list scrolling                        | 60 fps target; < 1% janky frames on mid-range (FlashList, fixed item heights, no layout work in render) |
| Next page                                     | Requested when 50% from the end; spinner only if it takes > 300 ms                                      |
| Search suggestions                            | Request 300 ms after typing rests; stale requests aborted                                               |
| Tap to response (buttons, chips, add to cart) | < 100 ms visual feedback                                                                                |
| App download size                             | ≤ 30 MB (Android App Bundle per device; iOS app thinning)                                               |
| Memory                                        | < 250 MB on low-end devices while browsing                                                              |
| Battery and data                              | No background polling; data refreshes on foreground and pull to refresh only                            |
| Crash-free sessions                           | ≥ 99.5% per release                                                                                     |

### Images

- Always the website's `cloudinaryUrl(url, width)` rule (`lib/images.ts`: `f_auto,q_auto,c_limit,w_<n>`), with the widths below. The server sends one URL per picture and no size variants ([API_CONTRACT.md](API_CONTRACT.md#product-pictures)). A URL not on `res.cloudinary.com` (an old-site picture) is loaded as it is.
- **Sizes: only the website's own** (decided 20 Nov 2026), so the app never depends on Cloudinary's strict-transformations setting ([API_CONTRACT.md](API_CONTRACT.md#product-pictures)):
  - the transformation is exactly `f_auto,q_auto,c_limit,w_<width>`, nothing else;
  - `<width>` is one of **56, 112, 160, 320, 480, 640, 960, 1280** (the website's storefront: brand strip 56, brand tiles 112, desktop gallery thumbnails 160, product photo `srcset` and zoom 320 to 1280);
  - each picture takes the smallest of those widths that is at least its displayed size in pixels (points × the screen's scale), 1280 at most;
  - never the original upload, and never the website's admin-only sizes (96, the workbook's `c_pad…w_240,h_240`).

  | Where                                                        | Displayed (pt) | 2x screen | 3x screen |
  | ------------------------------------------------------------ | -------------- | --------- | --------- |
  | Checkout summary, order confirmation and order details lines | 44             | 160       | 160       |
  | Search suggestion rows                                       | 48             | 160       | 160       |
  | Options sheet                                                | 64             | 160       | 320       |
  | Cart and wishlist lines                                      | 72             | 160       | 320       |
  | List-view rows                                               | 96             | 320       | 320       |
  | Cards (two across, about 158 pt) and the related row         | 158            | 320       | 480       |
  | Product gallery (full width, about 358 pt)                   | 358            | 960       | 1280      |
  | Large (zoom) view, requested only when it opens              | full screen    | 1280      | 1280      |
  | Brand strip chip logo                                        | 28             | 56        | 112       |
  | Brand tile logo                                              | 52             | 112       | 160       |

  On a wider phone the same rule picks the next width up, never past 1280.

- **Lazy loading:**
  - Lists (FlashList) mount only the cells near the screen, and a cell asks for its cover when it mounts. A scrolled-past cell's request is cancelled, and `recyclingKey` keeps a recycled cell from flashing the previous product's picture.
  - Each well shows the placeholder until its photo has decoded; there is no spinner. Pictures decode at their rendered size, never at the full 1280.
  - **Gallery:**
    - The cover is requested first, at high priority, with the product screen.
    - The next picture is prefetched once the cover has loaded.
    - The others load as they are swiped near; the website loads them lazily too.
    - With the system's data saver on (Android Data Saver, iOS Low Data Mode), nothing is prefetched: each picture loads when it is swiped to. As built: neither setting is readable from JavaScript, so the app uses NetInfo's "expensive connection" instead (metered or mobile data). It is stricter on iOS: no prefetch on mobile data at all.
- **Budgets** (f_auto, q_auto; mobile data):
  - a card or line picture ≤ 40 KB; a list page of 20 cards ≤ 800 KB of pictures
  - a gallery picture ≤ 150 KB; the product screen's first view (the cover and the prefetched next one) ≤ 300 KB; all 5 pictures of a product ≤ 750 KB
  - a large-view picture ≤ 350 KB
  - Measured on the seed's pictures in the release gate; a picture over budget is reported, not blocked.
- **Offline:**
  - Pictures follow the image cache above: covers saved with every list viewed, gallery pictures only once the customer has seen them in a gallery.
  - A picture not on the device shows the placeholder in its place, without the zoom hint, and the gallery counter still counts it.
  - **A missing file** (a Cloudinary 404 after staff deleted it, an old-site host that is gone) is handled like an offline picture: the placeholder, no broken-image icon, no error text, no retry loop, and no Sentry report (it is expected, see [API_CONTRACT.md S1](API_CONTRACT.md#server-follow-ups-recommended-website-fixes)). The next time the screen opens it is tried once more.
- **Placeholder:** the website's rule (`isPlaceholderImage`: the made-up `/products/` or `/categories/` path, or null on cart and order lines) draws the kind's tint and drawing. It has a fixed aspect ratio, so nothing jumps when a photo arrives.

## Notifications

This is NEW server work ([API_CONTRACT.md](API_CONTRACT.md#2-push-notifications)).

- **Service:** Expo Push Service (`expo-notifications` in the app, `expo-server-sdk` on the server). It wraps FCM v1 (Android) and APNs (iOS). Credentials are uploaded to EAS.
- **Events** (decided; order updates only):
  - order placed
  - order confirmed
  - on the way: staff set On the way, or the courier reports pickup (with the tracking number once booked; a booking alone sends nothing)
  - delivered
  - delivery charge set (when staff set or correct an order's charge; once per order)
  - texts, `data` and where each fires: [API_CONTRACT.md § 2](API_CONTRACT.md#2-push-notifications) (M0d, live)
- **No marketing pushes**, and **no quiet hours**: the customer is waiting for these.
- **Message content:** English, short, the order number and amounts only. No name, phone or address. Each carries `data.url`, so a tap opens the order.
- **Android:**
  - channel id `order-updates` (the server names it in every push), shown as "Order updates", importance high
  - grouping by order (`tag`)
- **iOS:**
  - `threadIdentifier` per order (supported from Expo SDK 58)
  - no badge
- **Foreground:** the notification is shown as a banner, and the open order screen refreshes.
- **Permission timing:**
  - never on first launch
  - after the first order is placed, a one-screen explainer appears; the system prompt only follows **Turn on**
  - also from Account → Notifications
  - if the customer says no, the app never asks again automatically; it shows **Open settings** in Account
- **Token lifecycle:**
  - `POST /api/push/devices` on every launch while permission is granted (the token can change), on login (links the customer), and after a guest order (links the order with its token)
  - unsubscribe: `DELETE /api/push/devices/{token}` on logout and on the app's switch off. When the account is deleted (disabled), the server removes every one of the customer's push tokens.
  - the server deletes tokens Expo reports as `DeviceNotRegistered`
- **No Google Play services** (for example Huawei phones): FCM can't deliver. The app still shows status on open, and WhatsApp confirmation still works.
- **Firebase** is used **only** to deliver Android pushes (FCM) and holds no business data.
  - The app includes only what FCM needs (`google-services.json` through `expo-notifications`).
  - No Firebase Analytics, Crashlytics, Firestore or Auth.
  - Supabase stays the only database, shared with the website, so stock and orders live in one place.

## Supported OS versions

Source: Expo SDK 58 (React Native 0.88, released 15 October 2026). It supports **iOS 16.4+** and **Android 7.0+ (API 24)**, built with Xcode 26.4+, compileSdk 37 and targetSdk 36 ([docs.expo.dev/versions/latest](https://docs.expo.dev/versions/latest/), checked 19 November 2026).

- **Minimum iOS: 16.4.** This covers iPhone 8 / X and newer.
- **Minimum Android: 7.0 (API 24).** This is the same floor as the planned TWA (`docs/ANDROID_APP.md`, `minSdkVersion` 24).
- **Phones only** (decided). Tablets open the app in the phone layout:
  - **iOS:** `supportsTablet: false`, so iPadOS shows the iPhone app in its compatibility window.
  - **Android:** content at most 600 dp wide, centred.

### App updates (decided)

- Every app version keeps working for **at least 90 days** after a newer version is released.
- **Soft "Update available" prompt:** dismissible, once per version.
- **Forced update:** only for a critical security fix or a breaking API change. Browsing still works; checkout is blocked.
- The API versioning rules are in [API_CONTRACT.md](API_CONTRACT.md#api-versioning-and-the-90-day-support-window).
- JavaScript-only fixes may ship by EAS Update to the same store version.

### Features that need newer versions, with fallbacks

| Feature                                  | Needs                                            | Fallback on older versions                                                                                 |
| ---------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Notification permission prompt           | Android 13 (API 33)                              | Android 7–12 allow notifications at install. The app still shows its explainer and honours its own switch. |
| Notification channels                    | Android 8 (API 26)                               | Android 7: one default importance; no per-channel settings.                                                |
| System splash screen API                 | Android 12 (API 31)                              | `expo-splash-screen` theme splash (same colours and logo).                                                 |
| Adaptive icon / themed (monochrome) icon | Android 8 / Android 13                           | Legacy square icon on Android 7; normal adaptive icon on 8–12.                                             |
| Verified App Links open the app directly | Android 12 (API 31) strict verification          | Android 7–11 may show a chooser; the website works as a fallback.                                          |
| Predictive back animation                | Android 14+ (opt-in)                             | Normal back.                                                                                               |
| Edge-to-edge enforced                    | Android 15+ (target 35+)                         | Insets handled by `react-native-safe-area-context` on every version.                                       |
| Biometric unlock (optional, later)       | Android 9 (BiometricPrompt), iOS all             | Device passcode, or password login.                                                                        |
| FCM push                                 | Google Play services                             | Phones without them: no push; everything else works (there is no map)                                      |
| Dark mode                                | not used                                         | `userInterfaceStyle: "light"` everywhere. The website is light only.                                       |
| Large screens ignore a portrait lock     | Android 16+ (target 36) on tablets and foldables | The phone layout must work in landscape and in resizable windows (centred, ≤ 600 dp).                      |

## Accessibility

The target is WCAG 2.2 AA, with platform conventions.

- **Touch targets:** at least 44×44 pt on iOS and 48×48 dp on Android, like the website's 44 px chips. This includes the "+N more" chip, the filter chips' ✕, quantity steppers and the wishlist heart.
- **Labels:**
  - every icon button has an accessible label (Cart, "Save to wishlist" / "Remove from wishlist", "Remove filter Category: Pens")
  - "+N more" reads "View all N more brands"
  - the Filters button exposes `expanded` and announces its count ("Filters, 2 chosen")
  - selected chips expose `selected`
- **Text size:** Dynamic Type (iOS) and font scale (Android) up to 200% with no clipped prices or buttons. Chips wrap instead of truncating where possible.
- **Contrast:**
  - colours come from the website's tokens (`app/theme-pastel.css`), already checked for contrast on the web (`e2e/light-only.spec.ts`)
  - navy `#1E2A78` on white, white on navy, navy on butter `#FFE9A8`
  - stock, discount and status are never shown by colour alone
- **Screen readers:**
  - VoiceOver and TalkBack are tested every release
  - logical focus order
  - cart changes and form errors are announced
  - the offline banner is announced once
- **Motion:** "Reduce motion" is respected (no parallax or auto-scrolling banners).

## Crash and error reporting

- **Tool (decided):** Sentry, **free plan**, for the app (`@sentry/react-native` with its Expo config plugin) and for the website's server errors (`@sentry/nextjs`, server only; [API_CONTRACT.md](API_CONTRACT.md#10-error-emails-for-the-websites-server)). The owner creates the account; the developer asks before creating anything ([YOU_MUST_DO.md](YOU_MUST_DO.md#6-sentry-and-error-emails)).
- **Captured:**
  - JavaScript errors, native crashes and ANRs (Android)
  - release health (a session note per use: whether it crashed)
  - performance traces for about 1 use in 10. As built, the decision is made once per launch (`tracesSampler`), so a traced use sends all of its screens; `tracesSampleRate` would draw again for every screen. No trace headers are sent to the API (`tracePropagationTargets: []`).
- **Source maps** and debug symbols are uploaded by the EAS build, per release and channel. For an EAS Update they are uploaded by hand (`npx sentry-expo-upload-sourcemaps dist`, `bdh-app/docs/release/RELEASE_PLAN.md`).
- **No personal data:** `beforeSend`, `beforeSendTransaction` (timing data) and `beforeBreadcrumb` remove (as built, `bdh-app/src/observability/sentry.ts`):
  - `Authorization` headers, cookies and set-cookie
  - tokens, guest tokens and push tokens (also in a URL's path)
  - email addresses and phone numbers wherever they are written; the values under name, address, token and password keys. Names and addresses written into free text are not detected.
  - every request and response body, and every query string and fragment (also a span's `http.query` and `http.fragment`)
  - taps: Sentry's tap and rage-tap breadcrumbs are never sent (they carry what was on the screen)

  No user is set: a report carries at most Sentry's own random installation id, never the customer's id (the website's privacy policy says so, "Crash reports"). Native crashes skip these hooks; the Sentry project's settings below cover them, so they are on before the app's DSN is set.

- **API errors:**
  - the app logs status, path (without query values) and the server's `code`, never the body
  - 5xx and network failures are breadcrumbs; a screen that can't load because of the server (no answer while online, a time-out, a 5xx, an answer the app can't read) is also sent as a warning, tagged with its kind, its screen family and the status or network failure, never a body (`reportLoadFailure`)
  - unexpected shapes, like a missing required field, are reported as errors
- **Alerts (decided):** every **new** issue and every issue that comes back (regression), in the app or on the website's server, is **emailed to ahtasham067@gmail.com**. The crash-free rate is watched in Sentry's release health. Vercel's logs stay as today.
- **Sentry settings:**
  - Data Scrubber on, with the default scrubbers
  - IP addresses not stored
  - extra scrubbed fields: `token`, `refreshToken`, `guestToken`, `password`, `phone`, `phone_number`, `email`, `name`, `address`, `authorization`
- **User-facing:** errors show the server's message when it has one, as `lib/client/errors.ts` does, never a raw body. Otherwise: "Something went wrong. Please try again."
