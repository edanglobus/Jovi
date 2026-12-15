# Acceptance: queue kind and action kept together in SQL (B224)

Each line becomes one test with the same words. Tests are written before code.

## Kind catalog (pgTAP, `supabase/tests/queue.sql`)

- [ ] Given the migration ran, when `platform.queue_kinds` is read, then it has a `kind` primary key and an `action` that references `identity.permissions (key)`
- [ ] Given a kind name with capitals or spaces, when it is inserted into `platform.queue_kinds`, then it is refused with 23514
- [ ] Given an action that is not in `identity.permissions`, when a kind row with it is inserted, then it is refused with 23503
- [ ] Given `anon`, `authenticated` or `jovi_api`, when they select from `platform.queue_kinds`, then it is refused with 42501

## Action read from the kind (pgTAP, `supabase/tests/queue.sql`)

- [ ] Given kind `exports.build` with action `export.run` and an owner of business A, when `platform.enqueue` runs for A with that kind, then one `waiting` row with 0 tries and `run_at` now is saved
- [ ] Given kind `exports.build` with action `export.run` and an active tech of business A whose role does not hold it, when `platform.enqueue` runs for A with that kind, then it is refused with 42501 and no row is saved
- [ ] Given a kind with no row in `platform.queue_kinds`, when `platform.enqueue` runs with it, then it is refused with 42501 and no row is saved
- [ ] Given the migration ran, when the 5-argument `platform.enqueue(uuid, text, text, jsonb, timestamptz)` is looked up, then it does not exist
- [ ] Given every security definer function, when its grants are checked, then the API role runs only the listed ones, with the new `platform.enqueue(uuid,text,jsonb,timestamp with time zone)` (`business_isolation.sql`)

## Module (`platform/queue.test.ts`)

- [ ] Given a payload that matches, when `enqueue` runs, then `platform.enqueue` gets the business, the kind name, the parsed payload (unknown keys dropped) and the run at, and no action

## DB API (`platform/queue.db.test.ts`)

- [ ] Given a kind row and an owner's change with an enqueue of that kind in one `asCaller` call, when the call commits, then the queue row is saved with the kind name and payload
- [ ] Given a tech without the kind's action, when they enqueue it in an `asCaller` call, then it is refused with forbidden and no queue row is saved
- [ ] Given a kind defined in code with no row in `platform.queue_kinds`, when an owner enqueues it in an `asCaller` call, then it is refused with forbidden and no queue row is saved

## Permissions

- [ ] Given a caller who is not a member of business B, when `platform.enqueue` runs for B, then it is refused with 42501
- [ ] Given a member whose membership is disabled, when `platform.enqueue` runs for that business, then it is refused with 42501
- [ ] Given `anon` or `authenticated`, when they call `platform.enqueue`, `claim_queue`, `queue_done` or `queue_failed`, then it is refused

(The three lines above are B172/B200's, kept with the new signature, same assertions. The other
B172 and B200 queue tests move to the new signature with the same assertions.)

## Out of scope

- A foreign key from `platform.queue.kind` to `platform.queue_kinds` (pg_cron rows written as the
  owner, B174): an existing table needs a named `not valid` key and a later `validate`
  migration; the worker's "no handler" path already parks a bad kind. Add with the first SQL
  writer if wanted
- Re-checking the requester's right before a handler runs, or a `run_at` cap (B225)
- Any real kind or its `queue_kinds` row (B173, B174, B177, B201)
- Changes to the worker, lease, backoff, time limit or payload schema checks
