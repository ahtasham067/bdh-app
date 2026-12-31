# What only the owner can do

Everything the app needs that code can't do: accounts, keys, domains, store consoles and real phones. In order. Variable names only: values go into EAS environment variables (`eas env:create`, visibility "secret" for keys), the website's Vercel project or `.env.local`, never into git or a chat.

The details are elsewhere, kept current:

- the website side: the specification's [docs/spec/YOU_MUST_DO.md](spec/YOU_MUST_DO.md);
- the store steps and their commands: [docs/release/RELEASE_PLAN.md](release/RELEASE_PLAN.md);
- the release gate: [README "Release checklist"](../README.md#release-checklist-m6).

## 0. GitHub: the repositories are public (28 December 2026)

GitHub stopped starting Actions jobs on 28 December 2026 ("recent account payments have failed or your
spending limit needs to be increased"). You made both repositories public the same day, and the jobs run
again; the website's Deploy for `9323926` passed.

- Everything in both repositories, their whole history included, can now be read by anyone: the code, the
  documentation (your email, the store listings' contact and the Sentry alert address; and your phone, the
  Play Console contact phone, which those documents call private; it is also the site credit's number), the CI
  and deploy workflows, the test stack's seeded logins (local only) and the local Supabase defaults. A scan of
  every commit of both (gitleaks, all branches) found no secret; its two hits are throwaway passwords that the
  live tests create on the local stack. The production keys stay in GitHub's and Vercel's secret settings,
  which a public repository does not show, and GitHub passes no secret to a pull request from a fork.
- A first-time contributor's pull request waits for your approval before its workflows run (the setting is
  "first-time contributors"). Approve none you don't know.
- If you make them private again, fix the billing or spending limit first (Settings, Billing and plans), or
  Actions stop again.
- **Security settings, all off today in both repositories** (checked 28 December 2026; secret scanning, push
  protection and enforced rulesets are free on a public repository), in each repository's Settings:
  - **Code security:** Dependency graph, Dependabot alerts and security updates, Secret scanning with Push
    protection. Leave CodeQL's "default setup" off on the website (its `codeql.yml` is the advanced setup).
    Until the website's dependency graph is on, its `Dependency review` check runs the lockfile check with a
    warning instead of GitHub's own review (website `docs/CI.md`, "What you set up on GitHub").
  - **Rules → Rulesets:** neither `main` has any rule. Website: the five checks of its `docs/CICD.md` section
    3.12 ("Typecheck, lint, unit tests, build", "Migration safety", "Migrations and database tests", "Smoke
    tests and API parity", "Dependency audit and secret scan"), not "Full end-to-end tests". App: its one
    check, `checks`. In both, also the other rules of that section 3.12 (a pull request before merging, no
    force pushes, no deletions). A free plan enforces rulesets on a public repository.

## Now, in order (30 December 2026)

Online payment is built on the website and in the app, and is off. The app is ready for Google Play except for what only you can do.

**Google Play**

1. Google Play Console: finish the identity, Android device and phone verifications.
2. Create the app `pk.bdh.app` and fill in its forms from [release/PLAY_CONSOLE.md](release/PLAY_CONSOLE.md).
3. Firebase: `GOOGLE_SERVICES_JSON` and the FCM v1 key (§ 1).
4. Sentry: its privacy settings first, then the DSN (§ 1).
5. The addresses in the EAS environments (§ 2). The live site must answer first: see Vercel below.
6. The upload keystore: `npx eas-cli@latest credentials --platform android`; let EAS make it and keep it.
7. The preview build and internal testing, the closed test (12 testers, 14 days in a row), then production: [release/RELEASE_PLAN.md](release/RELEASE_PLAN.md).

**Online payment**

1. Ask PayFast why their sandbox `ipguat.apps.net.pk` answers HTTP 523 (Cloudflare: "origin is unreachable"), last seen on 30 December 2026, and whether its address has changed.
2. Unblock the Vercel account: until then no merge to the website's `main` goes live, PR #49 included.
3. Set the PayFast **sandbox** variables in Vercel's **Preview** environment only (the website's `docs/PAYFAST.md`), with a test database: never production's.
4. Make one sandbox payment on a public Preview address (PayFast's notice to the server can't reach your computer). Note its basket ID, `BDH-<order>-…`.
5. Enter that basket ID in PayFast's form as the "Test Order ID".
6. Going live is a later step of its own (`docs/PAYFAST.md`). Before it, try the app on a phone (README "Paying online on the phone"), then add the online-payment line to the store text ([release/STORE_LISTING.md](release/STORE_LISTING.md)).

## 1. Accounts and keys

1. Apple Developer Program (the Team ID), then an APNs key uploaded to EAS (`npx eas-cli@latest credentials`).
2. Google Play: finish the identity and phone verifications, then create the app `pk.bdh.app`.
3. Firebase project with the Android app `pk.bdh.app`; its `google-services.json` as the EAS file variable `GOOGLE_SERVICES_JSON`; the FCM v1 key through `npx eas-cli@latest credentials`.
4. Sentry project `bdh-app`. **First**, in its Settings → Security & Privacy, turn on the four settings of the spec's [YOU_MUST_DO.md](spec/YOU_MUST_DO.md) § 6: Data Scrubber, Use Default Scrubbers, **Prevent Storing of IP Addresses**, and the Additional Sensitive Fields. The website's privacy policy says Sentry is set not to store the app's IP addresses, and native crashes reach Sentry without the app's own scrubbing. Only then put `EXPO_PUBLIC_SENTRY_DSN`, and `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (secret), in EAS.
5. The website: `EXPO_ACCESS_TOKEN` in Vercel Production, so order updates are really pushed.

## 2. Addresses

1. Decide the domain. Set the website's `NEXT_PUBLIC_SITE_URL` to it (Vercel).
2. Optional, recommended: add `api.<domain>` to the same Vercel project as a second domain, with its DNS record. It is the same deployment, so nothing goes down.
3. **Hard gate:** `https://api.<domain>/api/health` must answer 200 with `"status":"ok"` before any build uses the new host. A host Vercel doesn't know answers 404, and the app would then show ordinary errors, not its "We can't reach the shop right now" notice.
4. In the EAS environment `production`:
   - `EXPO_PUBLIC_API_BASE_URL`: `https://api.<domain>` if steps 2 and 3 were done, else the website's address;
   - `EXPO_PUBLIC_SITE_URL`: exactly the website's `NEXT_PUBLIC_SITE_URL` (the same host as `APP_LINKS_HOST`, `www` or not), for help pages, tracking and shared links. Needed only when the API address differs from the website's. An origin only, no path; the build refuses http.

   The `preview` environment keeps the **test backend** (RELEASE_PLAN "The test backend"): internal and closed testing must never place orders or register phones on the live shop. Set `EXPO_PUBLIC_SITE_URL` there only if the test backend's API has a host of its own too.

5. `EXPO_PUBLIC_APP_ENV` in each EAS environment as well: `preview` in preview, `production` in production. `eas update --environment …` reads only the EAS environment's variables, not `eas.json`'s build `env`, so without it an update would be built as `development`.
6. App links (website addresses opening the app). These stay on the website's host, never `api.`:
   - `APP_LINKS_HOST` in the production EAS environment;
   - the website's `APPLE_TEAM_ID`;
   - the Play app-signing SHA-256 in the website's `public/.well-known/assetlinks.json`.

Installed apps keep the addresses they were built with. Changing them needs a new build, and the old address must keep working.

One deployment means one outage. When Vercel or the website is down, `api.<domain>` is down too. The app then shows its saved data with the notice "We can't reach the shop right now". A second, separate deployment for the API would be a project of its own, if it is ever needed.

## 3. The website's own loose ends

- The deploy workflow's email (`scripts/ci/notify.ts email`) fails with **Resend HTTP 403** on every deploy, seen since at least 11 December 2026. The deploys themselves succeed; only the email is lost. In Resend, verify the sending domain of the repository variable `NOTIFY_EMAIL_FROM`, or check that the secret `RESEND_API_KEY` may send from it. While Resend is in test mode, it only sends to the account's own address.
- The website's privacy policy covers the app since 28 December 2026 (website PR #39): crash reports (Sentry, scrubbed), that the app's orders aren't reported to Meta, and that the app has no ads, advertising ID or analytics. Read the live page before filling in the store forms ([docs/release/PRIVACY_ANSWERS.md](release/PRIVACY_ANSWERS.md)).
- **A decision for you:** website pages the app opens (help, order tracking, the policy, terms, returns, FAQ) open in an in-app browser (`expo-web-browser`: Safari's or Chrome's view, shown over the app, with the browser's own cookies), and they are the website, so its Meta Pixel runs there. The policy says so ("in your phone's browser"). Choose one:
  1. keep it as it is;
  2. open those pages in the phone's browser app instead (`Linking.openURL`, an app change): the customer leaves the app;
  3. ask for a website change that leaves the Pixel out of pages opened from the app (a marker in the link, remembered for that browser visit).

  Whether Apple or Google count the Pixel in an in-app browser as the app's tracking isn't settled here. Option 3 is the cautious one before the first store review.

- **Your computer's website stack moved to new ports** (website PR #44, W8, 28 December 2026): the local
  Supabase stack uses 26420–26429 now (API 26421, database 26422), so an outgoing connection can no longer
  hold one of its ports. On this computer it already runs there. Your website `.env.local` was not edited:
  if its `SUPABASE_URL` is `http://127.0.0.1:56421`, make it `http://127.0.0.1:26421` (`npm run dev` and
  `npm run admin:create` read it), and point any database tool at 26422. On another computer, in the website
  repo, after pulling `main`: `supabase stop`, then `supabase start` (the data stays). The test stack (`npm run parity:serve`)
  needs nothing.
- **Ten open Dependabot pull requests on the website** (#6 to #9, #16 to #20, #38), nine of them major
  versions (all but #38, a group of 54 minor and patch updates): `lucide-react` 1 (#6), `ts-jest` 29 (#7),
  `react-day-picker` 10 (#8), `@types/node` 26 (#9), `github/codeql-action` 4 (#16), `supabase/setup-cli` 3
  (#17), `actions/setup-node` 7 (#18), `actions/upload-artifact` 7 (#19) and `actions/checkout` 7 (#20). This
  run left them alone. Merge them one at a time, each with its CI and the full suite (the `run-e2e` label), or
  close the ones you don't want. Comment `@dependabot rebase` on one that conflicts with `main` (#17, #18 and
  #20 today).

## 4. Before the first store build

The list in [README "Release checklist"](../README.md#release-checklist-m6), "Also before the first store build": the test backend for preview, the store listing and privacy forms, the demo account, the SDK patch updates.

## 5. Builds, testing and release

[RELEASE_PLAN.md](release/RELEASE_PLAN.md), in order: preview builds and internal testing, then the Play closed test (12 testers for 14 days in a row), Apply for production, and the staged rollout. Never run by the autopilot: `eas build`, `eas submit`, `eas update`.

Optional: the live end-to-end runs (`npm run e2e:api`, README "Live end-to-end runs of the API layer") in this repo's CI. CI would have to check out the website's repository and start its test stack. While the website repository is public, that needs no token; if it goes private again, it needs a read-only token for that repository as a GitHub secret of this one. That is your choice; until then, run them on your computer before a release.

## 6. Real phones

- **Test the app on your Android phone** (README "Test on my phone"). Once: install the development build
  (`eas build --profile development --platform android`, then open its link on the phone), and, if this
  computer's firewall is on, run the `sudo ufw allow …` lines the command prints (ports 8081, 3100 and 4014).
  Then, every time: `npm run phone`, wait for `the app is built`, and scan the QR code with the phone on the
  same Wi-Fi. Ctrl+C stops everything. The website's local database, and what the admin set there, stays as it is.
  Each start loads the real Leopards cities, so Delivery works at checkout: this needs `LEOPARDS_API_KEY`, `LEOPARDS_API_PASSWORD` and `LEOPARDS_ENV` in the website's `.env.local` (a `[cities]` line says so if it fails).
- The checks in README "Check M2" to "Check M6 on the phone" on your Android phone (over Wi-Fi, no cable) and an iPhone.
- The Maestro flows in `maestro/`, never run here (no phone or emulator). On an Android 11+ phone over Wi-Fi, in order (README "Maestro flows"):
  1. install Maestro and `adb` on your computer;
  2. in the website repo, start the test stack: `PARITY_NEXT_PORT=3100 npm run parity:serve`;
  3. here, run `npm run api:lan` in one terminal, then `npm run lan:env` and `npm start` in another;
  4. pair the phone with Wireless debugging (`adb pair`, `adb connect`), with the development build installed;
  5. run `npm run e2e:flows -- --dev`.

  The offline flows need an Android emulator with the `e2e` build (`npm run e2e:flows -- --offline`). Tell me what fails, with the screenshots Maestro keeps in `~/.maestro/tests/`.

- VoiceOver and TalkBack, the device targets and the picture-cache cap: README "Release checklist".
