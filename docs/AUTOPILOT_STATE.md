# Autopilot state

The autonomous run that finishes the BDH app against the website. If a session restarts, read this file and `gh pr list` in both repositories first, then continue from "Next action".

- App: `/media/ahtasham/Partion C10/projects/bdh-app` (`ahtasham067/bdh-app`, private)
- Website: `/media/ahtasham/Partion C10/projects/bdh` (`ahtasham067/bdh`, private)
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

| Milestone or change                                                                  | Repository | Status  | Pull request, merge commit   |
| ------------------------------------------------------------------------------------ | ---------- | ------- | ---------------------------- |
| M0a contract groundwork                                                              | website    | MERGED  | #21 `88b4c4a`                |
| M1 foundation                                                                        | app        | MERGED  | on `main` before PRs         |
| M0b order integrity                                                                  | website    | MERGED  | #22 `e455423`                |
| M2 catalog and offline                                                               | app        | MERGED  | #1 `6ddefeb`, #2 `41bb353`   |
| M3 cart and checkout, M4 account and orders                                          | app        | MERGED  | #3 `eaefa5f`                 |
| M0c account closing, M0f app links                                                   | website    | MERGED  | #23 `0662032`                |
| M0d push                                                                             | website    | MERGED  | #31 `5dd755a`                |
| M0e WhatsApp confirm-only template                                                   | website    | MERGED  | #33 `fe0db65`                |
| M5 push notifications                                                                | app        | MERGED  | #4 `aeb1a4e`                 |
| M6 hardening and release                                                             | app        | MERGED  | #5 `30c7931`                 |
| Leopards city list, CI minutes change                                                | website    | MERGED  | #28 `8cec2c1`                |
| W1 Vercel CI                                                                         | website    | MERGED  | #30 `2049480` (Deploy green) |
| W2 `docs/APP` specs and designs onto `main`                                          | website    | MERGED  | #35 `515b07b` (Deploy green) |
| A1 `api.` hostname support (site URL, unreachable notice)                            | app        | MERGED  | #6 `34ac239`                 |
| W4 contract: `anyOf` where a valid answer matched two `oneOf` branches (found by A2) | website    | MERGED  | #36 `0edb15e` (Deploy green) |
| A2 live end-to-end runs of the API layer                                             | app        | MERGED  | #7 `46ff5ce`                 |
| A3 help and info pages, footer, contact, home copy                                   | app        | MERGED  | #8 `cd2e29b`                 |
| A4 cart and checkout parity (idempotency key after 5xx)                              | app        | MERGED  | #9 `d207c88`                 |
| A5 orders parity (order links, confirmation, refresh)                                | app        | MERGED  | #10 `3939184`                |
| A6 account parity (push flag, offline forms)                                         | app        | MERGED  | #11 `c65cdda`                |
| A7a catalog filters (checked category and brand, search brand rows, slug first)      | app        | MERGED  | #12 `8624379`                |
| A7b catalog headings, Home tile drawings, delayed spinner, product's category link   | app        | MERGED  | #13 `10bffd5`                |
| A8a screen states, deep links, Home's category error                                 | app        | MERGED  | #14 `3760b48`                |
| A8b cache limits, parallel refreshes, picture errors, motion, tab badge, Jest leak   | app        | MERGED  | #15 `ab8034d`                |
| A8c announcements: error notices, cart changes, form errors (VoiceOver and TalkBack) | app        | MERGED  | #16 `acd03c4`                |
| A9 Maestro flows for the main journeys (not run: no device)                          | app        | MERGED  | #17 `185d8fb`                |
| W3 website: no Meta CAPI for app orders, privacy policy                              | website    | MERGED  | #39 `e5d2f3a` (Deploy green) |
| A9b Sentry privacy: traces scrubbed, no customer id, privacy answers                 | app        | MERGED  | #18 `9062f77`                |
| W5 `docs/APP` as built (status notes, Sentry, CI, Maestro, PayFast, `api.`, Wi-Fi)   | website    | MERGED  | #40 `84a090d` (not deployed) |
| W6 admin pictures upload one at a time (the Deploy gate's failing test)              | website    | MERGED  | #42 `9323926` (not deployed) |
| A10 `docs/spec` snapshot of `docs/APP` as built, final state                         | app        | BLOCKED | branch `docs/spec-as-built`  |
| W7 `docs/APP`: the six app decisions A10 lists, `TESTING.md` without `adb reverse`   | website    | TODO    |                              |

The parity audit (2026-12-13, four independent reviews of the app against the website and `docs/APP`) produced A3 to A8 and W3. Intended differences it found: no PayFast in the app; a cancelled unpaid order reads "Payment expired"; tracking opens the website's `/track`; help pages open in the in-app browser; no recent searches and no deal cards; account deletion only when logged in; no saved-addresses screen; a tab bar instead of the website's header and footer.

## Owner's steps

[docs/YOU_MUST_DO.md](YOU_MUST_DO.md): names only, in order.

## Stopped: GitHub Actions can't start (28 December 2026)

A hard stop of the run. The Deploy run for website `main` `9323926` (run 52191953704) didn't start a single
job. GitHub's annotation on each: "The job was not started because recent account payments have failed or
your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings."
Nothing was retried and no setting was touched.

- **Production is unchanged and was never at risk.** It still runs `e5d2f3a` (W3), whose Deploy passed its
  smoke test. W5 (documentation) and W6 (the admin's picture uploads) are merged on `main`, not deployed.
- **The Deploy before it** (run 52179730446, for W5's `84a090d`) stopped at its end-to-end gate on a test
  that failed by a race in the admin's picture field. W6 fixed the race at its root (plan, two reviews and
  runs: the website's `docs/plans/product-images-one-at-a-time.md`). Its pull request passed every check,
  the full end-to-end suite included. That Deploy opened issue #41 "Production deploy failed". The next
  successful Deploy closes it by itself.
- **A10 is built, tested and reviewed locally** on branch `docs/spec-as-built` (plan:
  [plans/spec-as-built.md](plans/spec-as-built.md)). Its pull request waits: the app's CI can't start
  either, and nothing merges without green checks.
- **W7 is the last change found:** six decisions the app's plans recorded for the specification (A10's
  `docs/spec/SOURCE.md` lists them with links) go into the website's `docs/APP`, and the website's
  `TESTING.md` stops naming `adb reverse` (Wi-Fi only since 21 November 2026). Then a new `docs/spec`
  snapshot in the app.

## Next action

1. The owner fixes the GitHub billing or spending limit (Settings, Billing and plans).
2. Re-run the Deploy for `9323926`: `gh run rerun 52191953704 -R ahtasham067/bdh`. Watch it to the end
   (`gh run watch <id> --exit-status`). It runs the full end-to-end suite, backs up the database, deploys
   W5 and W6, and smoke-tests production.
3. A10: push `docs/spec-as-built`, open its pull request (summary and test results from
   [plans/spec-as-built.md](plans/spec-as-built.md)), wait for the checks, merge, pull `main`.
4. W7 in the website (plan, review, the full suite, deploy watched), then its new snapshot in the app, with
   this file's A10 and W7 rows filled in.
