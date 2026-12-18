# Shape: drop the dead job_settled answer (B162)

## Scope

Follow-up of B70 (`specs/2026-12-15-0450-settled-fix`, its Out of scope and reviews). Since
migration `20261215045000_settled_fix` `jobs.correct_check` never answers `settled`, so the
`job_settled` (409) branch in `apps/api/src/modules/jobs` and in the contract is dead code, and
`ledger.job_is_settled` has no caller. This item removes both and adds the DB-backed API test
B70 left out: the owner corrects a settled job through `POST /v1/jobs/{jobId}/correct-amount`
(F12 "fixes are new correction moves"; F4 "An owner change creates a new correction move").
No behavior change for callers: a settled job already answers 200.

## Routes

`POST /v1/jobs/{jobId}/correct-amount` (`correctJobAmount`, access
`job.change_amount_after_close`): same path, input and answer. Errors drop `409 job_settled`;
left: 404 `not_found`, 409 `illegal_status_change` (plus the common ones). `closeSettlement`'s
summary loses "and those jobs are locked" (wrong since B70). Both are contract edits in
`packages/shared/src/contract/` with `pnpm contract`, done in the build step as the green for
the red contract test (writing them now would leave nothing red). No client reads `job_settled`
(checked: `apps/mobile`, `apps/web`).

## Decisions (autopilot, small and reversible)

- **API**: remove `"settled"` from the jobs port outcome (`application/ports.ts`), the repo's zod
  answers and `Refused` (`adapters/db/job-correct.repo.ts`), `"job_settled"` from the use case
  (`application/correct-amount.ts`) and the route mapping (`adapters/http/job-correct.routes.ts`).
  Their unit tests for `settled` are replaced, not skipped: the DB test below covers the real path
- **DB test**: new `apps/api/src/modules/jobs/adapters/http/job-correct.routes.db.test.ts`
  (`startTestDb`, like `job-close.routes.db.test.ts`): real routes for close job, close week,
  correct amount, balances and the settlement
- **Drop `ledger.job_is_settled(uuid)`**: new migration `20261215183000_drop_job_is_settled.sql`,
  `drop function if exists ledger.job_is_settled(uuid)`. Safe in any deploy order: no function
  or API code calls it since `20261215045000`, and no role but the owner could run it (grants
  revoked in `20261214070000`). B71 (done) did not use it. The PR notes the DROP (migrations
  standard)
- `supabase/tests/settlement.sql` grant check stops naming the dropped function (a cast of a
  missing function errors); `supabase/tests/settled_fix.sql` adds a check that it is gone

## Touches

`apps/api/src/modules/jobs` (correct use case, port, repo, route, tests, new db test),
`packages/shared/src/contract` (`jobs.ts`, `ledger.ts` summary, `ledger.test.ts`),
`apps/api/openapi.yaml` (regenerated), `supabase/migrations` (new
`20261215183000_drop_job_is_settled.sql`), `supabase/tests` (`settlement.sql`, `settled_fix.sql`).
No table change; function `ledger.job_is_settled` dropped.

## Out of scope

- Any change to correction or settlement behavior (B70 owns it); the B18 spec's history lines
- Tech fix requests (B69), phone settle-ups (B194)
