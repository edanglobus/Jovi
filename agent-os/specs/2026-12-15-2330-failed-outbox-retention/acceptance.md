# Acceptance: Failed outbox rows and parked queue items, retention and re-run (B221)

Sources: backlog B221; B188 acceptance Out of scope (`specs/2026-12-15-1150-outbox-cleanup`);
B172 acceptance Out of scope (`specs/2026-12-15-1030-job-queue`); B76 shape; ADR 0018;
`standards/database/audit-and-delete.md`; product spec 8 (30 days). All lines are pgTAP in
`supabase/tests/outbox_retention.sql`, run as the database owner (the cron job and ops have no
app caller). "Last try" is `next_try_at` for an outbox row and `run_at` for a queue row (shape).
B188 tests in `supabase/tests/outbox_cleanup.sql` and `outbox.db.test.ts` stay unchanged and green.

## Retention

- [ ] Given `failed` outbox rows of business A and B whose last try was 31 days ago and 29 days ago, when `platform.clean_outbox_and_queue()` runs, then the 31-day rows are gone, the 29-day rows stay, and it answers `deleted_failed_events` 2
- [ ] Given `parked` queue rows of business A and B whose last try was 31 days ago and 29 days ago, when the cleanup runs, then the 31-day rows are gone, the 29-day rows stay, and it answers `deleted_parked_queue_items` 2
- [ ] Given those rows, when the cleanup runs, then it answers `failed_events` 2 and `parked_queue_items` 2 (only the rows that stay)
- [ ] Given a `waiting` outbox row and a `waiting` queue row whose last try was 60 days ago, when the cleanup runs, then they stay
- [ ] Given the cleanup just ran, when it runs again, then it answers `deleted_failed_events` 0 and `deleted_parked_queue_items` 0 and does not fail
- [ ] Given the migrations ran, when `cron.job` is read, then there is still exactly one job `clean-outbox-and-queue` with command `select platform.clean_outbox_and_queue()` on schedule `41 3 * * *`

## Re-run an outbox event

- [ ] Given a `failed` outbox row with 10 attempts, a last error and a last try 20 days ago, when `platform.rerun_event(id)` runs, then it answers true and the row is `waiting` with 0 attempts, `next_try_at` not after now and the same last error
- [ ] Given that re-run row, when `platform.claim_events(10)` runs, then it hands the row out
- [ ] Given a `delivered` outbox row and a `waiting` outbox row, when `platform.rerun_event` runs for each, then it answers false and neither row changes
- [ ] Given an id with no outbox row, when `platform.rerun_event` runs, then it answers false

## Re-run a queue item

- [ ] Given a `parked` queue row with 5 tries, a last error and a last try 20 days ago, when `platform.rerun_queue_item(id)` runs, then it answers true and the row is `waiting` with 0 tries, `run_at` not after now and the same last error
- [ ] Given that re-run row, when `platform.claim_queue(10)` runs, then it hands the row out as `waiting` with 1 try (not parked again)
- [ ] Given a `done` queue row and a `waiting` queue row, when `platform.rerun_queue_item` runs for each, then it answers false and neither row changes
- [ ] Given an id with no queue row, when `platform.rerun_queue_item` runs, then it answers false

## Permissions

- [ ] Given a signed-in user (owner or tech of the business), anon, `service_role` or the API role `jovi_api`, when they run `platform.rerun_event`, then it is refused (42501)
- [ ] Given a signed-in user (owner or tech of the business), anon, `service_role` or the API role `jovi_api`, when they run `platform.rerun_queue_item`, then it is refused (42501)
- [ ] Given a `failed` outbox row and a `parked` queue row in business A and the same in business B, when ops re-runs A's two rows, then B's rows stay `failed` and `parked`
- Unchanged: B188 tests cover that no app role runs `platform.clean_outbox_and_queue()`; B76 and B172 tests cover that no app role reads `platform.outbox` or `platform.queue`

## Out of scope

- Who else may re-run (needs-edan question): an owner seeing or re-running their business's
  failed background work in the app (a route, a screen, an action in `identity.permissions`).
  Today only ops re-runs, through the two functions
- Whether 30 days is the right time to keep failed and parked rows (needs-edan question;
  one interval in one function, easy to change)
- Sending the nightly count or a re-run to the error reporter or a person (ADR 0018: no outside
  calls from the database; B188 Out of scope)
- A script or CLI wrapper around the functions, re-run by name or kind in one call, an audit row
  for a re-run
- A `failed_at` / `parked_at` column, a per-business setting, other tables
