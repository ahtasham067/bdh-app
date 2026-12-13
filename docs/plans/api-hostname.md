# Plan: the API on its own hostname (`api.<domain>`), and a notice when the shop can't be reached

## Context

On 6 December 2026 the owner asked whether the API should be split from the website, so that the app keeps working when the website is down. The recommendation, kept here:

- one deployment: the website is the API;
- the free first step of a split: an `api.<domain>` hostname on the same Vercel project;
- a clearer message in the app.

A Vercel outage still takes down both hostnames, because they are one deployment. The app's notice and its saved data are the only help then. A real split, a second deployment, is a later project if it is ever needed. `docs/YOU_MUST_DO.md` says so.

Two things in the app stand in the way today.

1. **Links follow the API address.** Every website page link is built from `EXPO_PUBLIC_API_BASE_URL`:
   - Help pages and tracking (`src/navigation/links.ts` `siteUrl`);
   - the product's Share link (`app/products/[slug].tsx`);
   - a guest's "Copy link" (`src/components/orders/OrderView.tsx`);
   - any path the app has no screen for (`app/+not-found.tsx`, which reads `env.apiBaseUrl` itself).

   With the API on `api.<domain>`, all of these would point at the API host. The API calls themselves rightly use it: `src/api/http.ts`, `src/api/client.ts`, `src/auth/session.ts` (refresh) and `src/observability/devTools.ts`.

2. **No explanation when the shop doesn't answer.** If the phone is online but the shop doesn't answer, screens show their own error, or saved data, with nothing to say why. The only banner is "You are offline, showing saved items", shown only without a connection.

The website needs no change. It builds every link it sends from `NEXT_PUBLIC_SITE_URL` (`lib/site.ts`), never from the request's host. That covers the password-reset email, order emails, WhatsApp and push links. It also serves `/.well-known/` (app links) on its own host. So those stay on the website's address, and so does `APP_LINKS_HOST` (app.config.ts).

## Changes

### 1. `EXPO_PUBLIC_SITE_URL`: optional, the website's address for pages and shared links

**`src/config/env.ts`.** `Env` gets `siteUrl: string | null`.

- The value is read with a literal `process.env.EXPO_PUBLIC_SITE_URL`, so Expo inlines it.
- Empty or blank counts as unset: no problem is reported, and the API address is used. That keeps today's builds and tests unchanged.
- A set value must be an origin only: `http(s)://host[:port]`, trailing slashes dropped, no path, query, fragment or user name. It must be https outside development. Anything else adds a line to `problems` and falls back to the API address.
- `apiBaseUrl()`'s `ConfigError` keeps listing every problem. It is raised only when the API address itself is missing, and then the developer should see the whole list.
- The `apiBaseUrl` doc comment becomes "the API's address"; `siteUrl` is "the website's address".

**Links.**

- `src/navigation/links.ts` `siteUrl()` uses `env.siteUrl`, so Help, tracking, Share and "Copy link" follow it.
- `app/+not-found.tsx` opens `siteUrl(pathname)`, keeping its `pathname.startsWith('/')` guard.

**`app.config.ts`.**

- One helper checks both addresses for preview and production builds. The API address is required and must be https. The site address is optional (blank = unset) and, when set, must be https and an origin only.
- The error names the variable and the EAS environment. The header comment lists the new variable.
- It is not added to `eas.json`: like the API address, it lives in the EAS environments.

**Guard test.** Only `src/api/http.ts`, `src/api/client.ts`, `src/auth/session.ts`, `src/observability/devTools.ts` and `src/config/env.ts` may read `apiBaseUrl`. Page links must go through `siteUrl`.

### 2. "We can't reach the shop right now"

**`src/offline/reachability.ts`.** One flag: the shop can't be reached.

- **Set by** the query cache's `onError` in `createQueryClient` (`src/offline/queryClient.ts`), beside `reportLoadFailure`. It fires once per query, after its retries, never per attempt. The flag is set when `failureKind` says `unreachable` or `timeout` and the phone is online. That includes a 502, 503 or 504, and a failed fetch on a working connection, such as a host that doesn't resolve.
- **Cleared by** any answer from the shop: `onSuccess`, and also a failure that is an answer (a 4xx refusal, a 500, an unreadable answer). Going offline clears it too. Hydration and `setQueryData` call neither callback, so a restored cache or a cart write changes nothing.
- **Left alone by** a cancelled or aborted query (TanStack doesn't call `onError` for those), a missing API address, and anything while offline.
- **The 404 a host Vercel doesn't know gives** is an answer, so it shows an ordinary error screen, not the notice. That is why the owner's health check below is a hard gate.
- **Last answer wins.** If one endpoint fails while others answer, the notice can come and go. That is accepted, and noted in the code.
- **Back in the app** (code review): stale and failed queries load again. TanStack's React Native focus set-up, `focusManager` fed by `AppState`, goes in `startNetworkWatch()`. Without it, the notice could stay up for hours after the shop was back.
- **Mutations** (log in, checkout, forms) don't use the query cache and don't feed the flag. They already say "We couldn't reach the shop to …" themselves.

**`useRelated` stops swallowing errors.** Its `.catch(() => [])` reported a failure as a success, which would clear the flag.

- It gets `retry: false` instead, and the product screen already shows "No related products found." when there is no data. The timing and the screen stay the same.
- Its failures now reach `reportLoadFailure`: the Metro console, and Sentry for the server's faults, grouped per family.

**One notice, announced once.**

- The connection notice is `offline`, `unreachable` or none.
- The first banner that shows a notice announces it. A module-level "last announced" keeps it to one, whatever the number of screens.
- It speaks only once a screen is up, so an announcement during the splash, when launched offline, isn't lost (code review).
- `watchConnectionNotices()` is started once in `app/_layout.tsx`, next to `startNetworkWatch()`. It clears the flag when the phone goes offline. When no notice is left, the next one is said again, even if no banner saw the old one go.
- `OfflineBanner`:
  - offline: the wifi-off glyph and the existing message;
  - online and unreachable: the cloud-off glyph and `UNREACHABLE_MESSAGE = "We can't reach the shop right now"`. It makes no claim about saved items, because a screen may have none.
  - Same colours (tokens), role alert and position.
- This also fixes the offline message being announced once per mounted screen. Every tab root keeps its own banner.
- In development, `env.problems` are logged once (`[env] …`), so a refused `EXPO_PUBLIC_SITE_URL` is seen.

### 3. Docs

- `.env.example`, the README environment table, and `docs/release/RELEASE_PLAN.md`: `EXPO_PUBLIC_SITE_URL`.
- `docs/YOU_MUST_DO.md` (the owner's steps of this run, linked to `docs/spec/YOU_MUST_DO.md`): the `api.` steps below, including that one deployment means one outage.
- `docs/AUTOPILOT_STATE.md`.
- The spec itself (`docs/APP` in the website repository) gets the new notice and variable in the documentation pull request at the end of the parity work. `docs/spec` is re-synced then.

### 4. Contract pin

Once `docs/APP` is on the website's `main` (W2), run `npm run api:sync -- <that merge commit>`, then `npm run api:check`.

- The merge commit can be fetched from GitHub. The old pin, `44e3e58`, exists on one machine only.
- If the commit isn't found, fetch the website repository first: `git -C ../bdh fetch origin`. `../bdh-app-design` shares its objects.

## Tests

**`parseEnv`:**

- site address unset or blank: the API address, no problem;
- trailing slash dropped;
- a path, query or user name: a problem, and the API address is used;
- http in a preview build: a problem, and the API address is used;
- not a URL: a problem;
- `toEqual` expectations updated for the new field.

**Links:**

- `jest.env.ts` sets a site address different from the API address, so every link test proves which host it uses;
- `siteUrl` uses the site address;
- with the site address unset it uses the API address, and with neither it gives null;
- Help (`openSitePage`), Share, and "Copy link" (the confirmation test) use the site host; the API tests keep the API host;
- `+not-found` opens the site address and returns Home (no test exists today).

**Guard:** no other file reads `apiBaseUrl`.

**`app.config`:** in preview and production, an http or path-carrying `EXPO_PUBLIC_SITE_URL` stops the build; https and unset pass.

**Reachability:**

- these mark it: `NetworkError` while online (`offline` and `timeout` kinds), and 502, 503 and 504;
- these leave it unmarked:
  - `AbortError`, TanStack's `CancelledError` and `refetch({ cancelRefetch })`;
  - 400, 404 and 429, and 500;
  - `UnexpectedResponseError` and `ConfigError`;
  - anything offline;
- a success clears it;
- going offline clears it;
- a persisted cache restored into the client doesn't mark it, and a failing refetch after restoring does;
- related products: an unreachable failure marks it, and the screen still says "No related products found.".

**Banner and announcer:**

- offline: the offline message;
- online and unreachable: the new message;
- neither: nothing;
- with two screens mounted, `announceForAccessibility` runs once per new notice;
- the existing tabs test still passes.

## Exit checks

1. `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`.
2. `npx expo config --type public` for production with `EXPO_PUBLIC_SITE_URL` set, unset and http (it must refuse http). This prints only `EXPO_PUBLIC_*` values, which are not secret.

## Owner steps (in `docs/YOU_MUST_DO.md`)

1. In the Vercel project, add `api.<domain>` as a second domain, with its DNS record. It is the same deployment, so there is no downtime.
2. **Hard gate:** `https://api.<domain>/api/health` must answer 200 with `"status":"ok"` before any build uses the new host. A host Vercel doesn't know answers 404, and the app would show ordinary errors, not the notice.
3. For the next store build, set these in the EAS `production` environment (`preview` keeps the test backend):
   - `EXPO_PUBLIC_API_BASE_URL=https://api.<domain>`;
   - `EXPO_PUBLIC_SITE_URL`: exactly the website's `NEXT_PUBLIC_SITE_URL` (the host of `APP_LINKS_HOST`).
   - `EXPO_PUBLIC_APP_ENV` in each EAS environment: `eas update --environment` reads only those, not `eas.json`'s build `env`.
4. Keep `APP_LINKS_HOST` and the website's `NEXT_PUBLIC_SITE_URL` on the website's host.

Installed apps keep the host they were built with, so both hosts must keep working.
