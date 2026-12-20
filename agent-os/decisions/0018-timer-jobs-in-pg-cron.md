# 0018 Timer jobs run in Supabase with pg_cron

Status: accepted (Edan, 2026-12-14, issue 77)
Date: 2026-12-14

## Context

Some work runs on a clock, not on a request: the unanswered offer alert (B22), the 30-minute
calendar reminder (B23), stuck job and evening summary notifications (B72), old idempotency key
cleanup (B68). B22 shipped with a `setInterval` in the API process, which can run late on Cloud
Run (CPU is throttled between requests). The other choice was Cloud Scheduler calling a private
API route, which needs the cloud environment, a service account and Terraform first.

## Decision (Edan)

- Timer jobs run inside Supabase as `pg_cron` jobs that call one database function each
  (for example `messaging.alert_unanswered_offers`). No extra cloud service
- Each job is safe to repeat and keeps its truth in tables, so a late or double run sends nothing
  twice (unique indexes, as in B22)
- Pushes and other outside calls do not run in the database: the job writes rows, and the event
  outbox (B76) delivers them
- "Not taken" set time starts at 5 minutes for every business (the default Edan accepted in issue
  77); a per-business setting can come later
- Jobs are created in migrations, so every environment gets the same schedule

## Consequences

- B93 becomes the pg_cron offer alert sweep and drops the in-process timer. It is no longer
  blocked on the cloud environment (Supabase dev exists)
- B23, B68 and B72 use a pg_cron job for their timed part
- Local Supabase and CI need the `pg_cron` extension enabled in a migration
- Done in B93 (2026-12-15): `alert-unanswered-offers` and `remind-scheduled-jobs` pg_cron jobs;
  pushes go out through `NotificationSaved` outbox events; the API timer is gone
- Supersedes the "Cloud Scheduler route" plan in the B22 shape (`specs/2026-12-14-1830-offer-alert`)
- B201 (2026-12-19): one-off timed sends plan a work queue item (B172) at the event, with its
  `run_at` as the schedule, instead of a sweep: the review request (its `queue-review-requests`
  job and `messaging.sweep_review_requests` are gone) and the stuck job alert. Same rule: the SQL
  writes rows, the API makes the outside call
- B294 (2026-12-20): the evening summary is planned ahead by one hourly pg_cron job that adds a
  queue item per business at its next 19:00 local (one cron line for every time zone, queue
  retries), not a sweep at 19:00
