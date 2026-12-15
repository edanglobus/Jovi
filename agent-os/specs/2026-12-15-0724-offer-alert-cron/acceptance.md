# Acceptance: Offer alert sweep in pg_cron (B93)

Each line becomes one test with the same words. Tests are written before code. Sources: ADR 0018,
B22 spec (`2026-12-14-1830-offer-alert`), B23 reminder, B76 outbox. Database lines are pgTAP in
`supabase/tests/offer_alert_cron.sql`; the rest vitest.

## Offer alert sweep (pgTAP)

- [ ] Given an offered job whose newest offer was sent 6 minutes ago, when `messaging.sweep_offer_alerts()` runs, then each owner gets one `job_not_taken` and one `NotificationSaved` outbox row with that notification's id, user, job and category
- [ ] Given an offered job whose newest offer was sent 4 minutes ago, when the sweep runs, then no alert and no outbox row
- [ ] Given a job already alerted, when the sweep runs again, then no new notification and no new outbox row
- [ ] Given an owner in quiet hours (job not urgent), when the sweep runs, then they get the center row and no outbox row
- [ ] Given two businesses with late offered jobs, when the sweep runs, then each outbox row carries the business of its notification
- [ ] Given the sweep runs, when it finishes, then it answers how many alerts it wrote

## Job reminder sweep (pgTAP)

- [ ] Given an accepted job scheduled in 20 minutes, when `messaging.sweep_job_reminders()` runs, then its tech gets one `job_reminder` and one `NotificationSaved` outbox row
- [ ] Given a job already reminded, when the reminder sweep runs again, then no new notification and no new outbox row

## Schedule (pgTAP)

- [ ] Given the migrations ran, when `cron.job` is read, then `alert-unanswered-offers` runs `select messaging.sweep_offer_alerts()` every minute (`* * * * *`)
- [ ] Given the migrations ran, when `cron.job` is read, then `remind-scheduled-jobs` runs `select messaging.sweep_job_reminders()` every minute

## Push through the outbox (`messaging` module test)

- [ ] Given a delivered `NotificationSaved` event, when messaging handles it, then the user gets one push with the notification id, category and job id
- [ ] Given the push fails, when messaging handles the event, then it reports the error and does not throw
- [ ] Given a `NotificationSaved` payload without a notification id, when messaging handles it, then it throws so the outbox retries
- [ ] Given a `NotificationSaved` outbox row, when the deliverer runs, then the messaging listener pushes and the row is marked delivered (`platform/outbox.test.ts` or app wiring test)

## API timer removed

- [ ] Given the messaging module, when it is built, then it has no `startTimers`, `alertUnansweredOffers` or `remindScheduledJobs`, and `server.ts` starts only the outbox timer
- [ ] Given the shared constants, when `OFFER_ALERT_MINUTES` is read, then it is 5

## Permissions (pgTAP)

- [ ] Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they call `messaging.sweep_offer_alerts()` or `messaging.sweep_job_reminders()`, then it is refused (42501)
- [ ] Given owners of business A and B, when the sweep runs, then A's owner gets alerts and outbox rows only for A's jobs

## Out of scope

- A per-business set time (ADR 0018: later)
- Resending an alert while the job stays untaken, smart "everyone after X minutes" (V1)
- Taking the `jovi_api` grant off `alert_unanswered_offers` and `remind_scheduled_jobs` (the B22
  and B23 tests run them as `jovi_api`; a later cleanup)
- Moving the outbox deliverer itself out of the API timer, push receipts and exactly-once push (B73)
- Deleting old delivered outbox rows (B76 follow-up)
