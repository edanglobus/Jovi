# Acceptance: queue items check the requester's right again before they run (B225)

Each line becomes one test with the same words. Tests are written before code.

## Requester saved (pgTAP, `supabase/tests/queue_requester_check.sql`)

- [ ] Given the migration ran, when `platform.queue` is read, then `requested_by` references `identity.users (id)` on delete restrict and may be null
- [ ] Given an owner of business A, when `platform.enqueue` runs for A with kind `exports.build`, then the row's `requested_by` is the owner's user id

## Re-check at claim (pgTAP, `supabase/tests/queue_requester_check.sql`)

- [ ] Given a due row whose requester still holds the kind's action, when `platform.claim_queue` runs, then it is answered with one more try
- [ ] Given a due row whose requester's role no longer holds the kind's action, when `platform.claim_queue` runs, then it is not answered, the row is `dropped` with `done_at` set and an error, and it is never claimed again
- [ ] Given a due row whose requester's membership was disabled, when `platform.claim_queue` runs, then the row is `dropped` and not answered
- [ ] Given a due row whose kind has no row in `platform.queue_kinds` any more, when `platform.claim_queue` runs, then the row is `dropped` and not answered
- [ ] Given a due row with 5 tries whose requester no longer holds the kind's action, when `platform.claim_queue` runs, then the row is `dropped`, not `parked`
- [ ] Given a due row with no requester (inserted by SQL as the owner), when `platform.claim_queue` runs, then it is answered as before
- [ ] Given a `dropped` row, when `platform.queue_done` or `platform.queue_failed` runs, then the row stays `dropped`
- [ ] Given a `dropped` row whose `done_at` is more than 7 days old, when `platform.clean_outbox_and_queue` runs, then it is deleted and a newer `dropped` row stays
- [ ] Given `platform.person_can`, when its grants are checked, then `anon`, `authenticated`, `service_role` and `jovi_api` cannot run it

## End to end (DB API, `platform/queue.db.test.ts`)

- [ ] Given an owner's enqueue of a kind and the owner's role loses the kind's action before the worker runs, when the worker runs, then the handler does not run and the row is `dropped`

## Permissions

- [ ] Given a person who is in business A and business B and whose role in A no longer holds the kind's action, when an item they asked for in A is claimed, then it is `dropped` even though their role in B holds the action
- [ ] Given `platform.can` now calls `platform.person_can`, when the existing `can()`, RLS and queue tests run, then they pass unchanged

## Out of scope

- A `run_at` cap (the re-check covers every delay; a cap would need a product number)
- Giving handlers the requester (`item.requestedBy`): B173 adds it when it sends the export to them
- Telling the requester their item was dropped (no product rule; they lost the right)
- A foreign key from `platform.queue.kind` to `platform.queue_kinds` (B224 out of scope)
- Changes to the worker, lease, backoff, tries, time limit or payload checks
