# Acceptance: Outbox and queue cleanup in pg_cron (B188)

Sources: backlog B188; B76 shape (`specs/2026-12-15-0450-event-outbox`); B172 acceptance Out of
scope (`specs/2026-12-15-1030-job-queue`); ADR 0018; `standards/database/audit-and-delete.md`.
"Cleanup", "Report" (answer lines), "Job" and "Permissions" are pgTAP in
`supabase/tests/outbox_cleanup.sql`, run as the owner (the cron job has no caller). The two
"warning" lines are a DB test in `apps/api/src/platform/outbox.db.test.ts` (`pnpm test:db`).

## Cleanup

- [ ] Given outbox rows of business A and B delivered 8 days ago and 6 days ago, when `platform.clean_outbox_and_queue()` runs, then the 8-day rows are gone, the 6-day rows stay, and it answers `deleted_events` 2
- [ ] Given queue rows of business A and B done 8 days ago and 6 days ago, when the cleanup runs, then the 8-day rows are gone, the 6-day rows stay, and it answers `deleted_queue_items` 2
- [ ] Given an outbox row `waiting` created 30 days ago, when the cleanup runs, then it stays
- [ ] Given a queue row `waiting` created 30 days ago, when the cleanup runs, then it stays
- [ ] Given an outbox row `failed` created 30 days ago, when the cleanup runs, then it stays
- [ ] Given a queue row `parked` created 30 days ago, when the cleanup runs, then it stays
- [ ] Given the cleanup just ran, when it runs again, then it deletes nothing, answers `deleted_events` 0 and `deleted_queue_items` 0 with the same `failed_events` 2 and `parked_queue_items` 1, and does not fail

## Report

- [ ] Given 2 `failed` outbox rows and 1 `parked` queue row, when the cleanup runs, then it answers `failed_events` 2 and `parked_queue_items` 1
- [ ] Given no `failed` or `parked` rows, when the cleanup runs, then it answers `failed_events` 0 and `parked_queue_items` 0
- [ ] Given 2 `failed` outbox rows and 1 `parked` queue row, when the cleanup runs, then it raises one warning with the two counts and no row id, event name, kind or payload value
- [ ] Given no `failed` or `parked` rows, when the cleanup runs, then it raises no warning

## Job

- [ ] Given the migrations ran, when `cron.job` is read, then exactly one job `clean-outbox-and-queue` runs `select platform.clean_outbox_and_queue()` on schedule `41 3 * * *`

## Permissions

- [ ] Given a signed-in user, anon, `service_role` or the API role `jovi_api`, when they run `platform.clean_outbox_and_queue()`, then it is refused (42501)
- Unchanged: B76 and B172 tests cover that no app role reads `platform.outbox` or `platform.queue`

## Out of scope

- Deleting or re-running `failed` outbox rows and `parked` queue items (needs a product
  decision: how long to keep them, who re-runs them; a later row)
- Sending the nightly count to the error reporter or a person (an outside call from the
  database; ADR 0018). Each failed or parked row is already reported live by the API
- Changing the 7-day life, or a per-business setting
- Storage file cleanup (B174) and other tables
