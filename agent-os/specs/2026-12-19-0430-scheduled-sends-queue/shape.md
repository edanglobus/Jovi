# Shape: scheduled sends move onto the work queue (B201)

## Scope

Backlog B201, from B172's Out of scope. Product spec 8: "Job queue for scheduled sends (review
request, stuck alerts, WhatsApp after 60 s)". B172 built the queue (`platform.queue`, worker in
`platform/queue.ts`, hardened by B200, B224, B225, B248). This slice adds its first message kinds:

1. **Review request** (B127): today a pg_cron sweep every 10 minutes writes `ReviewRequestDue`
   to the outbox. Now the close plans one queue item that runs 2 hours after the close
2. **Stuck job alert** (F3, F17, v0-acceptance "on the way for more than 60 minutes is marked
   stuck"): new. Moving a job on the way plans one queue item that runs 60 minutes later; if the
   job is still on the way since then, each person who assigns jobs gets one `job_stuck`
   notification (center row, push through the existing `NotificationSaved` outbox listener)
3. **Follow-up from B127 (#424)**: never-queued `messaging.review_requests` rows older than
   24 hours stay in the `review_requests_due` partial index forever. The sweep and its index go
   away; rows are queued when they are planned, so no row waits

Evening summary is not built: its time of day and content are not in the product docs (Out of
scope, question for Edan).

## Flow

```
close done -> jobs.job_events (to_status done) -> jobs.plan_review_request (unchanged)
  -> door messaging.plan_review_request(business, job, closed_at) (replaced): review_requests row
     with queued_at = now(), and one platform.queue row kind 'messaging.review_request',
     payload {jobId}, run_at closed_at + 2 h, requested_by null (system work)
  -> worker -> messaging handler -> messaging.review_request_email (unchanged) -> email port

on the way -> jobs.job_events (to_status on_the_way) -> new trigger jobs.plan_stuck_alert
  -> door messaging.plan_stuck_alert(business, job, since): one platform.queue row kind
     'messaging.stuck_job_alert', payload {jobId}, run_at since + 60 min
  -> worker -> messaging handler -> messaging.alert_stuck_job(business, job) (jovi_api):
     still on the way for 60 minutes? one job_stuck notification per job.assign holder with the
     category on, NotificationSaved outbox row for each that pushes now (messaging.queue_pushes)
  -> outbox -> existing pushSaved listener
```

`apps/api/src/modules/jobs`, `customers`, `files` and `integrations/storage` stay untouched
(open PRs #446 and #403). The jobs trigger and door live in the jobs schema through new
migrations, like B126 and B127. API wiring: messaging exports its queue handlers through
`index.ts`; `app.ts` adds them to the worker's `handlers` list (#403 adds its own entry to the
same list: keep both on merge).

## Database (new migrations, after 20261219181000)

1. `20261219182000_notifications_one_stuck.sql` (index on an existing table, own file):
   `create unique index if not exists notifications_one_stuck on messaging.notifications
(job_id, user_id) where category = 'job_stuck'` (as `notifications_one_not_taken`)
2. `20261219182100_review_request_queue.sql`:
   - `messaging.plan_review_request(business, job, closed)` replaced (same signature, definer,
     granted to no one): inserts the review_requests row with `queued_at = now()` and, only when
     the row is new (`on conflict do nothing ... returning`), one `platform.queue` row
     (`business_id`, kind `messaging.review_request`, payload `{jobId}`, `run_at = closed + 2 h`).
     Inserts directly (system work, no requester; no `platform.queue_kinds` row, so no caller can
     add the kind, as B174)
   - Rows planned before: each `queued_at is null` row closed in the last 24 hours gets a queue
     item with `run_at = greatest(closed_at + 2 h, now())` and `queued_at = now()`. Older ones
     stay as they are (never sent, now in no index)
   - Waiting `ReviewRequestDue` outbox rows become queue items (`run_at = now()`) and are deleted
     from the outbox, so none is left without a listener
   - `cron.unschedule('queue-review-requests')`; `drop function messaging.sweep_review_requests()`
3. `20261219182200_drop_review_requests_due.sql` (index change on an existing table, own file;
   DROP noted in the PR): `drop index if exists messaging.review_requests_due`. Nothing reads by
   it any more
4. `20261219182300_stuck_job_alert.sql`:
   - Door of jobs `jobs.stuck_since(business, job) returns timestamptz` (definer, stable,
     granted to no one): the job's `status_changed_at` when it is live, `on_the_way` and changed
     at least 60 minutes ago (the B14 `stuck` rule), else null
   - Door of messaging `messaging.plan_stuck_alert(business, job, since)` (definer, granted to no
     one): one queue row, kind `messaging.stuck_job_alert`, payload `{jobId}`,
     `run_at = since + 60 min`
   - Trigger `jobs.plan_stuck_alert` after insert on `jobs.job_events` when
     `to_status = 'on_the_way'`: calls the door with the job's `status_changed_at` (event time
     as fallback, like B127). Added to the trigger list in `supabase/tests/on_the_way_email.sql`
   - `messaging.alert_stuck_job(business, job) returns jsonb` (definer, `jovi_api` only): when
     `jobs.stuck_since` is null answers `{outcome: skipped, reason: not_stuck}`; else for each
     `identity.permission_holder_ids(business, 'job.assign')` with `job_stuck` on (settings
     default on) and no `job_stuck` row for this job yet, `messaging.record(..., 'job_stuck',
job)`; then `messaging.queue_pushes` for the rows that push now (quiet hours held rows get
     none, B75). Answers `{outcome: ok, notifications: n}`. Safe to repeat (unique index)
   - Jobs already on the way before this migration get no item

pgTAP: `supabase/tests/scheduled_sends_queue.sql` (new); `review_request_email.sql` lines for
the sweep and cron job are replaced (see acceptance); `business_isolation.sql` definer list
gets the new functions.

## API (messaging module only)

- `application/queue-kinds.ts`: `defineQueueKind('messaging.review_request', { schema: {jobId
uuid} })` and `defineQueueKind('messaging.stuck_job_alert', ...)`, same schema
- `sendReviewRequest` becomes a queue handler `run(item)`: `businessId` from the item, `jobId`
  from the payload. Same skips, text, idempotency key, logs and errors as B127: `unavailable` or
  a database error throws (the queue retries, parks after 5 and reports), `rejected` and
  `not_allowed` are logged and reported, not thrown. The `ReviewRequestDue` event type and its
  `subscribeMessaging` line go
- `alertStuckJob` handler: calls `messaging.alert_stuck_job` through a repo (`db.asSystem`);
  a database error throws; logs jobId, outcome and count only
- `index.ts` exports `messagingQueueHandlers(messaging)` (two `queueHandler` entries); `app.ts`
  passes them to `createQueueWorker`

## Routes

No route added or changed; no `openapi.yaml` change.

## Decisions (autopilot, small and reversible)

- Plan at the event, not by sweep: the queue's `run_at` is the schedule (product spec 8), so no
  cron job and no index of waiting rows. Review request keeps its table for "one per job" and
  history; `queued_at` now means planned
- Stuck alert goes to `job.assign` holders (the people who can act on it; same group as "job not
  taken"), once per job and person (unique index): a job that goes on the way again after a give
  back gets no second alert
- No `platform.queue_kinds` row for either kind: system work only, no caller adds them (B174)
- A deploy that runs migrations before the new API is live leaves items with no handler for a
  few minutes; they retry with backoff (30 s to 4 min) and the review window is 22 hours, so
  nothing is lost unless the old API runs for more than ~8 minutes (then the item parks and is
  reported)
- Sources: product spec 8 and 8.5, F3, F6, F17; v0-acceptance (stuck after 60 minutes); B127
  and B172 specs; ADR 0018 (timed work writes rows in SQL, the API makes outside calls)
