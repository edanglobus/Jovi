# Shape: Fix after settlement (B70)

## Scope

F12: "A closed settlement is locked (fixes are new correction moves)". B18 refused any correction
of a job whose entry is in a closed settlement (409 `job_settled`), and left the fix to B70. Now
the owner can correct a settled job's amount like any done job (F4: "An owner change creates a
new correction move and an audit log row"). The correction entry is new, so no settlement holds
it: it counts in the tech's open week (balance and lines) and the next "Close week" takes it. The
closed settlement itself never changes: same entries, same amount (F12 "An old settlement opens
read-only"; F5 "A ledger row cannot be edited or deleted").

## Routes

No route or contract change. `POST /v1/jobs/{jobId}/correct-amount` keeps its shape; a settled
job now answers 200 like any done job. The `job_settled` (409) error stays in the contract and in
`apps/api/src/modules/jobs` but the database no longer answers `settled`, so it is never sent
(see Out of scope: that folder belongs to other open PRs).

## Decisions (autopilot, small and reversible)

- **Database only.** A new migration replaces `jobs.correct_check` without the settled check
  (same function as `20261214070000_settlement.sql` otherwise). `jobs.correct_amount` already
  writes "new move minus every move of the job so far" (settled ones too), so the difference is
  right across a settlement with no other change
- **Keep the lock** `ledger.lock_tech_week` in `correct_check`: a correction and a "Close week"
  of the same tech still wait for each other, so the correction lands either before the close
  (and is settled by it) or after it (open week). Never half in
- **"Locks its jobs from change" (F5)** is read with F12: the settlement's entries and amount
  never change, and a closed job changes only by an owner correction that writes a new move.
  Glossary "Settlement" is updated to say so
- `ledger.job_is_settled` stays (no caller now; dropping a function is not additive and B71 may
  use it)
- No notice to the tech beyond the new line in their open week (notifications are not in F12)

## Touches

`supabase/migrations` (new `20261215045000_settled_fix.sql`), `supabase/tests/settlement.sql`
(the B18 "answer is settled" test becomes the B70 behavior), `supabase/tests/settled_fix.sql`
(new), `agent-os/product/glossary.md`; no table change, function `jobs.correct_check` replaced;
writes `ledger.entries` (correction rows) and `jobs.jobs` (amount and shares) through the existing
correction path.

## Out of scope

- Dropping the dead `job_settled` branch from `apps/api/src/modules/jobs` (use case, repo, route,
  tests) and the contract error from `correctJobAmount`: a small follow-up once the open PRs that
  own `apps/api/src/modules/jobs` merge. A DB-backed API test (`*.db.test.ts`) for a settled job
  goes with it, as it lives next to the jobs route
- Changing or undoing a closed settlement; moving a fix into the old week
- Tech asking for a fix (B69); screens (B19 already shows the correction line); export (B71)
