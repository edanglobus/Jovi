# Shape: Failed outbox rows and parked queue items, how long they stay and who re-runs them (B221)

## Scope

B188 (`specs/2026-12-15-1150-outbox-cleanup`) deletes `delivered` outbox rows and `done` queue
rows after 7 days, and keeps every `failed` outbox row and `parked` queue item forever, counted
in a nightly warning. Its Out of scope left two gaps: how long those rows stay, and who re-runs
them. B172 Out of scope also left "a screen or tool to re-run parked items".

This item closes both with the safe, reversible default:

1. The nightly cleanup also deletes `failed` outbox rows and `parked` queue items whose last try
   was more than 30 days ago
2. Ops (a person with Supabase access, running SQL as the database owner) can re-run one failed
   event or parked item with a database function. No app role and no business user can

Only migrations, tests and docs. No route, no app change, no API production code.

## Retention: 30 days after the last try

- 30 days, not 7: a failed row is work that did not happen, so ops needs time to see the nightly
  warning, fix the cause and re-run it. 30 days is the window the product already uses for
  "undo": soft delete restore and `imports` files (product spec 8, `infrastructure.md` Backups)
- "Last try" is a column we already have, so no table change and no hot function is replaced:
  - outbox: `next_try_at`. `event_failed` keeps it at the last claim's lease end when the row
    turns `failed` (claim time + 60 s)
  - queue: `run_at`. `queue_failed` and `claim_queue` keep it at the last lease end or backoff
    when the row turns `parked` (within 10 minutes of the last try)
  - A re-run sets it to now, so a row that fails again gets a new 30 days
- Deleted only by the nightly job (`standards/database/audit-and-delete.md`: hard delete only by
  a scheduled job). No audit rows: outbox and queue are signal-like (B76, B172)

## The cleanup function (replaced)

`platform.clean_outbox_and_queue()` is replaced (`create or replace`, same name, no arguments,
same owner-only grants, same job and schedule). New steps, after the B188 deletes:

- Delete `platform.outbox` where `state = 'failed' and next_try_at < now() - interval '30 days'`
- Delete `platform.queue` where `state = 'parked' and run_at < now() - interval '30 days'`
- The answer gains two keys: `deleted_failed_events`, `deleted_parked_queue_items`. The four
  B188 keys keep their meaning; `failed_events` and `parked_queue_items` count the rows that stay
- The warning text and rule are unchanged (counts of rows that stay, no id, name, kind or
  payload). B188 tests stay green as they are

## The re-run functions (new)

- `platform.rerun_event(id uuid) returns boolean`: only a `failed` row. Sets `state =
  'waiting'`, `attempts = 0`, `next_try_at = now()`. Keeps `last_error` (ops reads it;
  `event_delivered` clears it on success). Answers true when it re-ran the row, false when the id
  is unknown or the row is not `failed` (the row is not changed)
- `platform.rerun_queue_item(id uuid) returns boolean`: only a `parked` row. Sets `state =
  'waiting'`, `tries = 0` (so `claim_queue` does not park it again at once), `run_at = now()`.
  Keeps `last_error`. Same answer rule
- One row per call. For many rows ops writes `select platform.rerun_event(id) from
  platform.outbox where state = 'failed' and name = '...'`
- `plpgsql` or `sql`, `set search_path = ''`, not `security definer`: run as the owner, like the
  cleanup. `revoke execute` from `public, anon, authenticated, service_role, jovi_api`; granted
  to no one
- Safe: listeners and queue handlers are idempotent (B76 shape, `scale-1000.md`: "a job may run
  twice"), so re-running an event whose listeners partly ran is fine
- The API worker picks the row up on its next claim and reports it again if it fails again

## Indexes

- `outbox_failed` on `platform.outbox (next_try_at) where state = 'failed'` and `queue_parked`
  on `platform.queue (run_at) where state = 'parked'`: the nightly delete and count read only
  the few stuck rows. In their own migration with `if not exists` (migrations standard)

## Routes

No route added or changed.

## Decisions

- Ops-only re-run, by SQL function: the safe, reversible default. Nothing is shown to a business
  and no permission is added; an owner-facing re-run later is a new route on top of these
  functions. Open question for Edan (needs-edan issue): should an owner see or re-run their
  failed background work?
- 30 days: see Retention. Open question for Edan: is 30 days right?
- No new column (`failed_at`, `parked_at`): the last-try columns already say it, and replacing
  `event_failed`, `queue_failed` and `claim_queue` would touch the hot queue path (B225 is open
  on `platform.queue`)
- No audit row for a re-run: signal-like tables, and the person is ops, not a business user.
  The Supabase SQL editor keeps its own history
- Sources: backlog B221; B188 acceptance Out of scope and shape; B172 acceptance Out of scope
  (`specs/2026-12-15-1030-job-queue`); B76 shape (`specs/2026-12-15-0450-event-outbox`); ADR
  0018; `standards/database/audit-and-delete.md`; product spec 8 and `infrastructure.md` (30
  days)

## Files

- `supabase/migrations/20261215233000_failed_outbox_indexes.sql`: the two partial indexes
- `supabase/migrations/20261215233100_failed_outbox_retention.sql`: replaced cleanup, two
  re-run functions, revokes
- `supabase/tests/outbox_retention.sql` (new pgTAP): every acceptance line
- `supabase/AGENTS.md`: pg_cron line says 30 days for failed and parked; how ops re-runs a row
