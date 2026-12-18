# Acceptance: work queue time limit, payload schema and action check (B200)

Each line becomes one test with the same words. Tests are written before code.

## Action check in `platform.enqueue` (pgTAP, `supabase/tests/queue.sql`)

- [x] Given an owner of business A whose role holds `export.run`, when `platform.enqueue` runs for A with action `export.run`, then one `waiting` row with 0 tries and `run_at` now is saved
- [x] Given an active tech of business A whose role does not hold `export.run`, when `platform.enqueue` runs for A with action `export.run`, then it is refused with 42501 and no row is saved
- [x] Given an action that is not in the catalog, when `platform.enqueue` runs, then it is refused with 42501
- [x] Given the migration ran, when the old 4-argument `platform.enqueue(uuid, text, jsonb, timestamptz)` is looked up, then it does not exist
- [x] Given every security definer function, when its grants are checked, then the API role runs only the listed ones, with the new `platform.enqueue(uuid,text,text,jsonb,timestamp with time zone)` (`business_isolation.sql`)

## Payload schema at enqueue (module tests, `platform/queue.test.ts`)

- [x] Given a kind name with capitals or spaces, when `defineQueueKind` runs, then it throws
- [x] Given a kind name already defined, when `defineQueueKind` runs again with it, then it throws
- [x] Given a payload that does not match the kind's schema, when `enqueue` runs, then it throws `QueuePayloadInvalid` naming the kind and no query runs
- [x] Given a `QueuePayloadInvalid` error, when its message is read, then it holds the bad paths and no payload value
- [x] Given a payload with a bad value under a record key, when `enqueue` runs, then the `QueuePayloadInvalid` message shows the key as `*` and never the key itself
- [x] Given a payload that matches, when `enqueue` runs, then `platform.enqueue` gets the business, the kind's action, the kind name, the parsed payload (unknown keys dropped) and the run at

## Payload schema in the worker (module tests, `platform/queue.test.ts`)

- [x] Given a claimed row whose payload matches its kind, when the worker runs, then the handler gets the parsed payload
- [x] Given a claimed row whose payload does not match its kind, when the worker runs, then no handler runs and the row is marked failed with `QueuePayloadInvalid` and no payload value
- [x] Given two handlers for one kind, when the worker is built, then it throws

## Handler time limit (module tests with fake timers, `platform/queue.test.ts`)

- [x] Given a handler that runs past the time limit, when the worker runs, then the row is marked failed with `QueueTimeout` and the next item still runs
- [x] Given a handler that runs past the time limit, when the limit passes, then the `signal` it got is aborted
- [x] Given a handler that times out and finishes later, when it finishes, then the row is not marked again
- [x] Given a handler that throws before it returns a promise, when the worker runs, then the row is marked failed with its error and no timer is left
- [x] Given a handler that finishes in time, when the worker runs, then the row is marked done and no timer is left
- [x] Given no `handlerLimitMs`, when the worker is built, then the limit is `QUEUE_HANDLER_LIMIT_MS`, 5 minutes, half the 10 minute lease

## Outside a transaction (B175, `platform/queue.test.ts`)

- [x] Given a handler, when the worker runs it, then `insideTransaction()` is false inside it
- [x] Given a handler that calls an `outsideTransaction`-wrapped port, when the worker runs it, then the call is not refused and the row is marked done

## Enqueue in the caller's transaction (DB API, `platform/queue.db.test.ts`)

- [x] Given an owner's change and an enqueue of a defined kind in one `asCaller` call, when the call commits, then the queue row is saved with the kind name and payload
- [x] Given a tech without the kind's action, when they enqueue it in an `asCaller` call, then it is refused with forbidden and no queue row is saved

## Permissions

- [x] Given a caller who is not a member of business B, when `platform.enqueue` runs for B, then it is refused with 42501
- [x] Given a member whose membership is disabled, when `platform.enqueue` runs for that business, then it is refused with 42501
- [x] Given `anon` or `authenticated`, when they call `platform.enqueue`, `claim_queue`, `queue_done` or `queue_failed`, then it is refused

(The three lines above are B172's, kept with the new signature, same assertions.)

## Out of scope

- Any real kind or handler (B173, B174, B177, B201); the first one shows the handler passing
  `signal` to its vendor calls
- A "park now" SQL function for a bad payload (it retries and parks after 5 like any failure)
- A per-kind time limit or an env var for it (one constant until a kind needs more)
- Killing a handler that ignores its `signal` (not possible for a JS promise)
- Changes to the lease (10 min), backoff, tries, poll or batch size
