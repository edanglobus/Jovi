# Shape: Edit job types and their prices (B112)

Source: product spec 8.5 (a trade pack is "loaded at signup, fully editable"; job types with
duration and price range are data per business, "config, not code"), F1 (job type chips fill a
price range), 8.6 table ("Business settings": owner only, key `business.manage`). Backlog row
B112: add, rename, change price, archive; jobs keep the old name and price. API and DB only.

| Method | Path                                | Access            | Errors                                                                        |
| ------ | ----------------------------------- | ----------------- | ----------------------------------------------------------------------------- |
| POST   | `/v1/job-types`                     | `business.manage` | 400 `validation_failed`, 403, 409 `job_type_name_taken`, 409 `job_types_full` |
| PATCH  | `/v1/job-types/{jobTypeId}`         | `business.manage` | 400 `validation_failed`, 403, 404 `not_found`, 409 `job_type_name_taken`      |
| POST   | `/v1/job-types/{jobTypeId}/archive` | `business.manage` | 400 `validation_failed`, 403, 404 `not_found`                                 |

- **Contract** (written in the spec phase in `packages/shared/src/contract/jobs.ts`, not yet in
  the `jobRoutes` list): `addJobType` (idempotent; body `businessId`, `name` 1-60 trimmed,
  `icon` one of `jobTypeIcons`, `durationMinutes` 5-1440, `priceMinCents`, `priceMaxCents`
  nullable 0..`MAX_QUOTED_PRICE_CENTS`, min <= max; answer 201 `{ jobType }`),
  `editJobType` (body `businessId` plus at least one of `name`, `priceMinCents`,
  `priceMaxCents`; answer 200 `{ jobType }`, whose `id` is new when jobs already use the type),
  `archiveJobType` (body `businessId`; answer 200 `{ archivedAt }`). `jobTypeIcons` in
  `packages/shared/src/trade-packs` (every icon a pack uses; a test keeps them in step)
- **Jobs keep the old name and price, by versions**: a job points at a job type row
  (`jobs.jobs.job_type_id`), and every reader (board, calendar, work view, ledger lines,
  analytics, notifications) joins that row. So a type row that any job (any status, deleted
  too) points at is never changed: a rename or price change archives it and adds a new row with
  the same key, icon, duration, fields, sort and pack, and the new values; the old row's
  `replaced_by` names the new one. A type no job uses is changed in place (same id)
- **Archived** = `deleted_at` set (the existing "not live" mark): `list_job_types`, `create_job`,
  `edit_job` (to another type) and `job_type_for_job` already leave it out. A job type row is
  never hard deleted: jobs point at it (foreign key), so business history stays
- **DB** (migration `20261215214000_edit_job_types.sql`; recheck the newest version on
  `origin/pre-develop` and open PRs before the build pushes):
  - `alter table jobs.job_types add column replaced_by uuid`, foreign key
    `(business_id, replaced_by)` to `jobs.job_types (business_id, id)`; listed in
    `audit.columns` (not personal). Unique live name: `create unique index ... on jobs.job_types
    (business_id, lower(btrim(name))) where deleted_at is null` (check no seeded pack has two
    names that clash first)
  - `jobs.add_job_type(business, name, icon, duration_minutes, price_min_cents, price_max_cents)`:
    answers `added {job_type}` | `name_taken` | `full` (`MAX_JOB_TYPES` = 200 live types).
    `key` is made from the name (lower case, other characters to `_`, a leading letter; `_2`,
    `_3`... when a live type has it), `sort` after the last, `trade_pack` null, `fields` `[]`
  - `jobs.edit_job_type(business, job_type, changes jsonb)` (keys `name`, `price_min_cents`,
    `price_max_cents`): locks the row; answers `edited {job_type}` | `not_found` (other
    business, archived, missing) | `name_taken` | `price_range_invalid` (min above max after the
    change). Same values: nothing written, same id
  - `jobs.archive_job_type(business, job_type)`: answers `archived {archived_at}` | `not_found`
    (other business, missing, or replaced by a newer version). Sending it again answers the same
    time and writes nothing
  - All three: security definer, `business.manage` checked live (42501 otherwise, same for
    another business), granted to `jovi_api` only; listed in `business_isolation.sql`
  - `jobs.title_seen_by_caller` again, without the job type's `deleted_at` filter: a
    notification about a job still shows its type's name after the type is archived or renamed
  - `jobs.edit_job` again, one change: the job's own current `job_type_id` passes even when that
    type is archived (only a new type must be live). New `jobs.job_type_for_edit(business, job,
    job_type)`: same as `job_type_for_job`, but also answers the job's own archived type. So an
    open job whose type was renamed can still have its custom fields edited
- **API**: use cases `add-job-type.ts`, `edit-job-type.ts`, `archive-job-type.ts` in the jobs
  module; repo `job-types.repo.ts` gains `add`, `edit`, `archive`; routes
  `job-types.routes.ts`. `edit-job.ts` reads fields with the new `jobTypeFieldsForEdit`.
  `name_taken` -> 409, `full` -> 409, `price_range_invalid` -> 400 path `priceMinCents`,
  `not_found` -> 404
- **No change** to `jobs.jobs` rows: old jobs keep their row, so their name and price range
  stay. Audit rows come from the existing trigger on `jobs.job_types`
