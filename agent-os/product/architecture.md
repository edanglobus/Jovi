# Architecture

A modular monolith: one API, split into closed modules with clear doors. Simple to run now, and
any module can move to its own service later without rewriting the rest.

## Repo map

```
apps/
  api/                 Hono API (one Docker image on Cloud Run)
    src/platform/      Generic plumbing: config, logger, events, http. Knows no business rules
    src/modules/<m>/   One folder per business module: domain/, application/, adapters/. index.ts is the only door
    src/integrations/<vendor-kind>/   Port + adapters + fake. index.ts is the only door
  mobile/              Expo app (iOS, Android), owner + tech
    src/app/           Routes only (Expo Router). Thin: they compose features
    src/features/<f>/  Screens, hooks and API calls for one feature. index.ts is the door
  web/                 Owner web: React + Vite single page app, billing only here (ADR 0016)
    src/routes/        Routes only (TanStack Router). Thin: they compose features
    src/features/<f>/  Pages, hooks and API calls for one feature. index.ts is the door
packages/
  shared/              zod schemas, API contract + typed client, money and time helpers,
                       permissions, constants; re-exports the design tokens
  tokens/              design tokens (DTCG JSON -> Tailwind v4 theme.css + tokens.ts), AA
                       contrast check; pure data, imports nothing (B338)
  ui/                  React Native components (mobile only), names match Figma
supabase/migrations/   SQL migrations (one schema per module)
infra/terraform/       All cloud resources as code (Cloud Run, Supabase, secrets, backups)
design/                Figma exports per feature, the picture an agent checks before UI work
agent-os/              Product, standards, specs, decisions, learnings
```

## Modules

| Module    | Owns                                             | Publishes                                                                                        |
| --------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| identity  | businesses, users, roles, permissions, invites   | TechnicianAdded                                                                                  |
| customers | customers, addresses, history                    | CustomerCreated                                                                                  |
| jobs      | job types, create, status, close, estimates      | JobCreated, JobStatusChanged, JobClosed, JobMovedOnTheWay (trigger, B128), JobDone (B126, B717)  |
| dispatch  | offers to techs, accept, fallback                | OffersSent, JobAccepted, OfferExpired                                                            |
| ledger    | split, balances, settlements (append-only)       | SettlementClosed                                                                                 |
| messaging | notification center, settings, push, email       | MessageDelivered; queue items review_request, stuck_job_alert (B201), evening_summary (B294)     |
| analytics | monthly totals, insights, export                 | nothing (listens only); queue item export_jobs (B173)                                            |
| files     | job files (photos, receipts): rows, signed links | nothing yet                                                                                      |
| support   | feedback from the help screen (B327)             | FeedbackSent (outbox; its own listener emails SUPPORT_EMAIL)                                     |
| documents | invoices: lines, versions, paid mark, undo, PDF  | InvoiceSent (outbox, no listener); queue items email_invoice (B410), invoice_email_failed (B451) |
| billing   | plans, paid features, use; admin (B681, B848)    | PaidFeatureDayFull (B679), AdminChangeSaved (B681): outbox; its own listeners email us           |

Estimates (V0 light F16, B332) live in `jobs`: they price the job, and approval writes its
quoted price. The customer decides by email link, or the owner marks it by hand (B385), even a
draft never sent. Events `EstimateSent` (messaging emails the link, B333), `EstimateDecided` (outbox, no listener).

Paid features (B677) are data: `billing.take` is the one check before a call that costs us money. `app.ts` wraps
the port with it, so modules get only the counted one (address search, B678). Customer emails are counted in
`messaging` and finished job photos in `files` (B684): counted, never stopped by a plan or a number. Paying for
a plan (F13, `SubscriptionChanged`; its screens only in `apps/web`) joins `billing` later.

Later modules, added when their feature starts: `import` (F12, `ImportCompleted`), `inventory` (F14, `StockLow`), `trade-packs`
(job types and custom fields as data). Data model and storage buckets:
`reference/product-spec.md` section 8.

## Rules (checked by `pnpm boundaries`)

- A module owns its tables (its own Postgres schema). No other module reads them. In the
  database a module's door is its definer functions: another module's function may call them
  (create job calls `customers.save_for_job` in its transaction), never its tables.
  Analytics reads jobs only through `jobs.closed_in` (B26), `jobs.closed_rows_in` (B177), and for
  the owner's Insights (B458) `jobs.insight_rows_in` (closed jobs with area, start and cancel kind,
  never the cancel text), `jobs.booked_in` (open jobs by start, with the split percents) and
  `identity.was_member` (a tech now or before). For customers who come back (B464) also
  `jobs.done_by_customer`, `jobs.customers_with_open_job` and `customers.contacts_of` (name and
  phone, never an erased customer). For a tech's own month and week (B459) also
  `jobs.closed_by_tech_in` (one tech's closed jobs with what each one paid, no customer).
- Locks on one job go in one order: the job row first (`jobs.dispatch_view`), then its offers,
  so two changes to the same job never deadlock (B13).
- Modules talk through another module's `index.ts` or through domain events. Nothing else.
- Business code depends on ports (interfaces), never on a vendor SDK.
- `platform/` never imports a module. Packages never import apps. Apps never import each other.
- The web and the phone app share logic, contract and tokens through `@jovi/shared`, never
  screens. The web never imports React Native, Expo or the phone door `@jovi/ui`; it may use
  the web door `@jovi/ui/web` (`packages/ui/src/web`, Tailwind v4 + shadcn on Base UI, ADR 0022).
- All business logic lives in the API. The app never writes to the DB directly.

## Flow of one action

```
App -> HTTP /v1/... -> middleware: requestContext -> auth -> requirePermission
    -> adapters/http route (zod) -> application use case -> domain rules
    -> adapters/db repo write + outbox event (same transaction)
    -> after commit: outbox deliverer (platform/outbox.ts; right away and a 10 s timer,
       retries with backoff) -> event bus -> listeners in other modules (idempotent)

Slow work (B172, B200, B224, B225): use case -> enqueue(query, kind, ...) in the same transaction
    (platform/queue.ts; defineQueueKind names the payload schema, the kind's action is a
    platform.queue_kinds row that platform.enqueue reads and checks live; claim_queue checks the
    requester again and drops the row if the right is gone) -> queue worker (10 s timer) -> one queueHandler per kind, outside any
    transaction (idempotent, 5 minute limit with a signal, 5 tries, then parked)
```

Errors and logs: every request gets a `requestId` and a request logger; one error handler maps
errors to `{ error: { code, message, requestId } }`, logs them and reports 5xx to Sentry. See
`standards/global/errors.md` and `logging.md`.

Example: `JobClosed` makes messaging send the review request. A new feature is a
new listener, not a change to jobs. Money is the exception: close writes the tech's ledger move
in its own transaction through the ledger's database door (`ledger.record_job_close`, B16), so
no money waits between two commits. The month summary `analytics.monthly_stats` (B177) is
money-like derived data too: triggers on `jobs.jobs`,
`jobs.job_parts` and `identity.businesses` recount the month in the same transaction (close,
cancel, correction, soft delete, time zone change), not a `JobClosed` listener.
Center notifications work the same way: the action's transaction writes them through
messaging's database doors (`messaging.notify_job_changed`, `notify_job_taken`,
`notify_job_closed` (B218), `notify_offer_canceled` (B219), `notify_new_device_login` (B262,
called by `audit.record_login`)), and the push waits as a `NotificationSaved` outbox row.
The "on the way" email (B128): trigger `jobs.queue_on_the_way` on `jobs.job_events` writes
`JobMovedOnTheWay` {jobId, eventId} in the move's transaction; messaging's listener reads
`messaging.on_the_way_email` (asSystem) and sends through the email port after commit.
A move with no message is marked in `messaging.untold_moves`, at once by the trigger or after the try by the
listener; `getJobWork` and `getJobDetail` answer it as `customerNotTold` (B686).
The receipt (B126) goes out only when the owner sends it (B717): `messaging.ask_receipt` writes `JobDone`
with a new `sendId`; the listener reads `messaging.receipt_email` and links `GET /r/{token}` (a sealed
token, `messaging.receipt_page`, asSystem, 7 days from the close or the last send, closed once the customer's email is another one). The close sends none.
The estimate email (B333): `jobs.send_estimate` writes `EstimateSent`; the listener reads
`messaging.estimate_email` and links `/e/{token}` (one version, and the hash of the address it was mailed to: once the
customer's saved email is another one the link is closed, B533). GET shows `messaging.estimate_page`; only
the POST decides, through `jobs.decideEstimate` (app.ts). `jobs.save_estimate_decision` tells the `job.view_all`
holders and the tech in its own transaction, through the door `messaging.notify_estimate_decided`.
A job's link (B654, ADR 0024): `/j/{token}` for a person with no login. GET shows `dispatch.job_link_page`; the POSTs
`accept` and `decline` run `accept_job_link` and `decline_job_link`, and the first right 4 digits tie one browser by cookie.
In that browser the job shows until it is closed (B655): `status` runs `move_job_link`, `give-back` runs `give_back_job_link`.
A link for anyone (B663) opens the same `/j/{token}`: `ask` runs `ask_for_job`, `withdraw` runs `withdraw_ask`, and nobody takes the job there.
Someone can put that job in their own business (B661, ADR 0026), with a one-time code: POST `/v1/passed-jobs/look` and `/take`.
`dispatch.passes` ties the two jobs. The copy is the receiver's own job behind a wall: what the sender decides is refused there with
409 `passed_job`.
How an email ended (B532): the listener, or the queue item `messaging.estimate_email_failed` that a trigger
on `platform.outbox` plans when `EstimateSent` fails for good, runs `messaging.settle_estimate_email`. It marks
the estimate through `jobs.mark_estimate_email` and tells each `job.view_all` holder once.
`jobs.resend_estimate` writes another `EstimateSent`, only when a mark is there.
Every customer email has the owner's login email as `Reply-To` (B722): the listener reads `messaging.reply_address`
(asSystem) right before the send. A retry the provider calls `already_sent` counts as sent, for messaging only.
The review request (B127, B201): trigger `jobs.plan_review_request` plans a
`messaging.review_requests` row and a `messaging.review_request` queue item {jobId} 2 hours after
the close; the queue handler reads `messaging.review_request_email` (asSystem, 24 hours at most).
A close that skipped Arrived (B508) sends neither: both triggers ask `jobs.close_tells_customer`.
The stuck job alert (B201): trigger `jobs.plan_stuck_alert` plans a `messaging.stuck_job_alert`
queue item 60 minutes after the move on the way; the handler runs `messaging.alert_stuck_job`
(job_stuck to each `job.assign` holder once, `NotificationSaved` for the push).
A job a tech adds (B435): `jobs.add_own_job` plans a `messaging.job_added` queue item {jobId} for 20
seconds later, when the undo ends; the handler runs `messaging.tell_job_added` (job_added to each
`job.view_all` holder but the adder; skipped when undone).
Unpaid in the job lists (B564): `jobs` reads `documents` only through the door `documents.unpaid_invoices`
(granted to no one), once per list, for the businesses where the caller holds `job.close`.
Money to act on (B463): `analytics.money_to_act_on` reads the unpaid invoices' send times through the door
`documents.unpaid_sent` (over `unpaid_invoices`) and the last sent estimates through `jobs.last_estimates`.
The Jobs table's `estimateWaiting` (B594) reads the same `jobs.last_estimates`, so both name the same jobs.
Unpaid on Today (B590): `jobs.unpaid_waiting`, part of `jobs.board`, reads the same door `documents.unpaid_sent`.
A failed invoice email (B451): a trigger on `platform.queue` plans a `documents.invoice_email_failed`
item {invoiceId, emailId} when a `documents.email_invoice` item is parked; it, a refused email and a too big PDF run
`documents.settle_invoice_email`, which marks the invoice and tells each `job.view_all` holder once
through the door `messaging.notify_invoice_email_failed`. Messaging's
queue handlers leave through `messagingQueueHandlers` in its `index.ts`.
The evening summary (B294): hourly pg_cron plans a `messaging.evening_summary` item {day} for
19:00 business time; the handler runs `messaging.evening_summary` (owners by `analytics.view_all`)
and pushes the words itself (facts never go through the outbox). The settle-up day reminder (B809) works the
same way at 17:00 on the business's settle-up day: `messaging.settle_up_reminder`, to who may settle up.
Large exports (B173): `analytics.start_jobs_export` saves an `analytics.exports` row and an
`analytics.export_jobs` queue item {exportId} (action `export.run`, so the requester is checked
again at claim); the handler (`analyticsQueueHandlers`) builds the same workbook as `exportJobs`
as the requester, saves it with the secret-key `StorageWriter` and runs
`analytics.finish_export`, which writes the requester's `export_ready` notice
(`NotificationSaved` for the push, fixed words, no link).
