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
The tab screens show their headers only; their content comes with M2 to M4.

## Requirements

- Node 22.13 or newer (22.18+ for `npm run assets:icons`), npm
- An Expo account with access to the project, and `eas-cli` (`npm i -g eas-cli`)
- For an Android phone: `adb` (Android platform-tools) and USB debugging
- For the local API: the website repo's test stack (`supabase start`, then `PARITY_NEXT_PORT=3100 npm run parity:serve`)
- Optional: [Maestro](https://maestro.mobile.dev) for the flows in `maestro/`

## Run on an Android phone

```bash
npm ci
cp .env.example .env.local                 # development settings (git-ignored)
eas build --profile development --platform android   # once per native change; install the APK
adb reverse tcp:3100 tcp:3100              # the phone reaches the test stack at 127.0.0.1:3100
adb reverse tcp:8081 tcp:8081              # and Metro over USB
npm start                                  # expo start --dev-client; open the app on the phone
```

In the development build's menu (shake the phone): **Check API connection** (`GET /api/health`) and
**Send Sentry test error**.

## Environment

Names only in git. Development values go in `.env.local`; build values in `eas.json` (per profile) or
EAS environment variables (`eas env:create`, visibility "secret" for keys).

| Name                                                | What                                                                          |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| `EXPO_PUBLIC_APP_ENV`                               | `development`, `preview` or `production` (cleartext HTTP only in development) |
| `EXPO_PUBLIC_API_BASE_URL`                          | The site; https outside development (preview and production: not decided yet) |
| `EXPO_PUBLIC_SENTRY_DSN`                            | The `bdh-app` Sentry project's DSN; empty turns reporting off                 |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Source-map upload at build (EAS env; the token as a secret)                   |

Build profiles (`eas.json`): `development` (dev client, APK), `preview` and `production` (store builds;
they refuse to build until `EXPO_PUBLIC_API_BASE_URL` is an https address), and `e2e` (test only:
APK and iOS simulator for Maestro on EAS, never distributed).

## Scripts

| Script                         | What                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `npm start`                    | Metro for the development build                                                    |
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
| `npm run e2e:smoke:dev`        | Maestro smoke flow on the development build (Metro running)                        |

CI: `.github/workflows/ci.yml` (lint, format, types, tests, API types) and
`.eas/workflows/e2e-smoke.yml` (Maestro on an Android emulator and an iOS simulator:
`eas workflow:run .eas/workflows/e2e-smoke.yml`).

## Project structure

```
app/                  Expo Router screens (paths as on the website)
  _layout.tsx         providers: Sentry, query cache, session, splash
  (tabs)/             Home, Categories, Search, Cart, Account
  +not-found.tsx      unknown paths open on the website in the in-app browser
src/
  api/                schema.d.ts (generated), client.ts, errors.ts, http.ts
  auth/               secure-store session, single-flight refresh, guest tokens
  config/             EXPO_PUBLIC_* settings
  offline/            NetInfo state, query client and MMKV persister
  observability/      Sentry with scrubbing, development-menu tools
  shared/             byte-identical copies of the website's helpers
  theme/              tokens, Nunito, type scale
  components/         headers, tab bar, offline banner, logo, splash, ink icons
assets/               icon, adaptive and monochrome icon, splash (npm run assets:icons)
maestro/              Maestro flows
openapi/              the pinned API contract and its commit
docs/spec/            the specification snapshot
```
