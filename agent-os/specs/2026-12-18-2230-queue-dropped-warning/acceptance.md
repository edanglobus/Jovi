# Acceptance: Dropped queue items in the nightly cleanup warning (B248)

Sources: backlog B248 (from #347, B225); B225 shape and learnings; B221 and B188 acceptance.
pgTAP lines are in `supabase/tests/queue_dropped_warning.sql`, run as the database owner (the
cron job has no app caller). Warning lines are in `apps/api/src/platform/outbox.db.test.ts`
(pgTAP can't see warnings).

## Count

- [ ] Given `dropped` queue rows of business A and B whose `done_at` was 8 days ago and 6 days ago, when `platform.clean_outbox_and_queue()` runs, then the 8-day rows are gone, the 6-day rows stay, and it answers `dropped_queue_items` 2 (only the rows that stay)
- [ ] Given no `dropped` queue rows, when the cleanup runs, then it answers `dropped_queue_items` 0
- [ ] Given `waiting`, `done` and `parked` queue rows and no `dropped` ones, when the cleanup runs, then `dropped_queue_items` is 0 (other states are not counted as dropped)
- [ ] Given the cleanup runs, when its answer is read, then it still has the keys `deleted_events`, `failed_events`, `deleted_queue_items`, `parked_queue_items`, `deleted_failed_events`, `deleted_parked_queue_items`, plus `dropped_queue_items`
- [ ] Given the migrations ran, when `cron.job` is read, then there is still exactly one job `clean-outbox-and-queue` with command `select platform.clean_outbox_and_queue()` on schedule `41 3 * * *`

## Warning

- [ ] Given 2 `failed` outbox rows, 1 `parked` queue row and no `dropped` rows, when the cleanup runs, then it raises one warning `outbox cleanup: 2 failed events, 1 parked queue items, 0 dropped queue items` with no row id, event name, kind or payload value
- [ ] Given 1 `dropped` queue row of today and no `failed` or `parked` rows, when the cleanup runs, then it raises one warning `outbox cleanup: 0 failed events, 0 parked queue items, 1 dropped queue items` with no row id, business id, requester id, kind, payload value or error text
- [ ] Given no `failed`, `parked` or `dropped` rows, when the cleanup runs, then it raises no warning

## Permissions

- [ ] Given a signed-in user (owner or tech of the business), anon, `service_role` or the API role `jovi_api`, when they run `platform.clean_outbox_and_queue()`, then it is refused (42501)
- Unchanged: B172 and B76 tests cover that no app role reads `platform.queue` or `platform.outbox`; the count is across all businesses and goes only to the owner's log

## Out of scope

- Re-running a dropped row (it is final, B225), or telling the requester (B225 Out of scope)
- Sending the warning to the error reporter or a person (ADR 0018, B188 and B221 Out of scope)
- Counting dropped rows per business, per kind or per reason
- Changing how long dropped rows stay (7 days, B225)
