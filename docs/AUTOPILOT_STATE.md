# Autopilot state

The autonomous run that finishes the BDH app against the website. If a session restarts, read this file and `gh pr list` in both repositories first, then continue from "Next action".

- App: `/media/ahtasham/Partion C10/projects/bdh-app` (`ahtasham067/bdh-app`, private)
- Website: `/media/ahtasham/Partion C10/projects/bdh` (`ahtasham067/bdh`, private)
- Specs and designs: `/media/ahtasham/Partion C10/projects/bdh-app-design/docs/APP` (worktree of the website repository, branch `docs/app-readiness-pack`)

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

| Milestone or change                                                                  | Repository | Status      | Pull request, merge commit    |
| ------------------------------------------------------------------------------------ | ---------- | ----------- | ----------------------------- |
| M0a contract groundwork                                                              | website    | MERGED      | #21 `88b4c4a`                 |
| M1 foundation                                                                        | app        | MERGED      | on `main` before PRs          |
| M0b order integrity                                                                  | website    | MERGED      | #22 `e455423`                 |
| M2 catalog and offline                                                               | app        | MERGED      | #1 `6ddefeb`, #2 `41bb353`    |
| M3 cart and checkout, M4 account and orders                                          | app        | MERGED      | #3 `eaefa5f`                  |
| M0c account closing, M0f app links                                                   | website    | MERGED      | #23 `0662032`                 |
| M0d push                                                                             | website    | MERGED      | #31 `5dd755a`                 |
| M0e WhatsApp confirm-only template                                                   | website    | MERGED      | #33 `fe0db65`                 |
| M5 push notifications                                                                | app        | MERGED      | #4 `aeb1a4e`                  |
| M6 hardening and release                                                             | app        | MERGED      | #5 `30c7931`                  |
| Leopards city list, CI minutes change                                                | website    | MERGED      | #28 `8cec2c1`                 |
| W1 Vercel CI                                                                         | website    | MERGED      | #30 `2049480` (Deploy green)  |
| W2 `docs/APP` specs and designs onto `main`                                          | website    | MERGED      | #35 `515b07b` (Deploy green)  |
| A1 `api.` hostname support (site URL, unreachable notice)                            | app        | MERGED      | #6 `34ac239`                  |
| W4 contract: `anyOf` where a valid answer matched two `oneOf` branches (found by A2) | website    | MERGED      | #36 `0edb15e` (Deploy green)  |
| A2 live end-to-end runs of the API layer                                             | app        | MERGED      | #7 `46ff5ce`                  |
| A3 help and info pages, footer, contact, home copy                                   | app        | MERGED      | #8 `cd2e29b`                  |
| A4 cart and checkout parity (idempotency key after 5xx)                              | app        | MERGED      | #9 `d207c88`                  |
| A5 orders parity (order links, confirmation, refresh)                                | app        | MERGED      | #10 `3939184`                 |
| A6 account parity (push flag, offline forms)                                         | app        | MERGED      | #11 `c65cdda`                 |
| A7a catalog filters (checked category and brand, search brand rows, slug first)      | app        | MERGED      | #12 `8624379`                 |
| A7b catalog headings, Home tile drawings, delayed spinner, product's category link   | app        | MERGED      | #13 `10bffd5`                 |
| A8a screen states, deep links, Home's category error                                 | app        | MERGED      | #14 `3760b48`                 |
| A8b cache limits, parallel refreshes, picture errors, motion, tab badge, Jest leak   | app        | MERGED      | #15 `ab8034d`                 |
| A8c announcements: error notices, cart changes, form errors (VoiceOver and TalkBack) | app        | IN PROGRESS | built and tested; review next |
| A9 Maestro flows for the main journeys (not run: no device)                          | app        | TODO        |                               |
| W3 website: no Meta CAPI for app orders, privacy policy                              | website    | TODO        |                               |
| A10 docs follow-up (`docs/APP`, app `docs/spec`), final state                        | both       | TODO        |                               |

The parity audit (2026-12-13, four independent reviews of the app against the website and `docs/APP`) produced A3 to A8 and W3. Intended differences it found: no PayFast in the app; a cancelled unpaid order reads "Payment expired"; tracking opens the website's `/track`; help pages open in the in-app browser; no recent searches and no deal cards; account deletion only when logged in; no saved-addresses screen; a tab bar instead of the website's header and footer.

## Owner's steps

[docs/YOU_MUST_DO.md](YOU_MUST_DO.md): names only, in order.

## Next action

A8c (`feature/announcements`, plan `docs/plans/announcements.md`): built and tested (see the plan's As built). Next: the live API run against the local website stack, the independent review of the whole diff, then the PR. It makes the app say what NON_FUNCTIONAL asks VoiceOver and TalkBack to say: form errors, cart changes, the gallery's counter and the error notices, on the screen in view only. Then A9 (Maestro flows).
