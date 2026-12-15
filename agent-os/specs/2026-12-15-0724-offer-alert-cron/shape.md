# Shape: Offer alert sweep in pg_cron (B93)

## Scope

ADR 0018 (Edan, issue 77): timer jobs run in Supabase as pg_cron jobs, pushes go through the
event outbox (B76), "not taken" set time is 5 minutes. Today one API `setInterval`
(`messaging.startTimers`, started in `server.ts`) runs the B22 offer alert sweep and the B23 job
reminder sweep every 60 s, and the API pushes the rows they answer. Cloud Run throttles CPU
between requests, so it runs late. This slice moves both sweeps into pg_cron and drops the API
timer. The reminder sweep moves too: it shares the timer, and ADR 0018 and `supabase/AGENTS.md`
say both move with B93.

No route, no screen, no new product rule.

## Database (new migration, timestamp >= 20261215082000)

- `messaging.sweep_offer_alerts()` (no arguments, answers how many alerts it wrote): calls
  `messaging.alert_unanswered_offers(5, 200)`; for each new row whose `push` is true it inserts one
  `platform.outbox` row in the same transaction (owner function inserts directly, as the B76
  shape says). 5 is ADR 0018's set time; 200 is B22's per-sweep limit
- `messaging.sweep_job_reminders()`: same for `messaging.remind_scheduled_jobs(30, 200)`
  (`JOB_REMINDER_MINUTES`, unchanged)
- Both: not security definer, `search_path = ''`, revoked from `public`, `anon`, `authenticated`,
  `service_role`, `jovi_api` (only the cron job, as the owner, runs them; the B68 pattern)
- Outbox row: `name = 'NotificationSaved'`, `business_id` of the row, payload ids and facts only
  (`notificationId`, `userId`, `jobId`, `category`), well under the 1 KB limit
- Rows held by quiet hours (`push = false`) get no outbox row: the center row is the truth (B75)
- `cron.schedule('alert-unanswered-offers', '* * * * *', 'select messaging.sweep_offer_alerts()')`
  and `cron.schedule('remind-scheduled-jobs', '* * * * *', 'select messaging.sweep_job_reminders()')`.
  pg_cron is already enabled (B68 migration); plain Postgres uses the `cron` stub in
  `scripts/db/supabase-stub.sql`
- Safe to repeat: B22 and B23 unique indexes stop a second row, so a late or double run writes no
  second notification and no second outbox row
- `alert_unanswered_offers` and `remind_scheduled_jobs` keep their signatures and their `jovi_api`
  grant (the B22 and B23 pgTAP tests call them that way)

## API

- Messaging listens to `NotificationSaved` (`subscribeMessaging`): one push for the row with
  `pushAll`. A failed push is logged and reported and does not throw (as `notifyOffers`): the
  center row is the truth, push receipts are B73. A malformed payload throws, so the outbox
  retries and finally reports it
- The outbox deliverer in `platform/outbox.ts` already runs every 10 s and needs no change
- Removed: `application/alerts.ts`, `application/reminders.ts`, their tests, `startTimers`,
  `alertUnansweredOffers` and `remindScheduledJobs` on the module and on the notifications repo,
  and the sweep timer in `server.ts` (the outbox timer stays)
- `@jovi/shared` `OFFER_ALERT_MINUTES` becomes 5 (ADR 0018), with a comment that the SQL wrapper
  holds the same number

## Docs

- `supabase/AGENTS.md` timer and pg_cron lines; `agent-os/product/architecture.md` if it names
  the timer; B22 shape's timer line points to this spec

## Decisions

- Every line traces to ADR 0018 (pg_cron, outbox for pushes, 5 minutes, jobs in migrations), the
  B22 and B23 specs (who is alerted or reminded, once per job and person) and B76 (outbox rows
  written from SQL by owner functions)
- One outbox row per notification, not one per sweep: a sweep can write 200 rows and the payload
  limit is 1 KB. The event is generic (`NotificationSaved`) so B72 and B127 can reuse the listener
- Push is at least once, like every outbox listener: if a deliverer dies after the push and before
  `event_delivered`, the push goes out twice. Rare, and harmless for a notice
