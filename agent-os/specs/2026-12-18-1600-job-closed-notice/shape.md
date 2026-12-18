# Shape: Job closed notice, amount for money rights only (B218)

## Source

- Product spec F17 "Owner: ... job closed (with amount)"; 6 Flows, owner: "close (notified with
  amount, can edit or approve)"; 8.6 matrix: "Balances and settlements" is the money right
  (dispatcher V2: sees all jobs, no money)
- Issue #294, Edan 2026-12-18: "The closed amount is shown only to people with money rights;
  others get 'Job #1042 closed'"
- B72 (`2026-12-15-1600-more-notifications`) Out of scope: "notify in `jobs.close_job` like
  `notify_job_changed`, amount for `job.view_all` + money holders only"; B141 (rows carry no
  amount, the page adds words read live)

## Scope

When a job is closed **done**, every person holding `job.view_all` in the business, except the
person who closed it, gets one `job_closed` notification for the job (center row; a push unless
the setting is off or quiet hours hold it). The center row reads:

- money right (`balance.view_all`, checked when the center is read): "Job #1042 closed · $185.00"
- no money right: "Job #1042 closed"
- the job deleted since, or the caller lost `job.view_all`: "Job closed" (category words)

The amount is never stored on the notification and never in a push: the page reads the job's
amount live, so a corrected amount shows the new one and a lost money right hides it at once.

## Database (one new migration `<ts>_job_closed_notice.sql`, no table change)

- `messaging.notify_job_closed(business uuid, job uuid, closer uuid) returns integer`, invoker,
  granted to no one: for each `identity.permission_holder_ids(business, 'job.view_all')` except
  the closer, `messaging.record(..., 'job_closed', job)` (honors the setting), then
  `messaging.queue_pushes` (honors quiet hours, urgent jobs still push). Answers rows written.
  Same pattern as `notify_job_taken` (B72)
- `jobs.close_job` replaced (copy of `20261214040000_close_job.sql`, whole): a done close calls
  `notify_job_closed(business, job, auth.uid())` after the ledger move. A customer-canceled
  close, a refused close (`not_found`, `illegal`) and an idempotent replay (the API answers it
  from the stored key, the function never runs) notify no one
- `jobs.closed_notice_seen_by_caller(business uuid, job uuid) returns jsonb`, invoker, granted
  to no one: `{number, amount_cents}` for a live job of a business the caller is in and holds
  `job.view_all` in; `amount_cents` only when the caller also holds `balance.view_all` and the
  job is `done`, else null. Null for anyone else
- `messaging.notifications_page` replaced (same signature and grants, copy of
  `20261214235500`): each row adds `job_number` and `amount_cents`, from the door above for
  `job_closed` rows, null for every other category

## API

- Contract `listedNotificationSchema` grows two nullable fields: `jobNumber` (int) and
  `amountCents` (Cents). Same route, access and errors. `pnpm contract` updates `openapi.yaml`
- `messaging` `notifications.repo.ts` `page` parses `job_number` and `amount_cents`
- `jobs` `closeJob` gets `outbox` and calls `outbox.deliverDue(REQUEST_DELIVER_MAX)` after a
  done close answered `closed` (not `repeat`, not canceled), like `cancelJob`, so the push goes
  now (the timer is the fallback)

## App

`apps/mobile/src/features/notifications/inbox.ts` `rowTitle`: a `job_closed` row with a number
reads `notifications.jobClosed` ("Job #{number} closed"), with an amount
`notifications.jobClosedAmount` ("Job #{number} closed · {amount}", `formatMoney` with cents,
like the design's "Settle-up ready · $112.00" row). No number: the category words. No new
screen; subtitle (business name) unchanged.

## Decisions (autopilot, small and reversible)

- **Money right = `balance.view_all`**: the 8.6 row "Balances and settlements" is the only money
  row the dispatcher lacks while seeing all jobs
- **Who hears**: `job.view_all` holders (the owner in V0), not the closer. A tech never gets one
- **Read live**: amount and number come from the job when the center is read, not stored

## Out of scope

- **Customer-canceled close**: F17 says "job closed (with amount)"; whether a canceled close also
  notifies the office is a product call (question for Edan)
- Push text on the lock screen (B73, Expo credentials): pushes carry ids only, never the amount
- Owner cancel "Job no longer available" (#294 answer 2): its own backlog row
