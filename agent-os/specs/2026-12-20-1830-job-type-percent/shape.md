# Shape: Tech percent per job type (B298)

Source: Edan's decision on issue #485 (closed 2026-12-20): "Each job type gets a default tech
percent. Order: the job's own percent, then job type percent, then tech percent, then business
default. Show to techs: stays out for now." Answers product-spec section 10 ("Is the percent fixed
per tech or per job type?"). Rest traces to V0 acceptance F4 (order, whole percents 0-100,
rounding toward zero, loss shared by the percent) and product-spec 8.6 ("Manage techs and split
percents": owner only, `team.manage`). Builds on B65 (job percent), B110 (split percents), B112
(job type versions), B187 (percent preview). API and database only.

## Routes

| Method | Path                                | Access        | Errors                                        |
| ------ | ----------------------------------- | ------------- | --------------------------------------------- |
| GET    | `/v1/job-types/percents`            | `team.manage` | 400 `validation_failed`, 403, 404 `not_found` |
| PUT    | `/v1/job-types/{jobTypeId}/percent` | `team.manage` | 400 `validation_failed`, 403, 404 `not_found` |

- **Contract** (written in the spec phase in `packages/shared/src/contract/jobs.ts`, exported, not
  yet in `jobRoutes`): `jobTypePercentSchema` = `jobTypeId`, `name`, `techPercent` (whole 0-100
  or null). `listJobTypePercents` (query `businessId`; answer 200 `{ percents }`, live job types in
  `listJobTypes` order, at most `MAX_JOB_TYPES`, unpaged like `listJobTypes`; `revalidate:
  "private, no-cache"`, so a percent just set is never served from a cache). `setJobTypePercent`
  (body `businessId`, `techPercent` required, null clears; answer 200 `{ percent }`). PUT: one
  small setting, replaced whole, same value again answers the same and writes nothing. No
  `Idempotency-Key`: no money moves now
- Text of `setJobPercent`, `jobPercentSchema`, `jobPercentPreviewSchema.followPercent` and the job
  detail `jobPercent` now name the job type step (in `openapi.yaml` already)

## Decisions (small, reversible, autopilot)

- **Separate routes, not `editJobType`**: `editJobType` is `business.manage` and makes a new
  version when jobs use the type; a percent is a split setting (`team.manage`, like
  `setJobPercent` and `setMemberPercent`) and never shows on a job, so it needs no version
- **Never in `listJobTypes`**: every member (techs too) reads that list; split percents are owner
  only (8.6). The percent has its own owner read, like `getBusinessSplit`
- **Same id**: setting the percent changes the row in place, even when jobs use the type
- **Versions**: a rename or price change that makes a new version copies the percent to it. The
  close reads the percent of the newest version of the job's type (`replaced_by` followed to the
  end), so a percent set after a rename counts for open jobs made before it. An archived type
  (no newer version) keeps its percent for its open jobs
- **Read at close, never stamped on the job**: an open job follows the type's percent as it is
  when the job closes; `editJob` to another type follows that type. A closed job keeps the
  percent it closed with (`jobs.jobs.tech_percent`), so settlements, tech pay, balances and amount
  corrections don't change
- **0 counts**: a type percent of 0 is a percent (tech gets nothing), only null falls through
- **Audit**: the existing trigger on `jobs.job_types` logs the change; new column listed in
  `audit.columns` (not personal)

## DB (migration `20261220190000_job_type_percent.sql`)

Recheck the newest version on `origin/pre-develop` and open PRs before the build pushes (must sort
after `20261220180100`).

- `alter table jobs.job_types add column tech_percent smallint check (tech_percent between 0 and
  100)`; `audit.columns` row `('jobs.job_types', 'tech_percent', false)`
- Column grants: `revoke select on jobs.job_types from authenticated`, then `grant select` on
  every old column (as `20261219210000_password_login.sql` does for `identity.users`). Members
  keep reading job types with their token (policy `job_types_read`), but no token reads
  `tech_percent`, owner's included: only the definer functions do. The apps read job types only
  through the API. `business_isolation.sql` names `jobs.job_types.tech_percent` as an owner-only
  column
- `jobs.job_type_percent(business, job_type) returns smallint`: the percent of the newest version
  (recursive on `replaced_by`, same business, at most 50 steps as a cycle guard). Definer helper for the functions below; execute
  revoked from everyone, granted to no one
- `jobs.set_job_type_percent(business, job_type, percent smallint)`: `team.manage` checked live
  (42501 otherwise, also for another business); locks the row; answers `changed {job_type_id,
  name, tech_percent}` | `not_found` (missing, other business, archived, or replaced by a newer
  version) | `invalid_percent` (not 0-100, like `jobs.set_job_percent`). Same value: no update
- `jobs.job_type_percents(business)`: `team.manage` live; live types (`deleted_at is null`) in the
  same order as `list_job_types`; answers `[{job_type_id, name, tech_percent}]`
- `jobs.edit_job_type` again (from `20261215214000_edit_job_types.sql`): the new version gets the
  old row's `tech_percent`
- `jobs.close_view`, `jobs.close_peek` (from `20261215073000_job_percent.sql`) and
  `jobs.job_percent_peek` (from `20261219163000_job_percent_preview.sql`) again: also answer
  `job_type_percent` = `jobs.job_type_percent(business, job.job_type_id)`
- New functions: security definer, `search_path = ''`, granted to `jovi_api` only; lines in
  `supabase/tests/business_isolation.sql`. pgTAP in `supabase/tests/job_type_percent.sql`

## API

- `ledger/domain/split.ts`: `pickSplitPercent({ job?, jobType?, tech?, business })` answers
  job ?? jobType ?? tech ?? business. Exported through `ledger/index.ts` as now
- `close-job.ts`, `ledger/application/preview-close.ts`, `preview-job-percent.ts` pass the job
  type percent; `CloseView`, the close preview view and `JobPercentPeek` gain `jobTypePercent`
  (`job-close.repo.ts`, `close-preview.repo.ts`, `job-percent-preview.repo.ts` parse
  `job_type_percent`)
- Jobs module: `application/list-job-type-percents.ts`, `application/set-job-type-percent.ts`;
  `JobTypesRepo` (`adapters/db/job-types.repo.ts`) gains `percents` and `setPercent`; routes in
  `adapters/http/job-types.routes.ts`. `not_found` -> 404; 42501 -> as the other `team.manage`
  routes
