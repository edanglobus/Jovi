# Shape: evening summary push (B294)

## Scope

Backlog B294. Product spec F17 names "evening summary" as an owner notification and product
spec 8 puts scheduled sends on the job queue (B201). Edan answered #449 (2026-12-20): **19:00
business time, owner only, push only, jobs done today + money in by method + open and stuck
jobs**. API and database only: the push words and the schedule. No phone or web screen.

The `evening_summary` category already exists (`messaging.is_category`, `notificationAudience`
in `@jovi/shared`, owner switch in settings, B21/B72). Nothing writes it yet.

## Flow

```
pg_cron hourly (minute 47) -> messaging.plan_evening_summaries() (owner only)
  -> per live business: one 'messaging.evening_summary' queue item, payload {day},
     run_at = day 19:00 in the business time zone (next 19:00 still ahead)
  -> worker -> messaging handler eveningSummary(item)
  -> messaging.evening_summary(business, day) (jovi_api, definer, one transaction):
       facts from door jobs.day_summary(business, now()), one evening_summary center row per
       analytics.view_all holder with the category on, marks the day sent
  -> answer {outcome ok, businessName, summary, notifications[] with push flag}
  -> API builds the words (eveningSummaryText) -> pushAll (rows in quiet hours get no push)
```

The push goes from the handler, like `notifyOffers` (B208): the words are facts the outbox must
not carry (ids-only payloads, `api/events.md`), and a locked phone shows only the push text.

## Database (new migrations, after 20261220174200)

1. `20261220180000_evening_summaries.sql`: table `messaging.evening_summaries` (`id` uuid_v7,
   `business_id`, `day date`, `created_at`, `updated_at`, `deleted_at`), unique
   `(business_id, day)` (also the business_id index). RLS on, no policy, no table grant (like
   `identity.erased_members`). One row per business and day: the summary went (or was decided).
   Registered in `audit.columns` if the schema rules ask (no personal data)
2. `20261220180100_evening_summary.sql`:
   - Door of jobs `jobs.day_summary(business uuid, at timestamptz) returns jsonb` (stable,
     definer, granted to no one). Day = `at`'s date in the business time zone (as
     `jobs.board_at`). Answers `{day, jobs_done, money_in: [{method, cents}], open, stuck}`:
     - `jobs_done`: live jobs `status = 'done'` with `closed_at` in the day up to `at`
     - `money_in`: sum of `amount_cents` of those jobs per `payment_method`, order cash, card,
       check, zelle, venmo; methods with no job left out
     - `open`: board "Open now" rule: live, not done or canceled, unscheduled or scheduled at or
       before `at`
     - `stuck`: of those, `on_the_way` with `status_changed_at <= at - 60 minutes` (B14 rule)
   - `messaging.plan_evening_summaries() returns integer` (no grant; cron owner only): for each
     live business, target day = local date of the next 19:00 after `now()`, run_at =
     `(day + time '19:00') at time zone zone` (DST safe). Inserts the item when the business has
     no `messaging.evening_summary` item for that day (any state). A waiting item for that day
     that was never claimed (`tries = 0`) and is not yet due moves to the new run_at (time zone
     change, DST). Answers rows added. System work: no requester, no `platform.queue_kinds` row
   - `cron.schedule('plan-evening-summaries', '47 * * * *', ...)` (minute 47 is free; taken now:
     every minute, `*/10`, `5-55/10`, 17, 41, 03:41, 04:23, 04:53, 05:29)
   - `messaging.evening_summary(business uuid, day date) returns jsonb` (definer, `jovi_api`
     only, run from `db.asSystem`): skipped `not_found` (business gone), `already_sent` (row in
     `evening_summaries`), `too_late` (the local day already ended). Else inserts the
     `evening_summaries` row, then `messaging.record(business, holder, 'evening_summary', null)`
     for each `identity.permission_holder_ids(business, 'analytics.view_all')`, and answers
     `{outcome: ok, businessName, summary, notifications: [sent_answer...]}`. Safe to repeat

pgTAP: `supabase/tests/evening_summary.sql` (new); `business_isolation.sql` definer list gets
the new functions; `schema_rules.sql` covers the table.

## API (messaging module only)

- `application/queue-kinds.ts`: `eveningSummaryKind = defineQueueKind('messaging.evening_summary',
{ schema: z.object({ day: z.iso.date() }) })`
- `application/evening-summary-text.ts`: pure `eveningSummaryText(businessName, summary)`:
  - title `"<business name> today"`
  - body parts joined by `" · "`: `"5 jobs done"` (`"1 job done"`, `"No jobs done"`); when money
    came in `"$1,240 in: cash $800, card $440"` (`formatMoney`, trimZeroCents); `"3 open"`;
    `"1 stuck"` only when stuck > 0
- `application/evening-summary.ts`: handler `eveningSummary({ summaries, push, logger,
errorReporter })(item)`. A database error throws (queue retries). A failed push is logged and
  reported (no text in it), not retried: the center row stays. Logs businessId, day, outcome,
  reason and count only: never amounts, the business name or a person's id
- `adapters/db/evening-summary.repo.ts`: zod parse of the answer, `db.asSystem`
- `index.ts`: `queueHandler(eveningSummaryKind, messaging.eveningSummary)` in
  `messagingQueueHandlers` (no `app.ts` change)

## Routes

No route added or changed; no `openapi.yaml` change.

## Decisions (autopilot, small and reversible)

- "Owner only" (Edan #449) is checked by action, not role (`security/permissions.md`):
  holders of `analytics.view_all`, which only the owner role has in V0. The summary shows the
  whole business's money, the same right as daily revenue
- Sent every evening, also on a day with nothing done: the owner turns the category off in
  settings if not wanted. Quiet hours hold the push (center row stays), as every non-urgent send
- Counts up to the send time ("today so far"); a job closed after 19:00 is in no summary
- Planned ahead with an exact `run_at` (hourly planner) rather than a sweep at 19:00: one cron
  line for every time zone, and the queue retries a failed send
- A send that comes after the local day ended (worker down) is skipped `too_late`
- Center row has no numbers (no column for them); the push carries them
- Sources: product spec F7 (board days and "Open now"), F17, 8 (queue); v0-acceptance (stuck
  after 60 minutes); Edan on #449; B201 spec; ADR 0018
