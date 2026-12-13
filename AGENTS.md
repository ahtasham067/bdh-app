This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `app/` (paths as on the website) — every file there is a screen, `_layout.tsx` files define navigators. Non-route code lives in `src/` (see README.md "Project structure").
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## This project (BDH customer app)

- The specification is `docs/spec/` (a read-only snapshot; `docs/spec/SOURCE.md`). Build only what it describes, milestone by milestone (`docs/spec/STACK_AND_PLAN.md`).
- Colours only from `src/theme/tokens.ts` (the website's tokens; a test fails on any other colour). Font Nunito via `src/theme/fonts.ts`.
- API calls only through `src/api/client.ts` (types generated from the pinned `openapi/openapi.yaml`). The app never computes money or delivery.
- Tokens only in `expo-secure-store` (`src/auth/session.ts`), never in MMKV, logs or Sentry.
- `src/shared/` holds byte-identical copies of the website's `lib/` helpers (imported as `@/lib/...`, as on the website); change them in the website repo and re-copy (`npm run shared:check`). Two files there are not vendored: `src/shared/client/cart.ts` (a type shim for the app's MMKV cart) and `src/shared/site.ts` (the website's address from `EXPO_PUBLIC_SITE_URL`, for the vendored `faq.ts`).
- Before declaring work done: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check`.
