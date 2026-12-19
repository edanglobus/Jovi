# Acceptance: Background work queue in Postgres (B172)

Each line becomes one test with the same words. Tests are written before code.

## Queue table and functions (pgTAP, `supabase/tests/queue.sql`)

- [ ] Given an owner of business A, when `platform.enqueue` runs for A, then one `waiting` row with 0 tries and `run_at` now is saved
- [ ] Given a `run_at` in the future, when `platform.enqueue` runs, then the row keeps that `run_at` and `platform.claim_queue` does not answer it before then
- [ ] Given due waiting rows, when `platform.claim_queue` runs, then it answers them oldest `run_at` first, up to `max`, adds one try and moves `run_at` 10 minutes ahead
- [ ] Given a row claimed a moment ago, when `platform.claim_queue` runs again, then that row is not answered
- [ ] Given a claimed row, when `platform.queue_done` runs, then the row is `done` with `done_at` set and is never claimed again
- [ ] Given a claimed row with 3 tries, when `platform.queue_failed` runs, then the error is saved, it answers `waiting` and `run_at` is 2 minutes ahead
- [ ] Given a claimed row with 5 tries, when `platform.queue_failed` runs, then it answers `parked` and the row is never claimed again
- [ ] Given a waiting row with 5 tries whose lease ran out, when `platform.claim_queue` runs, then the row is `parked` with an error, answered once as `parked` and never claimed again
- [ ] Given a row already `done`, when a late `platform.queue_failed` runs, then it answers null and the row stays `done`
- [ ] Given a `parked` row, when `platform.queue_done` runs, then the row stays `parked`
- [ ] Given a payload over 1 KB or a kind with capitals or spaces, when `platform.enqueue` runs, then it is refused
- [ ] Given `platform.queue`, when `authenticated` or `jovi_api` selects, inserts or updates directly, then it is refused

## Enqueue in the caller's transaction (DB API, `platform/queue.db.test.ts`)

- [ ] Given an owner's change and an enqueue in one `asCaller` call, when the call commits, then the queue row is saved
- [ ] Given an owner's change and an enqueue in one `asCaller` call, when the call throws after the enqueue, then no queue row is saved

## Worker (module tests with fakes, `platform/queue.test.ts`)

- [ ] Given a due item with a handler for its kind, when the worker runs, then the handler gets the item and the row is marked done
- [ ] Given several due items, when the worker runs, then it claims one item at a time, each only after the one before it is marked, so no lease runs out while earlier items run
- [ ] Given more due items than the limit, when the worker runs, then it runs only `limit` items and leaves the rest for the next run
- [ ] Given a handler that throws, when the worker runs, then the row is marked failed with the error and the next item still runs
- [ ] Given an item whose kind has no handler, when the worker runs, then the row is marked failed with "no handler" and no other handler runs
- [ ] Given an item that fails for the 5th time, when `queue_failed` answers `parked`, then the error is reported once with id, kind and business id and no payload value
- [ ] Given a late failure on a row that is no longer waiting, when `queue_failed` answers null, then nothing is reported
- [ ] Given a handler that throws before the 5th try, when the worker runs, then it is logged as a warning and nothing is reported
- [ ] Given a claimed row answered as `parked` (its lease ran out after 5 tries), when the worker runs, then no handler runs, nothing is marked and it is reported once with id, kind and business id
- [ ] Given marking a row fails, when the worker runs, then it does not throw and the error is reported with the item's id and kind
- [ ] Given a claimed row that does not parse, when the worker runs, then the error is reported with the id and kind it has
- [ ] Given a handler error message with a phone number, when the row is marked failed, then the saved error has the number scrubbed
- [ ] Given the claim fails, when the worker runs, then it does not throw and the error is reported
- [ ] Given a run is still going, when the timer ticks again, then no second run starts; after stop no run starts

## Shared timer (`platform` helper test)

- [ ] Given the outbox deliverer and the queue worker, when their timers run, then both use the one timer helper and the outbox tests pass unchanged

## Permissions

- [ ] Given a caller who is not a member of business B, when `platform.enqueue` runs for B, then it is refused with 42501
- [ ] Given a member whose membership is disabled, when `platform.enqueue` runs for that business, then it is refused with 42501
- [ ] Given `anon` or `authenticated`, when they call `platform.enqueue`, `claim_queue`, `queue_done` or `queue_failed`, then it is refused
- [ ] Given queue rows of business A and B, when an owner of A reads `platform.queue`, then they see none (`business_isolation.sql`)

## Out of scope

- Any real kind or handler: exports (B173), storage cleanup (B174), monthly stats check (B177)
- Enqueue from an outbox listener or a handler (no caller; needs a system enqueue): add it with
  the first item that needs it
- Deleting old `done` rows (join B188's pg_cron cleanup), a screen or tool to re-run parked items
- A dedupe key per kind (handlers are idempotent; a nightly sweep that runs twice is safe)
- Cloud Run CPU and instance settings (B175)
- Scheduled sends (`reference/product-spec.md` 8: review request, stuck alerts, WhatsApp after
  60 s) move onto the queue in a later row; this slice only builds the queue
