# A10: the specification snapshot as built, and the final state

## Why

`docs/spec` is a snapshot of the old design worktree (`bdh-app-design`, branch `docs/app-readiness-pack`,
commit `44e3e58`, taken 21 November and refreshed up to 12 December 2026). The specification has since moved
to the website repository's `docs/APP` on `main` (W2, PR #35) and was brought up to date with what was built
(W5, PR #40, merge commit `84a090d`). W6 (`9323926`) did not change `docs/APP`.

The app's copy is therefore out of date in 11 text files, `openapi.yaml` included, and three places still name
the old worktree as the source: `docs/spec/SOURCE.md`, the README (the spec link and the `api:sync` row) and
`scripts/api-sync.mjs` (its default path). The pinned contract itself is current: `openapi/openapi.yaml` is
byte-identical to `docs/APP/openapi.yaml` at `84a090d`, and `openapi/PINNED_COMMIT` is `0edb15e` (W4), a
website commit.

## Change

1. **The snapshot.** Replace `docs/spec` (except `SOURCE.md`) with `git -C ../bdh archive 84a090d docs/APP`,
   minus the same files as before: the PDF and the 7 PNGs over 1 MB (`00a`, `00b`, `00c`,
   `contact-sheet-A/B/C`, `flow.png`). `design/` is byte-identical to the current copy, so only the 11 text
   files change. Nothing in the snapshot is edited.
2. **`docs/spec/SOURCE.md`.**
   - Source: the website repository `bdh`, `docs/APP` on `main`, commit `84a090d` (W5), unchanged at
     `9323926` (W6). Taken on 28 December 2026.
   - The "Left out (size)" list stays.
   - The "Local decisions" section goes: the Wi-Fi-only decision is now in the source (STACK_AND_PLAN's
     environment table and "Start the build"; READINESS_AUDIT is marked historical and keeps its old
     `adb reverse` line as a record).
   - "Refreshing" becomes `git -C ../bdh archive --format=tar <commit> docs/APP | tar -x -C <dir>`.
   - The pinned contract note names `openapi/PINNED_COMMIT` (`0edb15e`) and says it equals the snapshot's
     `openapi.yaml`.
   - The website baseline row (the commits the vendored `src/shared/` files name) stays as it is: those
     commits did not change.
3. **`scripts/api-sync.mjs`.** The default repository becomes `../bdh` (the website), and the variable that
   overrides it becomes `BDH_WEB_REPO`, the one `shared:check` already reads. `BDH_DESIGN_REPO` is used
   nowhere else and is not documented, so it goes. The usage line says "a commit of the website repo".
4. **README.** Line 6 (the snapshot is of the website's `docs/APP`) and the `api:sync` row (from the website
   repo).
5. **`docs/AUTOPILOT_STATE.md`.** The A10 row and "Next action" once it is merged. `docs/YOU_MUST_DO.md`
   keeps its step 0 (GitHub billing) while it is still true.

Not changed: `openapi/` (already current), `src/` (the comments that point into `docs/spec` still resolve:
YOU_MUST_DO § 6 is still Sentry, `design/src/` is unchanged), AGENTS.md (it names `docs/spec` and
`SOURCE.md`, both still right).

## Tests

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`.
  The colour test reads `docs/spec/design/src/generated/tokens.js` (unchanged).
- **The snapshot is exact:** `diff -r` of `docs/spec` (without `SOURCE.md`) against a fresh `git archive` of
  `84a090d`, minus the 8 left-out files, shows nothing; and no file over 1 MB is in `docs/spec`.
- **`api:sync` from the new default:** `npm run api:sync -- 0edb15e` with no variable set rewrites
  `openapi/openapi.yaml`, `openapi/PINNED_COMMIT` and `src/api/schema.d.ts` with no change (`git status`
  clean afterwards), and `npm run api:check` passes. A wrong commit fails with git's error.
- **Links:** every relative link from the README, AGENTS.md, `docs/*.md` and `src/` comments into
  `docs/spec/...`, with its `#anchor`, resolves against the new snapshot (a short script in the scratchpad,
  GitHub's anchor rules).
- No secret in the diff (gitleaks, if installed), and no attribution in commits or the pull request.

## Risks

- The pull request's checks cannot start while GitHub reports the billing problem (28 December 2026). The
  change is then committed locally and the pull request waits; nothing merges without green checks.

## Plan review (28 December 2026)

An independent read-only review checked the claims above against both repositories: the 11 changed files,
`design/` identical, exactly the 8 left-out files absent, the pinned contract equal to `84a090d`'s and to
`0edb15e`'s, the Wi-Fi decision in the source, § 6 still Sentry, every link into `docs/spec` resolving, and
only `tokens.test.ts` reading `docs/spec`. No blocker. Its findings, and what changes:

1. **The baseline row is not complete.** `src/shared/faq.ts`, `order-tutorial.ts` and `return-policy.ts` are
   vendored at `0edb15e`, which the row does not name. The row gains `0edb15e` (A3: FAQ, order tutorial,
   return policy).
2. **`docs/release/PRIVACY_ANSWERS.md` "Stale in the spec"** becomes false: the new NON_FUNCTIONAL says no
   Sentry user is set and the new YOU_MUST_DO says no location. The paragraph goes.
3. **Six decisions were recorded "for A10" and W5 did not take them into `docs/APP`:** the seven Help rows
   (help-info-parity), no address on the profile card (account-parity), category pills filter in place
   (catalog-filters), the headers and words (catalog-text), guest details remembered in secure store
   (cart-checkout-parity) and a guest's order held in memory only (orders-parity). `SOURCE.md` keeps a
   section for them, renamed "App decisions the snapshot does not describe yet", one line each with a link
   to its plan, and the guest details' privacy facts in full (what, where, how to clear). Folding them into
   the website's `docs/APP` is a later website change (W7), recorded in `docs/AUTOPILOT_STATE.md` with the
   website's `TESTING.md` line that still names `adb reverse`.
4. **`api-sync.mjs`** says "design project" on two more lines; both change, and the default path resolves from
   `root` as `shared-check.mjs` does.
5. **The tests:** `git diff --exit-code -- openapi src/api/schema.d.ts` after `api:sync`, not a clean status;
   "over 1 MB" means over 1 MiB (`find -size +1024k`; `02-home-full.png` is 1,000,499 bytes and stays, as
   before); the link check covers `docs/**/*.md` outside `docs/spec`.
6. **Section names in code comments.** `src/checkout/placeOrder.ts` cites NON_FUNCTIONAL "Timeouts and
   retries", which exists in neither snapshot. A scan of every quoted section name in `src/`, `app/`,
   `scripts/`, `maestro/` and `e2e/` (67) found two more: `src/api/contact.ts` (API_CONTRACT "Contact") and
   `src/navigation/incomingLink.ts` (BUSINESS_RULES "Notifications"). They become "Ordering needs the
   internet", "Endpoints the app uses" and "Push notifications". Comments only.
7. **The state file after the merge** needs a commit that the merge itself cannot hold. The A10 row stays
   BLOCKED (the file's legend) while the checks can't start; the next change (or a short state-only pull
   request) records the merge.

Approved with these changes.

## After the code review

An independent review of the whole diff confirmed the snapshot (every blob and mode against a fresh archive),
the pinned contract, every fact in `SOURCE.md` against the code (the Help rows, the profile card, the guest
details, the guest order, the catalog decisions, the vendored commits), `api-sync.mjs`, the links and anchors,
the renamed comment sections (all 69 quoted names resolve) and the commits. No blocker. Fixed:

1. `SOURCE.md` dated the move to `main` wrongly: the specification moved in W2 (13 December 2026); only this
   snapshot kept coming from the worktree until 28 December.
2. PR #40's title was misquoted; it now quotes "docs/APP as built".
3. The guest details are not sent "only with the order": the remembered city also goes with the price quote.
   Both go only to the website.
4. `0edb15e` had two labels; it is W4 in both places, with A3's vendored files named.
5. The refresh steps now use `rsync --delete`, so a file the source deletes goes here too (tried on a copy
   with a planted stale file: the result equals `docs/spec`).
6. This plan's item 7 now matches the state file's BLOCKED.
