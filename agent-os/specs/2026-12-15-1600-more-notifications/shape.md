# Shape: Owner hears when a job is taken (B72)

## What is already built (checked 2026-12-15)

| F17 line (product spec)                 | Status                                                                |
| --------------------------------------- | --------------------------------------------------------------------- |
| Tech: new job offer                     | done (B21, `messaging.notify_offers`)                                 |
| Tech: reminder before a job             | done (B93, `messaging.remind_scheduled_jobs`, pg_cron)                |
| Tech: change on my job                  | done (B85, `messaging.notify_job_changed` inside `jobs.edit_job`)     |
| Owner: job not taken in X min           | done (B93, `messaging.alert_unanswered_offers`, pg_cron)              |
| Owner: job handed back                  | done (B115, `messaging.notify_hand_back` inside `dispatch.hand_back`) |
| Center, settings, quiet hours           | done (B21, B74, B75, B141); pushes go through the outbox (B76)        |
| **Owner: job taken**                    | **this spec**                                                         |
| Owner: job closed with amount           | Out of scope (below)                                                  |
| Tech: cancel on my job                  | Out of scope (below)                                                  |
| Week closed, stuck job, evening summary | Out of scope (below, timers)                                          |

All ten categories are already in `notificationCategories`, `messaging.is_category`, settings
and the app's words (`notifications.category.job_taken`). No new category, route or table.

## Scope

When a tech accepts an offer, every person with `job.assign` in the business, except that tech,
gets one `job_taken` notification for the job (center row, and a push unless quiet hours hold
it). Same pattern as hand back (B115): a database door called inside the accept's transaction,
the push as a `NotificationSaved` outbox row that `messaging.pushSaved` already sends.

## Database (one new migration, `20261215170000_job_taken.sql`)

- `messaging.notify_job_taken(business uuid, job uuid, tech uuid) returns integer`, granted to
  no one: for each `identity.permission_holder_ids(business, 'job.assign')` except the tech,
  `messaging.record(..., 'job_taken', job)` (honors the setting), then
  `messaging.queue_pushes` (honors quiet hours: urgent jobs still push). Answers rows written
- `dispatch.accept_offer` replaced (copy of `20261215102500_hand_back.sql`): calls
  `notify_job_taken` only on the first accept (`mine.answer is null` and the job was given). A
  repeat accept, a `taken` or `not_found` answer notify no one
- Direct assign (`dispatch.assign_job`) does not notify: the office did it itself
- Not security definer, so it is not in `business_isolation.sql`'s definer/grant lists; its
  grants (no role can run it) are checked in `supabase/tests/job_taken.sql`

## API (`apps/api/src/modules/dispatch`)

- `acceptOffer` gets `outbox` and calls `outbox.deliverDue(REQUEST_DELIVER_MAX)` after an
  `accepted` answer, like `handBackJob`, so the owner's push goes now (the 10 s timer is the
  fallback). The route's answer does not change. No contract change

## Out of scope

- **Job closed with amount (owner)**: no `JobClosed` event is published yet, and the database
  path means replacing `jobs.close_job` (jobs module, money) while PR #275 is open in jobs. Also
  needs `notifications_page` to answer the amount for owners only (B141 says rows carry no
  amount). Follow-up row: notify in `jobs.close_job` like `notify_job_changed`, amount for
  `job.view_all` + money holders only
- **Cancel on my job (tech)**: nothing can cancel a taken job today: `jobs.cancel_job` and
  `dispatch.assign_job` work only on `new` and `offered`, and a tech closing as canceled is the
  tech's own action. Comes with the feature that lets the office cancel or take back a taken job
- **Week closed, stuck job, evening summary**: timer or period based. B201 moves scheduled sends
  onto the work queue; build them there. Week closed also needs a `WeekClosed`/settlement door
  in ledger (not published)
- Push text and the real push adapter (B73, blocked on Expo credentials)
