# A12: the run's final state, and the owner's steps after W8

## Why

W8 (website PR #44, `061069b`) moved the website's local Supabase stack to 26420–26429. The owner's own
`.env.local` in the website repository was not edited, so `npm run dev` and `npm run admin:create` there
keep the old address until the owner changes it. `docs/AUTOPILOT_STATE.md` still shows A11 in progress and W8
to do, and its "Next action" names W8. The website also has ten open Dependabot pull requests that this run
left alone.

## Change

1. **`docs/AUTOPILOT_STATE.md`**: A11 MERGED #20 `147f96c`; W8 MERGED #44 `061069b` with its Deploy result;
   A12 MERGED #21 (this pull request; the file is on `main` only once it is merged). A note on W8: the
   ports, the CI check that replaced the reservation, the full suite on the pull request. "Next action": the
   run is finished; what is left is the owner's (`docs/YOU_MUST_DO.md`).
2. **`docs/YOU_MUST_DO.md`** section 3, "The website's own loose ends":
   - the website's `.env.local`: `SUPABASE_URL` to `http://127.0.0.1:26421`; a database tool to 26422; on
     this computer the stack already runs on the new ports (`supabase stop`, `supabase start` elsewhere);
   - the open Dependabot pull requests (#6–#9, #16–#20, #38; nine are major versions): one at a time,
     each with its CI and the full suite (`run-e2e`).

## Tests

`npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run shared:check`;
links and anchors (the scratchpad `linkcheck.mjs`); the PR numbers and commits checked with `gh`.

## Review (28 December 2026)

The change is documentation only, so one independent read-only review covered the plan and the diff. It
confirmed every number (#20 `147f96c`, #44 `061069b`, Deploy run 52287966618 green with its full suite, the
quoted line in the PR's three jobs), the ports and files of W8, that the owner's `.env.local` still names the
old address, and that the Dependabot list is exactly the open ones. No blocker. Fixed:

1. Nine of the ten Dependabot pull requests are major versions (all but #38); all nine are named.
2. #17, #18 and #20 conflict with `main` after W8: the step says to ask Dependabot to rebase one that does.
3. AUTOPILOT_STATE: two notes put in the past tense; the A12 row names its pull request.
4. YOU_MUST_DO: another computer pulls `main` before restarting the stack.
5. This plan: the link checker is the scratchpad's.

Run: `npm run lint && npm run format:check && npm run typecheck && npm test && npm run api:check && npm run
shared:check` pass (Jest 86 suites, 927 tests; 60 vendored files match); 58 links and anchors resolve.
