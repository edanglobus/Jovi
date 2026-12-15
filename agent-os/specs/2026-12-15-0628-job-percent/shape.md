# Shape: Job percent, the owner's split percent on one job (B65)

## Scope

The owner sets a split percent on one open job (`team.manage`). The close uses it before the
tech's percent and the business default (`pickSplitPercent` already has the order; close passes
no job percent today). `null` clears it. A closed job keeps the percent it closed with. Traces to
product-spec F4 ("overridable per tech or per job"), 8.6 ("Manage techs and split percents":
owner only), V0 acceptance F4 (order, whole numbers 0-100). API and database only.

## Route

| Method | Path                       | Access        | Errors                                                                                                              |
| ------ | -------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------- |
| PUT    | `/v1/jobs/{jobId}/percent` | `team.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change`, 503 `database_busy` |

- `setJobPercent` body: `businessId`, `jobPercent` (whole number 0-100, or `null` to follow the
  tech's percent or the business default; the field is required). Answers 200
  `{ percent: jobPercentSchema }` = `businessId`, `jobId`, `jobPercent`
- PUT: the job's split setting is one small doc, replaced whole; same value again is 200 with no
  update. No `Idempotency-Key`: no money moves now
- Contract written in `packages/shared/src/contract/jobs.ts` and exported, not in `jobRoutes`
  until the handler exists (drift test)

## Decisions (derived, small and reversible)

- **Who**: `team.manage`, the 8.6 row "Manage techs and split percents" (owner only). Not
  `job.assign` or `job.close`: a dispatcher (V2) or the tech must not change the split
- **When**: any open status (new, offered, accepted, on the way, arrived), with or without a tech.
  Done or canceled: 409 `illegal_status_change` (only B17 and B69 change a closed job, as B110 says)
- **Race with close**: the set function locks the job row (`for update`) like `jobs.close_check`,
  so a set either commits before the close reads the job (close uses it) or waits and then sees
  `done` (409). The close reads `job_percent` with the job locked
- **Clear**: `null` goes back to the tech's percent, else the default (glossary "Split")
- **Correction after close**: unchanged code. `correct-amount.ts` splits with the saved
  `jobs.jobs.tech_percent`, which is the percent close picked, so a job closed at its job percent
  keeps it. `job_percent` stays on the row as the owner's setting; `tech_percent` stays "the percent
  this close used"
- **Close preview** (B90) uses the job percent too, by the same rule, so the tech sees the split
  close will write
- **Audit**: `jobs.jobs` already has the `audit.capture_change` trigger; add
  `('jobs.jobs', 'job_percent', false)` to `audit.columns` so old and new show unmasked
- **Checks twice**: contract `z.int().min(0).max(100).nullable()` and the database column check
  plus the function's `invalid_percent` outcome (mapped to 400)

## Database (new migration, timestamp >= 20261215070000)

- `alter table jobs.jobs add column job_percent smallint check (job_percent between 0 and 100)`
  (null by default, every existing job follows the tech and default as now)
- `jobs.set_job_percent(business uuid, job uuid, percent smallint)` security definer, granted
  only to `jovi_api` (ADR 0014), listed in `business_isolation.sql`. Checks
  `platform.can(business, 'team.manage')`, locks the live job, answers `{outcome}`:
  `changed {business_id, job_id, job_percent}` | `not_found` | `illegal` | `invalid_percent`.
  Skips the update when the value is the same (no audit row)
- `create or replace jobs.close_view` and `jobs.close_peek` to also answer `job_percent` from the
  job row. `identity.split_percents` is not changed (identity owns it)
- Not touched: `jobs.job_events`, the customer erase functions (B64), identity tables

## API

- `apps/api/src/modules/jobs`: `CloseView` gets `jobPercent`; `close-job.ts` passes
  `job: view.jobPercent` to `pickSplitPercent`; `job-close.repo.ts` reads `job_percent`; new use
  case `set-job-percent.ts`, repo `job-percent.repo.ts`, routes `job-percent.routes.ts`, wired in
  `jobs/index.ts` and the jobs routes (the module's own deps, so `app.ts` and `server.ts` stay
  unchanged)
- `apps/api/src/modules/ledger`: `preview-close.ts` and `close-preview.repo.ts` read and pass
  `job_percent`. `split.ts` is unchanged

## Touches

`apps/api/src/modules/jobs`, `apps/api/src/modules/ledger`,
`packages/shared/src/contract/jobs.ts`, `packages/shared/src/index.ts`, `apps/api/openapi.yaml`,
`supabase/migrations` (new), `supabase/tests` (`job_percent.sql` new, `business_isolation.sql`),
`agent-os/standards/testing/permission-matrix.md`; tables: `jobs.jobs` (new column
`job_percent`), `audit.columns` (one row); functions: `jobs.set_job_percent` (new),
`jobs.close_view`, `jobs.close_peek` (replaced, answer `job_percent` too)

## Out of scope

- See `acceptance.md`. Follow-up row: "Job percent screens: owner sets and sees a job's percent on
  the web job detail and the phone owner job screen, and at create (needs design)"
