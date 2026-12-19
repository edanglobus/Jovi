# Shape: Dropped queue items in the nightly cleanup warning (B248)

## Scope

B225 (#347, `specs/2026-12-15-2320-queue-requester-check`) added the `dropped` queue state: the
requester lost the kind's action, so `claim_queue` never hands the row out. The nightly cleanup
deletes `dropped` rows 7 days after `done_at`, but its warning and answer count only `failed`
outbox rows and `parked` queue items (B188, B221). A burst of dropped work (a role lost an action,
a kind row was removed by mistake) is invisible to ops. B248 counts `dropped` rows in the same
warning and answer, like parked rows.

Only one migration, tests and docs. No route, no app change, no API production code, no table
change.

## The cleanup function (replaced)

`platform.clean_outbox_and_queue()` is replaced (`create or replace`, same name, no arguments,
same owner-only revokes, same job `clean-outbox-and-queue` and schedule `41 3 * * *`). The body
keeps every merged behaviour (B188 7-day deletes, B225 `dropped` 7-day delete, B221 30-day
deletes and counts) and adds:

- `dropped_queue_items`: count of `platform.queue` rows with `state = 'dropped'` after the
  deletes (the rows that stay, so the last 7 days). Read through the `queue_dropped` partial index
- The answer gains the key `dropped_queue_items`. The six existing keys keep their meaning
- The warning is raised when `failed_events + parked_queue_items + dropped_queue_items > 0`, one
  line, counts only (no id, business, kind, payload or error):
  `outbox cleanup: <n> failed events, <n> parked queue items, <n> dropped queue items`

## Tests

- New pgTAP `supabase/tests/queue_dropped_warning.sql`: answer key and counts
- `apps/api/src/platform/outbox.db.test.ts` (B188 warning lines): the expected text gains the
  dropped count (behaviour change from this spec, not a weakened test); `beforeEach` also clears
  `dropped` rows; new lines for a dropped-only warning and no secrets in it
- B188 `outbox_cleanup.sql`, B221 `outbox_retention.sql`, B225 `queue_requester_check.sql` stay
  unchanged and green

## Routes

No route added or changed.

## Decisions

- Count the rows that stay (last 7 days), like B221 counts stuck rows after its deletes
- A dropped row alone raises the warning: the backlog row says "like parked rows"
- No dropped row is re-runnable: it is final (B225); ops reads it, no new function
- Sources: backlog B248; B225 (#347) shape, acceptance and learnings ("a new final queue state is
  missed by `clean_outbox_and_queue()`"); B221 and B188 specs; ADR 0018; `global/logging.md`

## Files

- `supabase/migrations/20261219010000_queue_dropped_warning.sql`: replaced cleanup, revokes
- `supabase/tests/queue_dropped_warning.sql` (new pgTAP)
- `apps/api/src/platform/outbox.db.test.ts`: warning text and dropped lines
- `supabase/AGENTS.md`: pg_cron line says the warning also counts `dropped` rows
