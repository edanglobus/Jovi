# Shape: Background work queue in Postgres (B172)

## Scope

Slow work (email, push batches, big exports, nightly cleanup) must leave the request
(`product/scale-1000.md`, rows B172 and B173). This slice adds the plumbing only: a queue table
in Postgres, built the same way as the B76 outbox (`platform/outbox.ts`, migration
`20261215065000_event_outbox.sql`), and a worker in the API that runs one handler per kind.
No feature uses it yet: B173 (exports), B174 (storage cleanup) and B177 (monthly stats check)
add the first kinds and handlers.

Name: "queue item", never "job" (a job is a service call, `glossary.md`). The table is
`platform.queue`, the code `platform/queue.ts`.

## Table `platform.queue` (migration `20261215103300_work_queue.sql`)

- `id uuid`, `business_id uuid not null` (FK `identity.businesses`, `on delete restrict`),
  `kind text not null` (lower case, dots and underscores, for example `exports.build`),
  `payload jsonb not null` (ids only, at most 1 KB, like the outbox), `run_at timestamptz not null
  default now()` (when it may run next: first run, lease end or backoff end), `state text`
  (`waiting`, `done`, `parked`), `tries int default 0`, `created_at`, `done_at timestamptz null`,
  `last_error text null` (error class and message, cut to 500 chars; never a payload value)
- Partial index for the claim (`run_at, id` where `state = 'waiting'`), index on `business_id`
- RLS on, no policy, no table grant to `authenticated`, `anon` or `jovi_api`; `service_role`
  full grant (like the outbox). The API uses the definer functions below
- Signal-like: ids only, no soft delete, no audit trigger (every claim would write an audit
  row). Excluded by exact name in `supabase/tests/audit_log.sql`; one line in
  `standards/database/audit-and-delete.md`. Fixture rows in `business_isolation.sql`
- A system-wide sweep (B174) enqueues one item per business from SQL, so `business_id` stays
  `not null` like every table

## Functions (security definer, `search_path = ''`, revoked from public, anon, authenticated, service_role; granted to `jovi_api`)

- `platform.enqueue(business uuid, kind text, payload jsonb, run_at timestamptz default now())`
  returns the id. Refuses (`42501`) when the caller is not an active member of `business`
  (`platform.my_business_ids()`). Runs in the caller's transaction, so the item commits or rolls
  back with the change (the outbox rule). SQL running as the owner (pg_cron, B174) inserts directly
- `platform.claim_queue(max int)` returns up to `max` rows with `state = 'waiting'` and
  `run_at <= now()`, oldest `run_at` first, `for update skip locked`. Each claimed row gets
  `tries + 1` and `run_at = now() + 10 minutes` (a lease: a worker that dies gives the row back;
  two API instances never take the same row). 10 minutes, not the outbox's 60 s: a big export
  takes longer than an event. A due waiting row that already has 5 tries crashed or hung the
  worker on its last lease: claim parks it (`last_error` "lease ran out after 5 tries") and
  answers it once as `parked`; the worker reports it and does not run it
- `platform.queue_done(id uuid)`: `state = 'done'`, `done_at = now()`, only a waiting row
- `platform.queue_failed(id uuid, error text)` answers the new state: saves `last_error`; under
  5 tries sets `run_at = now() + 30 s * 2^(tries - 1)` (30 s, 1, 2, 4 min); at 5 tries
  `state = 'parked'`. Only a waiting row (null when it was not waiting)

## API (`apps/api/src/platform/queue.ts`, exported like the outbox)

- `enqueue(query, { businessId, kind, payload, runAt? })` calls `platform.enqueue` inside the
  caller's transaction (`db.asCaller`)
- `createQueueWorker({ db, handlers, logger, errorReporter })`; `handlers` maps a kind to
  `(item) => Promise<void>` where item is `{ id, businessId, kind, payload, tries }`. Handlers
  check their own payload (zod) and are idempotent (a lease that ran out runs an item twice)
- `runDue(limit = 10)`: up to `limit` times, claim one item (so its lease starts when it runs),
  run its handler, then `queue_done` or `queue_failed`. A kind with no handler fails like a throw (and parks after 5). One item's
  failure never stops the next; `runDue` never throws (claim and mark errors are reported)
- A parked item is logged as error and sent to the error reporter once, with id, kind and
  business id only. Retries before that are warnings. A failed mark or a row that does not parse is reported with
  the item's id and kind
- `last_error` is the error class and message, scrubbed with the logger's patterns (phone,
  email, secrets), then cut to 500 chars. Handlers must not put payload values in messages
- `start(intervalMs = 10_000)` returns a stop function; never two runs at once; `unref`. The
  timer loop is the same as the outbox's: move it to one small helper in `platform/` and use it
  from both (outbox tests stay green unchanged)
- Wiring: `app.ts` builds the worker (no handlers yet; modules add theirs through `index.ts` in
  B173 and later); `server.ts` starts its timer next to the outbox timer when there is a
  database and stops both on SIGTERM

## Routes

No route added or changed.

## Decisions

- No new product rule. Sources: `reference/product-spec.md` 8 ("job queue for scheduled sends")
  and 8.5 ("queue on Postgres ... with retries"), `product/scale-1000.md` (Edan, 2026-12-15:
  Postgres queue, no Redis or new service; queue items carry ids, handlers idempotent),
  backlog B172 (skip locked, backoff, park after 5), ADR 0018 (timed work in pg_cron writes rows,
  the API makes outside calls)
- Own table and worker, no pg-boss: the same pattern as B76, no new dependency, and SQL (pg_cron)
  can insert rows. The outbox stays for events (fan-out to listeners, 10 tries); the queue is one
  handler per item, can run later (`run_at`) and parks after 5
- Lease 10 min, backoff 30 s doubling, 5 tries, poll 10 s, 10 items per run: technical defaults
  in code and SQL constants, not product rules
- Cloud Run may throttle CPU between requests (ADR 0018), so a timer can run late. Items are then
  late, never lost; instance settings are B175's work
