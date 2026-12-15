# Shape: `monthly_stats` summary (B177)

## Scope

B26 (`specs/2026-12-14-2035-monthly-insights`) chose "read on ask, no `monthly_stats` table
yet" and B191, B192 (`2026-12-15-1125-month-breakdowns`, `2026-12-15-1200-more-breakdowns`)
kept live sums "until B177". Product spec 8 (data model) names the table: "`monthly_stats`:
totals by business, month, tech, job type; updated on `JobClosed`", and F9 says insights read
from it. This item:

1. Adds `analytics.monthly_stats`, one row per business, month (business time zone), tech and
   job type, filled from every closed job that exists today
2. Keeps it exact in the same transaction as the change: close, cancel, part lines, amount
   correction, soft delete or restore of a closed job, and a business time zone change
3. Makes the month numbers (`analytics.month_numbers`) and the months archive
   (`analytics.history_months`) read it instead of summing jobs
4. Adds a nightly pg_cron check (ADR 0018) that compares it with live sums, reports drift as a
   counts-only warning (B188 pattern) and rewrites the drifted months from live sums

Answers stay the same as today's live sums: no route, contract, `openapi.yaml`, app or web
change. One migration plus tests and docs.

## Why database triggers, not a `JobClosed` listener

- Corrections (`jobs.correct_amount`), soft delete and restore of a closed job, and a time zone
  change raise no event today; a listener would need new events inside `jobs` and `identity`
  (open PRs #338, #343 change `jobs` and `ledger`). Triggers read those rows and change no
  table definition there
- Same transaction: no window where the tiles and the summary disagree, no outbox lag, no retry
- "Updated on `JobClosed`" still holds: the close is the update that fires it
- `architecture.md` says analytics updates the month from `JobClosed`: fixed in this PR to say
  the summary is kept by a trigger (money-like derived data, like `ledger.record_job_close`)

## Table `analytics.monthly_stats`

| Column                     | Type                      | Note                                          |
| -------------------------- | ------------------------- | --------------------------------------------- |
| `id`                       | `uuid` pk, default random |                                               |
| `business_id`              | `uuid not null`           | FK `identity.businesses` `on delete restrict` |
| `month`                    | `date not null`           | first day, business time zone; check day 1    |
| `tech_id`                  | `uuid` null               | null: a closed job with no tech               |
| `job_type_id`              | `uuid not null`           |                                               |
| `jobs_done`                | `integer not null` ≥ 0    |                                               |
| `jobs_canceled`            | `integer not null` ≥ 0    |                                               |
| `revenue_cents`            | `bigint not null`         | sum of `amount_cents`, done jobs only         |
| `tech_share_cents`         | `bigint not null`         | done jobs only                                |
| `business_share_cents`     | `bigint not null`         | done jobs only                                |
| `parts_business_cents`     | `bigint not null`         | done jobs only, `paid_by = 'business'`        |
| `parts_tech_cents`         | `bigint not null`         | done jobs only, `paid_by = 'tech'`            |
| `created_at`, `updated_at` | `timestamptz not null`    | `platform.set_updated_at` trigger             |

- Key: unique index `monthly_stats_key (business_id, month, tech_id, job_type_id) nulls not
  distinct`. It starts with `business_id` and serves the month read (B176 rules)
- No FK on `tech_id` or `job_type_id`: copies of the job row's own checked values; an FK would
  need two more indexes on a table written on every close
- No `deleted_at`, no audit trigger: derived data, no personal values, written only by the
  functions below (like `jobs.board_changes`, `platform.queue`). Excluded by exact name in
  `supabase/tests/audit_log.sql`. Rows are never deleted: a key with nothing left is set to 0
- RLS on, no policy, no table grant: only definer functions read it (like `platform.queue`).
  `business_isolation.sql` gets one row per business and checks it by name
- Money in integer cents (`bigint`); month in the business time zone, like
  `date_trunc('month', closed_at at time zone zone)`, the same bounds `month_numbers` uses

## Functions (all `set search_path = ''`, granted to no role)

- `jobs.closed_rows_in(business, from_at, to_at)`: the jobs door. The rows of
  `jobs.closed_in` (live, `done` or `canceled`, `closed_at` in [from, to)) plus `closed_at` and
  `job_type_id`. `closed_in` is redefined as a select over it (same signature and answers), so
  the filter lives in one place
- `jobs.closed_at_of(business, job)`: `closed_at` of a `done` or `canceled` job, else null. The
  parts trigger reads the job's month through it, not by joining `jobs.jobs`
- `analytics.refresh_monthly_stats(business, month date)`: definer. Takes
  `pg_advisory_xact_lock` on (business, month) so two closes in one month at once can't
  overwrite each other, then upserts the live sums of that month per (tech, type) and sets
  every other row of that business and month to 0. A caller that locks more than one month
  takes them in (business, month) order, so two transactions can't deadlock
- `analytics.rebuild_monthly_stats(business)`: refreshes every month that has a closed job or a
  row. The migration runs it for every business (backfill)
- Trigger functions (definer), each refreshes the old and the new month of the row:
  - `jobs.jobs` after insert, update, delete, when the old or new row is `done`/`canceled`. On
    update only when one of `business_id, status, closed_at, deleted_at, tech_id, job_type_id,
    amount_cents, tech_share_cents, business_share_cents` changed (`update of` list + `when`)
  - `jobs.job_parts` after insert (update and delete are refused since B16): the part's job month
  - `identity.businesses` after update of `time_zone` when it changed: rebuild that business
- `analytics.stats_numbers(business, first_day date, tech)`: same `jsonb` keys and rounding as
  `analytics.numbers_of`, summed from the rows of that month (tech null: every row; else
  `tech_id = tech`). `numbers_of` stays as the live reference the check uses
- `analytics.month_numbers` and `analytics.history_months`: `create or replace`, same checks and
  answer, `numbers_of(...)` calls become `stats_numbers(...)`. `my_month_of` and
  `breakdowns_of` stay live (Out of scope)

## Nightly check

- `analytics.check_monthly_stats()` returns `jsonb`: `{"businesses_checked": n,
  "drifted_months": n}`. Not definer: the cron job runs it as the owner (B68, B188 pattern).
  For each business compares its rows (zero rows count as missing) with the live sums of
  `jobs.closed_rows_in` grouped the same way; a (business, month) with any difference is
  drifted and is refreshed from live sums
- Drift: one `raise warning 'monthly stats check: % drifted months in % businesses'` with
  counts only, never an id or cents (`global/logging.md`). No warning when 0. pg_cron keeps
  only the command tag, so the Postgres log (Supabase log explorer) is where it shows, like
  B188. No audit row, no outside call (ADR 0018)
- Job `check-monthly-stats`, `53 4 * * *` (04:53 UTC, US night; away from minute 17, `*/10`
  and 03:41), command `select analytics.check_monthly_stats()`, made with `cron.schedule`
- Safe to repeat: a second run finds 0

## Migration

`supabase/migrations/20261215230000_monthly_stats.sql` (after every migration on
`pre-develop`, 20261215213000, and in open PRs, 20261215216000). Table, index, RLS, functions,
triggers, backfill, cron job in one file: the table is new, so its index may sit with it.

## Code

- No production TypeScript: the repos call the same functions with the same answers
- `apps/api/src/modules/analytics/adapters/db/month.repo.db.test.ts` (`pnpm test:db`): the
  warning lines and the two-transactions line (pgTAP can see neither)
- Comments in `month.repo.ts` and `archive.repo.ts` name the summary

## Decisions (autopilot, small and reversible)

- **The check fixes what it finds**: it reports drift and rewrites those months from live sums,
  so the screen is right by morning; the warning still shows the bug. No product rule changes
- **Recount the month, not add a delta**: a month of one business is small (index
  `jobs_business_closed_at`), and a recount can't carry an old mistake forward
- **Only month numbers and the archive move to it**: they are the two reads that sum whole
  months (the archive up to 120 of them). Weekday, hour, payment method and lead source need
  columns the summary does not hold

## Risks

- **Bulk import is O(n^2)**: the triggers recount the whole month for each row (jobs) or
  statement (parts). An import of many closed jobs should disable the `monthly_stats_*`
  triggers, load, then call `analytics.rebuild_monthly_stats(business)` once; a later row
  builds that path when imports exist
- **Nightly check holds its locks till the end**: `check_monthly_stats` runs as one statement,
  so every drifted month it refreshes stays locked until it commits, and a close in such a
  month waits. Drift should be rare and it runs at 04:53 UTC; if it grows, refresh each
  business in its own transaction (a later row)

## Out of scope

- Breakdowns (`analytics.breakdowns_of`) and tech My month (`analytics.my_month_of`) reading the
  summary: they need weekday, hour, payment and lead source; a later row if volume needs it
- Sending drift to Sentry or a person (an outside call from the database, ADR 0018)
- A Postgres view per month (product spec F9 "views"): the definer functions are the read path
- Response times, area breakdown, new Google reviews (other F9 rows)
