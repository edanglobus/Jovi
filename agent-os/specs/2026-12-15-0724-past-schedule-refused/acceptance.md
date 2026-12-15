# Acceptance: Create job refuses a past scheduled time (B160)

Source: `reference/product-spec.md` F1 ("when (Now default, or date/time)", "time in UTC shown in
business time zone") and its rule that business logic lives in the API, `reference/v0-acceptance.md`
F1 ("a missing field is marked in place"), and the B81 AI review (server check missing). The grace
is `SCHEDULED_AT_GRACE_MINUTES` = 5, against the database clock.

## Database (`supabase/tests/create_job.sql`)

- [ ] Given a new job id with `scheduledAt` 6 minutes ago, when `jobs.create_job` runs, then it answers outcome `scheduled_in_past` and no job is saved
- [ ] Given a new job id with `scheduledAt` 4 minutes ago, when `jobs.create_job` runs, then the job is created with that time (inside the grace)
- [ ] Given a new job id with `scheduledAt` tomorrow, or none (Now), when `jobs.create_job` runs, then the job is created
- [ ] Given a job already saved by the caller with id X, when the same id X is sent again with `scheduledAt` 6 minutes ago, then it answers `existing` with the saved job, not `scheduled_in_past`
- [ ] Given a job id saved by someone else, when it is sent with `scheduledAt` 6 minutes ago, then it still answers `id_taken`

## API (`create-job.test.ts`, `jobs.routes.test.ts`)

- [ ] Given the repo answers `scheduled_in_past`, when `createJob` runs, then it answers `invalid` with the problem path `scheduledAt` and message "Pick a time later than now"
- [ ] Given a body with `scheduledAt` more than 5 minutes ago, when `POST /v1/jobs` is called, then it answers 400 `validation_failed` with `details` `[{ path: "scheduledAt", message: "Pick a time later than now" }]`
- [ ] Given a retry of a saved job whose `scheduledAt` has passed, when `POST /v1/jobs` is sent with the same id and body, then it answers 201 with the saved job (`jobs.routes.db.test.ts`)

## Permissions

- [ ] Given a person without `job.create` in the business, when they send a past `scheduledAt`, then they get 403 `permission_denied` (access is checked before the time; unchanged)
- [ ] Given owner A, when they send a past `scheduledAt` for business B, then they get 404 `not_found` (unchanged)

## Out of scope

See `shape.md`: app changes, a far-future limit, job edit (B85), old jobs.
