# Shape: Event outbox (B76)

## Scope

Today `platform/events.ts` is an in-memory bus: `sendOffers` (dispatch) commits the offers, then
`events.publish(OffersSent)` runs messaging's listener in the same request. If the API dies
between the commit and the listener (deploy, crash, Cloud Run stops the instance), the techs never
get their offer row or push. `standards/api/events.md` already says: write the event to the outbox
in the same transaction as the change, never publish before commit, listeners are idempotent.

This slice: an outbox table, `OffersSent` written in the offer send's own transaction, and a
deliverer in the API that runs listeners after commit and retries until they succeed. Only
`OffersSent` moves; it is the only event today.

## Table `platform.outbox`

- `id uuid`, `business_id uuid not null` (FK `identity.businesses`), `name text`,
  `payload jsonb` (ids and facts only, per events.md), `occurred_at timestamptz`, `created_at`,
  `state text` (`waiting`, `delivered`, `failed`), `attempts int default 0`,
  `next_try_at timestamptz default now()`, `delivered_at timestamptz null`,
  `last_error text null` (error class and message, cut to 500 chars; never a payload value)
- Partial index on `next_try_at` where `state = 'waiting'`
- RLS on, no policy, no table grant to `authenticated`, `anon` or `jovi_api`. The API uses the
  definer functions below (rls.md, like `platform.idempotency_keys`)
- A signal-like table: ids only, no personal data, no soft delete, no audit trigger (every claim
  would write an audit row). Excluded by exact name in `supabase/tests/audit_log.sql`;
  `standards/database/audit-and-delete.md` gets one line naming it
- Delivered rows stay. Deleting old delivered rows is a later pg_cron job (follow-up row)

## Functions (security definer, `search_path = ''`, `revoke ... from public`, grant to `jovi_api`)

- `platform.add_event(business_id uuid, name text, occurred_at timestamptz, payload jsonb)`
  returns the id. Refuses (`42501`) when the caller is not an active member of `business_id`
  (`platform.my_business_ids()`), so the API can't write events for another business. SQL
  functions running as the owner (B93's pg_cron sweep) insert directly; that is B93's work
- `platform.claim_events(max int)` returns up to `max` rows with `state = 'waiting'` and
  `next_try_at <= now()`, oldest first, `for update skip locked`. Each claimed row gets
  `attempts + 1` and `next_try_at = now() + 60 s` (a lease: a deliverer that dies mid-row gives
  the row back after a minute; two API instances never take the same row at once)
- `platform.event_delivered(id uuid)`: `state = 'delivered'`, `delivered_at = now()`
- `platform.event_failed(id uuid, error text)`: saves `last_error`; under 10 attempts sets
  `next_try_at = now() + least(2 ^ attempts, 300) seconds`; at 10 sets `state = 'failed'`

## API

- `platform/outbox.ts` (exported next to events): `writeEvent(query, event)` calls
  `platform.add_event` inside the caller's transaction; `createOutboxDeliverer({ db, bus,
  logger, errorReporter })` with `deliverDue()` (claim, run every listener of the event name
  through the bus, then delivered or failed; one row's failure never stops the next) and
  `start(intervalMs)` returning a stop function. Claims and marks run as `db.asSystem`
- The in-memory bus stays as the list of listeners (`subscribe`) and the test bus
- Dispatch: the offers repo writes `OffersSent` with `writeEvent` in the same `asCaller` call as
  `dispatch.send_offers`, only when it answers `sent`. `sendOffers` no longer publishes. After
  the send commits it asks the deliverer to run now and waits for it (so the push still goes out
  inside the request, while Cloud Run gives the CPU); a delivery error never changes the answer
- Messaging: `notifyOffers` throws when saving the center rows fails (nothing saved, safe to run
  again), so the deliverer retries. A failed push is still reported and not retried: the center
  row is the truth, and push receipts are B73
- Wiring: `app.ts` builds the deliverer with the bus messaging subscribes to; `server.ts` starts
  its timer every 10 s when there is a database and stops it on SIGTERM
- Listeners may get the same event twice (lease ran out, crash after the listener and before
  `event_delivered`). `notifyOffers` is idempotent already: the database skips techs notified
  for that job

## Routes

No route added or changed. `POST /v1/jobs/{jobId}/offers` answers exactly as before.

## Decisions

- No new product rule. Sources: `reference/product-spec.md` 8.5 ("outbox in the same
  transaction; queue on Postgres ... with retries"), `reference/v0-acceptance.md` F17 ("A job
  offer to a tech cannot be turned off"), `standards/api/events.md`, `architecture.md` request
  flow, ADR 0018 (outside calls run in the API, fed by the outbox)
- A plain table and a poller, no pg-boss: no new dependency for one event, and B93 can insert rows
  from SQL. pg-boss stays possible later
- Retry numbers (60 s lease, backoff to 5 min, 10 tries, 10 s poll) are technical defaults in
  code constants, not product rules
