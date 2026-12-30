# Release plan: from the first build to 100%

Every step below is yours to run: builds, submissions, updates and store consoles are never run by the developer for you. The commands assume `npx eas-cli@latest` (shown as `eas`), logged in with `eas login`, in this repo on `main`.

## Before the first build

1. **Accounts and verifications** ([YOU_MUST_DO.md §1–2](../spec/YOU_MUST_DO.md#1-accounts-to-create-or-confirm)):
   - Apple Developer Program, with the Team ID noted;
   - the Play account's identity, Android device and contact phone verifications finished;
   - the Expo organisation, with the developer invited;
   - Firebase (Android push only);
   - Sentry.
2. **The production site address** (`NEXT_PUBLIC_SITE_URL`). Everything below that says `<site>` needs it.
3. **The test backend for preview builds** (below).
4. **The Meta decision:** done. The website sends Meta nothing for the app's orders since 28 December 2026 ([PRIVACY_ANSWERS.md](PRIVACY_ANSWERS.md#meta-and-app-orders-decided-and-done)). Still yours: whether website pages the app opens keep the website's Meta Pixel ([YOU_MUST_DO.md](../YOU_MUST_DO.md) §3).
5. **EAS environment variables** (expo.dev → the project → Environment variables, or the commands below). Names only here; you type the values. Never paste a key into a chat.

   ```bash
   # eas update reads only these, not eas.json's build env: the app's environment must be here too
   eas env:create --name EXPO_PUBLIC_APP_ENV --value production --environment production --visibility plaintext
   eas env:create --name EXPO_PUBLIC_APP_ENV --value preview --environment preview --visibility plaintext
   eas env:create --name EXPO_PUBLIC_API_BASE_URL --value https://<site> --environment production --visibility plaintext
   eas env:create --name EXPO_PUBLIC_API_BASE_URL --value https://<test backend> --environment preview --visibility plaintext
   # Only if the API has its own host (https://api.<domain>, docs/YOU_MUST_DO.md "Addresses"): the website's address
   eas env:create --name EXPO_PUBLIC_SITE_URL --value https://<site> --environment production --visibility plaintext
   eas env:create --name EXPO_PUBLIC_SENTRY_DSN --value <the app DSN> --environment preview --environment production --visibility plaintext
   eas env:create --name SENTRY_ORG --value <org> --environment preview --environment production --visibility plaintext
   eas env:create --name SENTRY_PROJECT --value bdh-app --environment preview --environment production --visibility plaintext
   eas env:create --name SENTRY_AUTH_TOKEN --value <token> --environment preview --environment production --visibility secret
   eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview --environment production --visibility secret
   ```

   - **Command names:** `eas env:create` and `--type file` are what [YOU_MUST_DO.md](../spec/YOU_MUST_DO.md) and the CLI's help name. The Expo docs page shows `eas env:set` for the same thing. Run `eas env:create --help` once to see the exact flags of your CLI version.
   - **Later, once `<site>` is decided and the website serves its app-link files:** add `APP_LINKS_HOST` (the host only, for example `www.example.com`) to production. It makes the website's links open the app. On the website, it needs:
     - `APPLE_TEAM_ID` (Vercel);
     - the Play app-signing SHA-256 in `public/.well-known/assetlinks.json`.

     It changes native config, so it needs a new store build.

6. **Store listings and forms**:
   - [PLAY_CONSOLE.md](PLAY_CONSOLE.md): every Play Console question with its answer;
   - [STORE_LISTING.md](STORE_LISTING.md) and [SCREENSHOTS.md](SCREENSHOTS.md);
   - [PRIVACY_ANSWERS.md](PRIVACY_ANSWERS.md);
   - the demo account and notes in [APP_REVIEW.md](APP_REVIEW.md).

## The test backend (your choice before the first closed-test build)

This is still open ([YOU_MUST_DO.md](../spec/YOU_MUST_DO.md#remaining-open-questions), "decide later"). There is no staging project today: Vercel previews have no database keys.

| Option              | What it means                                                                                                                                                                                                                       | Good for                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **The live site**   | Preview builds talk to production. Testers browse and add to cart; only you place real cash-on-delivery test orders, and staff take each one through to Delivered (orders can't be cancelled). Push and WhatsApp messages are real. | No setup; testers see real stock   |
| **A staging stack** | A second Supabase project and a Vercel deployment with its own keys, seeded with products. Testers can order freely. More setup on your accounts, asked before anything is created.                                                 | Free ordering, no risk to the shop |

Either way, set `EXPO_PUBLIC_API_BASE_URL` for the **preview** environment to that https address. A preview build refuses to build without it.

## 1. Internal testing (TestFlight and Play internal testing)

```bash
# A store-signed build that reads the "preview" EAS environment, on the "preview" update channel.
eas build --profile preview --platform all

# Upload it: TestFlight (internal testers) and Play's internal testing track.
eas submit --profile internal --platform ios --latest
eas submit --profile internal --platform android --latest
```

- **First Android upload:** Play needs the app created in Play Console with its package `pk.bdh.app`. Later uploads can go through `eas submit`. Once Play signs it, copy the **app signing key SHA-256** (Test and release → App integrity → App signing) to the website's `public/.well-known/assetlinks.json`.
- **Google service account for `eas submit` on Android:** create it in Google Cloud and give it release access in Play Console. Upload its JSON key with `eas credentials` (never into the repo).
- **iOS:** `eas submit` asks for your Apple login the first time, and stores an App Store Connect API key in EAS.
- **Phones:** install on the physical devices of the device matrix, and run [the release checklist](../../README.md#release-checklist-m6).
- **Exit:** crash-free sessions **≥ 99.5% for 3 days** (Sentry → Releases), and the checklist done.

## 2. Google Play closed test (first release only)

New personal accounts must run it before production ([YOU_MUST_DO.md §2](../spec/YOU_MUST_DO.md#2-google-play-what-was-checked)).

```bash
eas build --profile production --platform android
eas submit --profile closed --platform android --latest   # track "alpha" = Play's closed testing
```

The production profile is used here because the same build later goes to production. Its update channel is "production" and it reads the production environment, so **the closed test uses the live site**. To test against a staging stack instead, submit a preview build with `--profile closed`.

1. In Play Console → Test and release → Testing → Closed testing:
   - add the testers' Google accounts (an email list or a Google Group);
   - send them the opt-in link.
2. **At least 12 testers opted in for 14 days in a row.** A tester who leaves and joins again starts their 14 days over. Recruit 15 or more, in case some drop out.
3. Ask them to really use the app during those 14 days. Google can refuse production access if they didn't.
4. Meanwhile, iOS can go to App Review: `eas build --profile production --platform ios`, then `eas submit --profile production --platform ios --latest`. Choose "Manually release this version" in App Store Connect, so it goes out with Android.

## 3. Apply for production (Play)

Play Console → Dashboard → **Apply for production**. The form asks about the closed test, the app and its readiness. Google's review usually takes 7 days or less.

## 4. Staged rollout

```bash
eas submit --profile production --platform android --latest   # production track, inProgress, 10% (eas.json)
```

| Stage | Who gets it                                                                                                | Move on when                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 10%   | Play: 10% of users. iOS: phased release day 1 (App Store Connect → "Phased release for automatic updates") | 2 days, crash-free ≥ 99.5%, no new top crash, no order or push complaints |
| 50%   | Play Console → Production → "Update rollout" to 50%                                                        | 2 more days, same signals                                                 |
| 100%  | "Complete rollout"; iOS phased release ends by itself after 7 days, or "Release to all users"              |                                                                           |

**Halt the rollout if:**

- crash-free sessions drop under 99.5%;
- a crash hits checkout, login or push registration;
- orders arrive wrong.

To halt: Play Console → Production → **Halt rollout**; App Store Connect → **Pause phased release**. Then fix:

- **JavaScript-only fix:** ship an EAS Update to the same runtime version:

  ```bash
  eas update --channel production --environment production --message "Fix: <what>"
  npx sentry-expo-upload-sourcemaps dist   # Sentry reads the update's source maps
  ```

  Every Sentry report carries `expo-update-id`, so you can see whether the fix reached the phones. Test the same update on the preview channel first:

  ```bash
  eas update --channel preview --environment preview --message "…"
  ```

- **Native change** (a new native module, a permission, app links, an Expo SDK upgrade): the fingerprint changes. That needs a new store build with `eas build`, then the same submit steps; `autoIncrement` raises the build number.

## Versions

- **`version`** (`app.config.ts`, today 1.0.0) is the store version. Raise it by hand for each store release.
- **Build numbers** (`versionCode`, `buildNumber`) live on EAS and rise by themselves on every preview and production build. `eas build:version:get` shows them, and `eas build:version:set` corrects them.
- **Update prompts:** once a new store version is live, set it on the website (Vercel Production):
  - `APP_IOS_LATEST_VERSION` and `APP_ANDROID_LATEST_VERSION` give the soft "Update available";
  - `APP_IOS_MINIMUM_VERSION` and `APP_ANDROID_MINIMUM_VERSION` force the update, only for critical security or breaking API changes;
  - `APP_IOS_STORE_URL` and `APP_ANDROID_STORE_URL` hold the store links, once the listings exist.

  Every version keeps working for at least 90 days after a newer one.
