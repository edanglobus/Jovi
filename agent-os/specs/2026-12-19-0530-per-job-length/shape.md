# Shape: Per-job length (B143)

Today a job's length is its job type's `duration_minutes`, read live by the calendar block, the
overlap rule (`jobs.tech_busy_job_ids_at`: assign, reassign, accept lock B140, edit B204), free
techs (B23) and My schedule. Issue #133 (closed, coordinator default): next comes a per-job
length that starts from the job type and the owner can change on New job. Product spec F11 names
it: `jobs.estimated_duration` "default from `job_types`". Design N.1 (phone, approved
2026-12-18): Length chips under the job type, "Starts from the job type. The calendar, overlap
check and reminder use it."

## Scope of this PR

DB column + API create and edit + every reader of the length + the phone New job chips. The web
New job drawer chips and an owner job edit screen are separate rows (no client calls `editJob`
today).

## Routes (changed, no new route)

| Method | Path               | Access       | Change                                                                                   |
| ------ | ------------------ | ------------ | ---------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs`         | `job.create` | body `durationMinutes` (optional, 5 to 1440 whole minutes; left out = job type's length) |
| PATCH  | `/v1/jobs/{jobId}` | `job.create` | body `durationMinutes` (optional, same range); a field to change; can answer `tech_busy` |

- **Contract** (`packages/shared/src/contract/jobs.ts`, written in the spec phase, `pnpm contract`
  run): `jobLengthMinutesSchema` (`z.int().min(5).max(1440)`, the job type range), exported from
  `@jovi/shared`; `createJob` body and `jobEditFields` gain `durationMinutes`; `editJob`'s 409
  `tech_busy` text names the length
- **Left for test-writer** (would break the served answers now): `jobSchema` gains
  `durationMinutes: z.int()` ("Minutes; starts from the job type"), so createJob and editJob
  answer the saved length. Errors stay: out of range = 400 `validation_failed` path
  `durationMinutes`; `tech_busy` details path `busyJobIds` as in B204
- Calendar (`minutes`), My schedule (`minutes`) and free techs (`minutes`) keep their answer
  shape; only the source changes

## Database

One migration, `supabase/migrations/20261219190000_per_job_length.sql` (after every version on
`pre-develop` and in open PRs #403, #447, #448). Name the column `duration_minutes`, as on
`job_types` (F11 calls it `estimated_duration`; one word for one thing in code):

- `jobs.jobs.duration_minutes smallint`, backfilled from each job's job type, then `not null`
  and `check (duration_minutes between 5 and 1440)`. `audit.columns` row (not personal)
- `jobs.create_job` gets `duration_minutes integer default null` (drop and create, grants to
  `jovi_api` only, `business_isolation.sql` definer list): null takes the job type's length
- `jobs.job_answer` adds `duration_minutes`
- `jobs.edit_job`: `changes ? 'duration_minutes'` sets it; a changed `job_type_id` without it
  takes the new type's length; a changed length counts in the "nothing changed" check and as a
  window change for the overlap check (tech lock, `tech_busy` unless `allow_overlap`) and for
  the `job_changed` notice to the tech
- Readers switch from `t.duration_minutes` to the job's own: `jobs.tech_busy_job_ids_at` (the
  other jobs' end), `jobs.tech_busy_job_ids`, `jobs.calendar` (latest 20261219080000),
  `jobs.my_schedule`, `jobs.free_techs` (latest 20261218233200). Same signatures, `create or
  replace`, each copied from its latest version with only that change
- Reminder: `messaging.remind_scheduled_jobs` uses the start only (`remind_for`, B204); a length
  change never makes a second reminder. No change to the sweep
- Editing a job type's length (B112) no longer moves existing jobs: each job keeps its own
- Tables: `jobs.jobs` (new column)

## API (`apps/api/src/modules/jobs`)

Create and edit use cases and repos pass `durationMinutes` through; row schemas read
`duration_minutes`. Fakes keep a length per job (job type's when not given).

## Phone (`apps/mobile/src/features/new-job`, design N.1 `209:8351`)

- Draft gains `durationMinutes: number | null` (default null keeps older drafts; null = the
  job type's length). Picking another job type resets it to null
- "Length" chips under the job type: 1 h, 1 h 30 min, 2 h, 3 h, Other. The chip equal to the
  shown length is selected. Other opens a minutes field (5 to 1440); a length not on a chip
  shows on Other with `lengthText` (for example "Other · 45 min"). Helper text from the design
- createJob sends `durationMinutes` with the shown length; the overlap dialog
  (`overlapDialog`) uses it instead of the job type's

## Decisions (autopilot, small and reversible)

- **Stored on the job, copied at create** (F11 "default from job_types"): the calendar of past
  jobs no longer changes when a job type's length is edited
- **A new job type on edit resets the length** to that type's, unless a length is sent: the
  design says the length starts from the job type
- **Length change on a taken job checks overlap and notifies the tech**, like a time change
  (B204, F1 "edit after accept notifies the tech")
- **Range 5 to 1440 minutes**, the job type range; no new limits
