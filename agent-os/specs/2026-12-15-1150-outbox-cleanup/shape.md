# Shape: Outbox and queue cleanup in pg_cron (B188)

## Scope

B76 made `platform.outbox`: delivered rows stay, "a later pg_cron job deletes old ones" (B76
shape and migration comment). B172 made `platform.queue` with the same note for `done` rows
(B172 Out of scope: "join B188's pg_cron cleanup"). Both tables grow by one row per event or
queue item, forever. This item adds one nightly pg_cron job (ADR 0018) that:

1. Deletes outbox rows `delivered` more than 7 days ago, and queue rows `done` more than 7 days
   ago, every business
2. Keeps `failed` outbox rows and `parked` queue rows (and every `waiting` row), and reports how
   many there are, so a stuck row is seen again after its first live report

Only a migration and tests. No route, no app change, no API production code.

## The function

- `platform.clean_outbox_and_queue()` (no arguments), `plpgsql`, `set search_path = ''`. Not
  `security definer`: the cron job runs it as the owner (B68 pattern). `revoke execute` from
  `public, anon, authenticated, service_role, jovi_api`; granted to no one
- Deletes `platform.outbox` where `state = 'delivered' and delivered_at < now() - interval
  '7 days'`, and `platform.queue` where `state = 'done' and done_at < now() - interval '7 days'`
- Counts `platform.outbox` rows with `state = 'failed'` and `platform.queue` rows with
  `state = 'parked'` (they are never deleted)
- Answers `jsonb`: `{"deleted_events": n, "failed_events": n, "deleted_queue_items": n,
  "parked_queue_items": n}`
- Report: when `failed_events + parked_queue_items > 0`, one `raise warning` with the two counts
  only (`outbox cleanup: 2 failed events, 1 parked queue items`), never an id, name, kind or
  payload. pg_cron keeps only the command tag in `cron.job_run_details`, so the warning in the
  Postgres log (Supabase log explorer) is where it shows. No warning when both are 0
- Safe to repeat (ADR 0018): a second run deletes nothing and answers the same counts
- No audit rows: outbox and queue are signal-like tables with no audit trigger (B76, B172)

## The job

- `clean-outbox-and-queue`, daily at 03:41 UTC (`41 3 * * *`: US night, away from the
  minute-17 hourly key cleanup), command `select platform.clean_outbox_and_queue()`. Made with
  `cron.schedule(name, schedule, command)` in the migration (replaces by name). pg_cron is loaded
  by `20261215020300` or stubbed on plain Postgres (`scripts/db/supabase-stub.sql`, no change)

## Indexes

- `outbox_delivered` on `platform.outbox (delivered_at) where state = 'delivered'` and
  `queue_done` on `platform.queue (done_at) where state = 'done'`, so the nightly delete does not
  read every row. Small: the delete keeps each to about 7 days of rows. In their own migration
  `20261215160150_outbox_cleanup_indexes.sql` with `if not exists` (migrations standard)

## Routes

No route added or changed.

## Decisions

- No new product rule. Sources: backlog B188 ("deletes delivered outbox rows after 7 days and
  reports rows that reached `failed`"); B76 shape (`specs/2026-12-15-0450-event-outbox`: delivered
  rows stay, deleting old ones is a later pg_cron job; failed rows are reported); B172 acceptance
  Out of scope (`specs/2026-12-15-1030-job-queue`: deleting old `done` rows joins B188); ADR 0018
  (timer jobs in pg_cron, made in migrations, safe to repeat, no outside calls from the database);
  `standards/database/audit-and-delete.md` (hard delete only by a scheduled job)
- Queue `done` rows use the same 7 days as the outbox: same kind of table, same need. Parked rows
  are the queue's `failed`, so they are kept and reported the same way
- The report is a Postgres log warning, not an outside call: ADR 0018 says no outside calls in
  the database. Each failed or parked row is already sent to the error reporter once, live, by
  the API (B76, B172); the nightly warning is the standing count
- One function and one job for both tables: one place for signal table cleanup, one schedule

## Files

- `supabase/migrations/20261215160150_outbox_cleanup_indexes.sql`: the two partial indexes
  (`create index if not exists`, own migration: indexes on existing tables)
- `supabase/migrations/20261215160200_outbox_cleanup.sql`: function, revoke, job
- `supabase/tests/outbox_cleanup.sql` (new pgTAP): answer, deletes, kept rows, job, permissions
- `apps/api/src/platform/outbox.db.test.ts` (new, `pnpm test:db`): the warning, read
  with a `postgres` client whose `onnotice` collects notices (pgTAP can't see warnings)
- `supabase/AGENTS.md`: pg_cron line gets the new job
