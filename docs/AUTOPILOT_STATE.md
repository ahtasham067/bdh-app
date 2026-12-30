# Autopilot state

The autonomous run that finishes the BDH app against the website. If a session restarts, read this file and `gh pr list` in both repositories first, then continue from "Next action".

- App: `/media/ahtasham/Partion C10/projects/bdh-app` (`ahtasham067/bdh-app`, public since 28 December 2026, set by the owner)
- Website: `/media/ahtasham/Partion C10/projects/bdh` (`ahtasham067/bdh`, public since 28 December 2026, set by the owner)
- Specs and designs: the website repository's `docs/APP` on `main` (W2, as built since W5); this repository's `docs/spec` is a snapshot of it. The old worktree `/media/ahtasham/Partion C10/projects/bdh-app-design` (branch `docs/app-readiness-pack`) is no longer the source.

Status: TODO, IN PROGRESS, MERGED (pull request, merge commit), BLOCKED, SUPERSEDED.

## Inventory at the start (2026-12-13)

- App `main` `30c7931`, CI green. No open pull requests, no unmerged branches.
- Website `main` `fe0db65`, deployed (Deploy run green, end-to-end gate included).
- Website work not on `main`:
  - `ci/vercel-ci-setup`: pull request #30, built 2026-12-01.
  - `docs/app-readiness-pack`: 40 commits of `docs/APP`, never pushed.
  - `feature/brand-browse-ci-payfast`: superseded by #15 (its files are on `main`).
- Website pull requests not ours: Dependabot #6–#9, #16–#20 and #32. Left for the owner.
- No Android device, emulator, `adb` or Maestro on this machine.

## Milestones

| Milestone or change                                                                  | Repository | Status | Pull request, merge commit               |
| ------------------------------------------------------------------------------------ | ---------- | ------ | ---------------------------------------- |
| M0a contract groundwork                                                              | website    | MERGED | #21 `88b4c4a`                            |
| M1 foundation                                                                        | app        | MERGED | on `main` before PRs                     |
| M0b order integrity                                                                  | website    | MERGED | #22 `e455423`                            |
| M2 catalog and offline                                                               | app        | MERGED | #1 `6ddefeb`, #2 `41bb353`               |
| M3 cart and checkout, M4 account and orders                                          | app        | MERGED | #3 `eaefa5f`                             |
| M0c account closing, M0f app links                                                   | website    | MERGED | #23 `0662032`                            |
| M0d push                                                                             | website    | MERGED | #31 `5dd755a`                            |
| M0e WhatsApp confirm-only template                                                   | website    | MERGED | #33 `fe0db65`                            |
| M5 push notifications                                                                | app        | MERGED | #4 `aeb1a4e`                             |
| M6 hardening and release                                                             | app        | MERGED | #5 `30c7931`                             |
| Leopards city list, CI minutes change                                                | website    | MERGED | #28 `8cec2c1`                            |
| W1 Vercel CI                                                                         | website    | MERGED | #30 `2049480` (Deploy green)             |
| W2 `docs/APP` specs and designs onto `main`                                          | website    | MERGED | #35 `515b07b` (Deploy green)             |
| A1 `api.` hostname support (site URL, unreachable notice)                            | app        | MERGED | #6 `34ac239`                             |
| W4 contract: `anyOf` where a valid answer matched two `oneOf` branches (found by A2) | website    | MERGED | #36 `0edb15e` (Deploy green)             |
| A2 live end-to-end runs of the API layer                                             | app        | MERGED | #7 `46ff5ce`                             |
| A3 help and info pages, footer, contact, home copy                                   | app        | MERGED | #8 `cd2e29b`                             |
| A4 cart and checkout parity (idempotency key after 5xx)                              | app        | MERGED | #9 `d207c88`                             |
| A5 orders parity (order links, confirmation, refresh)                                | app        | MERGED | #10 `3939184`                            |
| A6 account parity (push flag, offline forms)                                         | app        | MERGED | #11 `c65cdda`                            |
| A7a catalog filters (checked category and brand, search brand rows, slug first)      | app        | MERGED | #12 `8624379`                            |
| A7b catalog headings, Home tile drawings, delayed spinner, product's category link   | app        | MERGED | #13 `10bffd5`                            |
| A8a screen states, deep links, Home's category error                                 | app        | MERGED | #14 `3760b48`                            |
| A8b cache limits, parallel refreshes, picture errors, motion, tab badge, Jest leak   | app        | MERGED | #15 `ab8034d`                            |
| A8c announcements: error notices, cart changes, form errors (VoiceOver and TalkBack) | app        | MERGED | #16 `acd03c4`                            |
| A9 Maestro flows for the main journeys (not run: no device)                          | app        | MERGED | #17 `185d8fb`                            |
| W3 website: no Meta CAPI for app orders, privacy policy                              | website    | MERGED | #39 `e5d2f3a` (Deploy green)             |
| A9b Sentry privacy: traces scrubbed, no customer id, privacy answers                 | app        | MERGED | #18 `9062f77`                            |
| W5 `docs/APP` as built (status notes, Sentry, CI, Maestro, PayFast, `api.`, Wi-Fi)   | website    | MERGED | #40 `84a090d` (deployed with W6)         |
| W6 admin pictures upload one at a time (the Deploy gate's failing test)              | website    | MERGED | #42 `9323926` (Deploy green)             |
| A10 `docs/spec` snapshot of `docs/APP` as built, final state                         | app        | MERGED | #19 `a783215`                            |
| W7 `docs/APP`: the six app decisions A10 lists, `TESTING.md` without `adb reverse`   | website    | MERGED | #43 `e10af93` (Deploy green)             |
| A11 `docs/spec` at W7, `push:check` resets the stack, the owner's GitHub settings    | app        | MERGED | #20 `147f96c`                            |
| W8 the local stack's ports outside Linux's ephemeral range (the e2e port flake)      | website    | MERGED | #44 `061069b` (Deploy green)             |
| A12 the run's final state; the owner's steps after W8                                | app        | MERGED | #21 `c488ecd`                            |
| Online payment for the app: link and return pages, `processing`, `check`             | website    | MERGED | #49 `a0fbd53` (Vercel blocked: not live) |
| Online payment in the app, behind `flags.onlinePayments`                             | app        | MERGED | #22 `8014b7d`                            |
| Google Play readiness: SDK updates, permissions, Play Console answers                | app        | MERGED | #23 (this pull request)                  |

The parity audit (2026-12-13, four independent reviews of the app against the website and `docs/APP`) produced A3 to A8 and W3. Intended differences it found: no PayFast in the app (no longer: since 30 December 2026 the app offers online payment behind the same switch as the website, [docs/plans/payfast.md](plans/payfast.md)); a cancelled unpaid order read "Payment expired" (now "Payment expired", "Payment failed" or "Payment cancelled", by its payment status); tracking opens the website's `/track`; help pages open in the in-app browser; no recent searches and no deal cards; account deletion only when logged in; no saved-addresses screen; a tab bar instead of the website's header and footer.

## Owner's steps

[docs/YOU_MUST_DO.md](YOU_MUST_DO.md): names only, in order.

## GitHub Actions stopped, then resumed (28 December 2026)

From 00:02 until about 08:30 UTC GitHub started no Actions job in either repository: "The job was not started
because recent account payments have failed or your spending limit needs to be increased." It was a hard stop
of the run: no setting was touched, and the only retries were three re-runs of the app's CI for #19 (06:42,
07:03 and 08:06 UTC) to see whether jobs started again; all were refused. The owner then made both
repositories public, and jobs started again.

- **The Deploy for `9323926`** (run 52191953704, second attempt) passed: the full end-to-end suite, the
  database backup, migrations, Vercel production and the production smoke test. It deployed W5 and W6 and
  closed issue #41 "Production deploy failed", opened by the Deploy before it (run 52179730446, W5's
  `84a090d`, stopped at its end-to-end gate by the race W6 fixed).
- **A10** was built, tested and reviewed while the jobs couldn't start (plan:
  [plans/spec-as-built.md](plans/spec-as-built.md)); its pull request #19 passed CI once they could.
- **W7** (website #43, `e10af93`, Deploy green) wrote the six decisions into `docs/APP` and made `TESTING.md`
  say Wi-Fi. Two checks failed on it once the repository was public: the first was fixed in the same pull
  request, the second passed on a re-run, and W8 fixed it (its plan, `docs/plans/app-decisions-in-spec.md`):
  - `Dependency review` picked GitHub's own review, which needs the dependency graph (off, the owner's
    setting). It now falls back to the lockfile check with a warning while the graph is off.
  - The full end-to-end suite failed once on "address already in use" for Supabase's port 56422, although the
    job reserved 56420–56429 first; most likely a connection the runner opened before that step held it. The
    re-run passed. W8 moved the ports below 32768, so nothing the kernel hands out can hold them.
- **A11** took the snapshot at `e10af93` and made `push:check` reset the stack at its end: its orders broke
  two of the website's pgTAP assertions in W7 until the local database was reset by hand.
- **W8** (website #44, `061069b`, Deploy green, run 52287966618) moved the local Supabase stack to
  26420–26429 (API 26421, database 26422), below the range. The CI's three reserve steps became
  `scripts/ci/supabase-ports-check.sh`, which fails if a runner's range ever reaches the stack's ports
  (it printed "Ephemeral ports: 32768-60999. The highest Supabase port: 26429." in all three jobs), and
  `scripts/ci/supabase-ports.test.ts` fails if a port moves back into the range. The full suite passed on
  the pull request and again in the Deploy.
- **A12** records this final state and the owner's two new steps: the website's `.env.local` address after
  W8, and the ten open Dependabot pull requests this run left alone.

## Next action

None: the run is finished (28 December 2026). What is left needs the owner: [YOU_MUST_DO.md](YOU_MUST_DO.md),
in order.
