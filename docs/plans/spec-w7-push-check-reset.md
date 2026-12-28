# A11: the snapshot after W7, `push:check` leaves the stack at its seed, the state after the repositories went public

## Why

1. **The snapshot.** W7 (website PR #43, merge commit `e10af93`, deployed) wrote into `docs/APP` the six app
   decisions that `docs/spec/SOURCE.md` listed as "App decisions the snapshot does not describe yet". A new
   snapshot makes that list unnecessary.
2. **`push:check` leaves its orders behind.** It places a customer's and a guest's order on the test stack,
   moves them through every event and ends without a reset. `npm run e2e:api` resets the stack at its end
   (`e2e/live/teardown.js`); `push:check` doesn't. During W7 the website's pgTAP suite then failed two
   assertions that expect only the seeded orders ("older orders have none", "older orders count no
   attempts"), until the local database was reset by hand. A local check should leave the stack as it found
   the seed.
3. **The owner's steps and the state.** Since the repositories went public, the website's `Dependency review`
   runs its lockfile check with a warning until the owner turns on the dependency graph (W7). The website's
   `main` has no branch rules today (`gh api repos/ahtasham067/bdh/rules/branches/main` answers `[]`). Also, the
   full end-to-end suite once failed on a port the runner held before the reservation step (W7's plan), so the
   website's next change (W8) moves the stack's ports out of Linux's ephemeral range.

## Change

1. **`docs/spec`**: `git -C ../bdh archive e10af93 docs/APP`, the refresh steps in `SOURCE.md` (rsync
   `--delete`, the same 8 files left out). 9 text files change; `openapi.yaml` and `design/` don't.
   `SOURCE.md`: source commit `e10af93` (W7, PR #43), taken 28 December 2026; the "App decisions" section goes
   (W7 wrote them into the source).
2. **`scripts/push-check.mjs`**: after the checks, whatever their result (a `finally`), the stack goes back to
   its seed with the control server's `POST /reset` (body `{}`, as `e2e/live/teardown.js`), and only when the
   API and the control server are on this computer (`127.0.0.1` or `localhost`) and `/api/health` answers as
   the store ("Stationery Store API"). The run prints one line saying the stack was reset, or why it wasn't. A
   failed reset is one more failure of the run (the stack would be left dirty). The courier-cities cleanup it
   already does becomes redundant after a reset but stays for a non-local stack.
3. **README**: the `push:check` rows say it resets the stack at its end (local data made there is emptied, as
   `e2e:api` already says for itself).
4. **`docs/YOU_MUST_DO.md`** step 0: turn on the website repository's dependency graph (and Dependabot alerts,
   secret scanning, push protection), as the website's `docs/CI.md` "Code security" lists; add the branch
   rules `docs/CI.md` lists (the required checks), since `main` has none. Names only.
5. **`docs/AUTOPILOT_STATE.md`**: A10 MERGED #19 `a783215`; W7 MERGED #43 `e10af93` (Deploy green); A11 this
   change; W8 TODO (the stack's ports outside the ephemeral range).

## Tests

- `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`.
- The snapshot: `diff -r` against a fresh archive of `e10af93` minus the 8 files; nothing over 1 MiB.
- `push:check` against the local stack (`supabase start`, `PARITY_NEXT_PORT=3100 npm run parity:serve`):
  passes, prints the reset line; afterwards the website's `supabase test db` passes with no reset by hand
  (the two assertions that failed in W7). With `PUSH_CHECK_CONTROL` pointing at a non-local address, no reset
  is sent (checked by reading the printed line, with the API on a closed port so nothing else runs).
- `npm run e2e:api` still passes.
- Links and anchors (the scratchpad `linkcheck.mjs`), gitleaks.

## Plan review (28 December 2026)

An independent read-only review confirmed the snapshot (identical to a fresh archive of `e10af93` minus the 8
files; the contract unchanged), that W7's text covers all six decisions (so the section can go), and the reset
design: `/reset` empties every public table, reloads the seed, re-seeds the Auth users and clears the mocks;
placed after every check has read its data, it can't change a result. No blocker. What changes:

1. **The non-local test**: `push:check` exits before its `try` when the API doesn't answer, so the test keeps
   the stack up and points `PUSH_CHECK_CONTROL` at `127.0.0.2`, which isn't one of the guard's names (and the
   control server listens on `127.0.0.1` only); then a reset by hand.
2. **README "Check M5"**: the reset also clears the phone's push registration, its login and the cities given
   by hand for M3, so step 1 says to run `push:check` first and give the cities again.
3. **`docs/YOU_MUST_DO.md`**: bdh-app is in the same state as the website (no ruleset, secret scanning, push
   protection or dependency graph). Both repositories get their settings: Code security (including Dependabot
   security updates; the website's CodeQL default setup stays off), and a ruleset (the website's five checks
   of `docs/CICD.md` 3.12, not "Full end-to-end tests"; the app's `checks`).
4. **`docs/AUTOPILOT_STATE.md`**: the W7 note and "Next action" are rewritten, not only the rows.
5. Smaller: `SOURCE.md`'s "How" row names `e10af93` too; a skipped reset (not this computer, or the health
   answer isn't the store's) prints its reason and isn't a failure, only a failed `/reset` is; the loopback
   check is the real guard, since production's `/api/health` answers the same words.

Approved with these changes.

## Run

- `npm run push:check` on the local stack: passed, the last row "the stack back to its seed (POST /reset)";
  then the website's `supabase test db`, with no reset by hand: 46 files, 587 tests, PASS (in W7 two of them
  failed after a `push:check` run that didn't reset).
- `PUSH_CHECK_CONTROL=http://127.0.0.2:4012 npm run push:check`: fails as it must (the control server isn't
  there) and prints "the stack was not reset: the API or the control server is not on this computer"; the
  stack was then reset by hand.
- `npm run e2e:api`: 5 suites, 26 tests, passed.

## After the code review

An independent review of the whole diff confirmed the reset's placement and guard, the control server's
`/reset` (POST, `{"reset":true}` or 500 `{error}`; `courier_cities` truncated too), the snapshot, every GitHub
claim (both repositories: every security setting off, no ruleset, no branch protection, dependency graph off)
and the check names. No blocker. Fixed:

1. `AUTOPILOT_STATE.md` said both of W7's failed checks were fixed in its pull request: the e2e one passed on a
   re-run, and W8 fixes it.
2. A malformed address made `new URL` throw inside the `finally`, so the rows and the summary were never
   printed. The guard catches it now. Tried: `PUSH_CHECK_CONTROL='http://[bad'` fails the run, prints the rows,
   "the stack was not reset" and "Push check: 1 failed."
3. A failed reset shows the control server's answer, not only its status.
4. `YOU_MUST_DO.md` step 0 no longer calls every setting free only on a public repository, and names the other
   rules of `docs/CICD.md` 3.12.

After the fixes, `npm run push:check` passed again on the local stack, ending with the reset.
