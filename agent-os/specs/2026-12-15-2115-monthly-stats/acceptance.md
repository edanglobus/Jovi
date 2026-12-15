# Acceptance: `monthly_stats` summary (B177)

Sources: backlog B177; product spec 8 data model (`monthly_stats`: totals by business, month,
tech, job type; updated on `JobClosed`) and F9 (read from `monthly_stats`, months in the
business time zone); B26, B191, B192 specs (live sums "until B177"); ADR 0018 (timer jobs in
pg_cron); B188 spec (nightly job, counts-only warning); `standards/database/*`.

Every line is pgTAP in `supabase/tests/monthly_stats.sql` unless it names another file. Fixture:
Key Pro (America/New_York; owner Olive, techs Ann and Dan; types Lockout and Rekey) and Bob
Locks (America/Chicago; owner Bob). "Live sums" means `analytics.numbers_of` and
`jobs.closed_rows_in` over the same month bounds.

## Kept up to date

- [ ] Given Key Pro with no closed job, when Ann's Lockout job of 20000 cents (tech share 8000, business share 12000) closes done at 2026-08-01 03:30Z, then `analytics.monthly_stats` has one Key Pro row for month 2026-07-01 (New York), Ann, Lockout with `jobs_done` 1, `revenue_cents` 20000, `tech_share_cents` 8000, `business_share_cents` 12000
- [ ] Given that job, when its part lines are written (1000 cents paid by the business, 500 by the tech), then the row has `parts_business_cents` 1000 and `parts_tech_cents` 500
- [ ] Given two done Lockout jobs of Ann closed in the same month, then one row holds both (`jobs_done` 2, cents added)
- [ ] Given a Rekey job of Ann canceled in the month, then the Ann, Rekey row has `jobs_canceled` 1 and 0 in every cents column
- [ ] Given two Lockout jobs canceled before any tech took them, then one row with `tech_id` null holds both (`jobs_canceled` 2)
- [ ] Given a done job, when the owner corrects its amount through `jobs.correct_amount`, then its row's `revenue_cents`, `tech_share_cents` and `business_share_cents` hold the corrected values and `jobs_done` stays 1
- [ ] Given a closed job, when it is soft deleted, then its row is back to 0 (kept, not deleted); when it is restored, then the row counts it again
- [ ] Given open jobs (new, offered, accepted, on the way, arrived), when they are created, offered, accepted or moved, then no `monthly_stats` row is written or changed
- [ ] Given Key Pro jobs closed done at 2026-08-01 03:30Z and 04:30Z (July and August in New York), when the owner changes the time zone to America/Chicago, then both count in month 2026-07-01 and the August row is 0
- [ ] Given closed jobs written with the summary triggers off, when `analytics.rebuild_monthly_stats(business)` runs (as the migration's backfill does), then every row equals the live sums of its month, tech and type
- [ ] Given closed jobs of Key Pro and Bob Locks, then each business's rows hold only its own jobs
- [ ] Given two Key Pro jobs closing done in the same month in two transactions at once, when both commit, then the month row counts both (`monthly-stats.db.test.ts`, `pnpm test:db`)

## Insights read it

- [ ] Given Key Pro jobs done and canceled in July and August with parts, when the owner reads `analytics.month_numbers` for 2026-08, then `current` and `previous` equal the live sums of August and July
- [ ] Given the same jobs, when Ann (a tech) reads `analytics.month_numbers` for 2026-08, then `current` and `previous` equal the live sums of her own jobs only (`earnings_cents` hers, `business_profit_cents` null)
- [ ] Given a Key Pro August row changed by hand to 99900 `revenue_cents`, when the owner reads `analytics.month_numbers` for 2026-08, then `current.revenue_cents` is 99900 (the read comes from the summary)
- [ ] Given Key Pro jobs in three months, when the owner reads `analytics.history_months`, then each month's `revenue_cents`, `jobs_done`, `average_cents`, `business_profit_cents` and `earnings_cents` equal the live sums of that month, and a month with no job answers 0 and null average
- [ ] Given done jobs of 10000, 10000 and 10001 cents and 1 canceled, when the owner reads the month, then `average_cents` is 10000 and `cancel_rate_basis_points` 2500, rounded as `analytics.numbers_of` does
- [ ] Given a done job of 0 cents with business-paid parts above the business share, when the owner reads the month, then `jobs_done` counts it, `revenue_cents` is 0 and `business_profit_cents` is negative, as the live sum
- [ ] Given the migration ran, when the existing tests `month_numbers.sql`, `my_month.sql`, `monthly_goal.sql`, `history_months.sql`, `month_breakdowns.sql`, `more_breakdowns.sql`, `insights.routes.test.ts` and `archive.routes.test.ts` run unchanged, then they pass

## Nightly check

- [ ] Given every row equals the live sums, when `analytics.check_monthly_stats()` runs, then it answers `drifted_months` 0 and the number of businesses in `businesses_checked`, and changes no row
- [ ] Given a Key Pro July row changed by hand and a Bob Locks June row set to 0 while a job is done there, when the check runs, then it answers `drifted_months` 2 and both months equal the live sums after it
- [ ] Given the check just fixed drift, when it runs again, then it answers `drifted_months` 0
- [ ] Given 2 drifted months in 2 businesses, when the check runs, then it raises one warning with the two counts and no business id, tech id, job type id or cents (`monthly-stats.db.test.ts`)
- [ ] Given no drift, when the check runs, then it raises no warning (`monthly-stats.db.test.ts`)
- [ ] Given the migrations ran, when `cron.job` is read, then exactly one job `check-monthly-stats` runs `select analytics.check_monthly_stats()` on schedule `53 4 * * *`

## Permissions

- [ ] Given `monthly_stats` rows of business A and B, when an owner of A reads `analytics.monthly_stats`, then they see none (`business_isolation.sql`, checked by name)
- [ ] Given a signed-in user, anon, `service_role` or the API role `jovi_api`, when they run `analytics.check_monthly_stats`, `analytics.rebuild_monthly_stats`, `analytics.refresh_monthly_stats`, `analytics.stats_numbers` or `jobs.closed_rows_in`, then it is refused (42501)
- Unchanged: B26 tests cover that a member of Bob Locks reading Key Pro's month gets 42501 and a tech sees only their own jobs

## Schema

- [ ] Given the migration ran, then `analytics.monthly_stats` has RLS on, no policy and no table grant to `authenticated`, `anon`, `service_role` or `jovi_api`
- [ ] Given seeded data, when the month read of `analytics.stats_numbers` is planned, then it reads `analytics.monthly_stats` only through `monthly_stats_key` (`hot_query_plans.sql`)
- Unchanged: `schema_rules.sql` (business_id index, FK index) and `audit_log.sql` (with
  `analytics.monthly_stats` excluded by exact name, like `jobs.board_changes`) pass

## Out of scope

- Breakdowns and tech My month reading the summary (they need weekday, hour, payment method
  and lead source, which it does not hold); a later row if volume needs it
- Sending drift to Sentry or a person (an outside call from the database, ADR 0018)
- Postgres views per month (F9 "views"); the definer functions are the read path
- Any route, contract, phone or web change
