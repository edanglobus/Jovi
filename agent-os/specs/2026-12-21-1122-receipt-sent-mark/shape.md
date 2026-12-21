# Shape: Past job timeline marks "receipt sent" (B319)

## Scope

Backlog row B319, B316's Out of scope line: the Closed line of Past job's Timeline card reads
"Closed · receipt sent" when the receipt email went out, as design 73:4165 draws it
(`design/mobile/owner-companion-history-and-export/history-and-export-past-job-read-only.png`;
268:9504 keeps the same Timeline). Sources: product spec F6 (receipt email in the business's name,
only when the customer gave an email), product spec 1 (every job saved with its receipt), F3
(status changes saved with time).

**What exists**: B126 sends one receipt email per done job (`sendReceipt`, JobDone listener) but
saves nothing about it: the send is only logged. B316's `getJobMoney` and `timelineLines`.
**What is missing**: a saved "receipt sent" fact, and a way for Past job to read it.

## Data (new migration, one new table)

The send state does not exist yet, so it needs one small table. Nothing else changes.

- `messaging.receipt_sends`: `id`, `business_id`, `job_id`, `sent_at` (UTC), `created_at`;
  unique `(business_id, job_id)` (done is final: one receipt per job); foreign key
  `(business_id, job_id)` to `jobs.jobs`. RLS on, no policy, no grant to any role (like
  `messaging.review_requests`); audit trigger and `audit.columns` rows (none personal). Rows are
  only added, never changed
- `messaging.mark_receipt_sent(business, job)`: definer, `search_path = ''`, insert `on conflict
  do nothing` (a retried send marks once, keeping the first time). Executed by `jovi_api` only
- `messaging.receipt_sent_at(business, job)`: door of messaging, the time or null. Granted to no
  one; only `jobs.job_money` calls it
- `jobs.job_money` replaced (`create or replace` in the new file, the merged one is untouched):
  same checks and answer plus `receipt_sent_at`

## API

- Messaging: `ReceiptRepo.markSent(businessId, jobId)`; `sendReceipt` calls it after
  `email.send` succeeds, never when skipped (no email, not found) or failed and not retried.
  A failing mark throws so the outbox retries; the retry carries the same idempotency key, so the
  customer still gets one email. The fake repo keeps marks in memory
- Jobs: `JobMoneyRepo` maps `receipt_sent_at`; `getJobMoney` passes it through

## Route (contract change, no new route)

`getJobMoney` (`GET /v1/jobs/{jobId}/money?businessId=`, access `job.view_all`, errors as B316):
`jobMoneySchema` gains `receiptSentAt: z.iso.datetime().nullable()`, "when the receipt email
went out; null when none was sent (no email, failed, or closed before B319)". Additive. The field
is required in the type, so adding it alone breaks typecheck of the API mapper and the phone
fixtures (commit hook): `test-writer` adds it to `jobs.ts` with the red tests and runs
`pnpm contract`.

## Phone (`apps/mobile/src/features/past-job`)

- `timelineLines(job, timeZone, receiptSentAt)`: the done line reads
  `pastJob.timeline.closedReceiptSent` ("Closed · receipt sent") when `receiptSentAt` is set,
  else "Closed" as before. Time stays the close time
- `PastJobScreen` passes `money.data?.receiptSentAt ?? null` from `useJobMoney` (no new call):
  while money loads or fails, the line reads "Closed"

## Decisions (small, reversible)

- A read on `getJobMoney` instead of `getJobDetail`: only done jobs have a receipt, and Past job
  already reads it; the web drawer and Owner job don't change
- No backfill: jobs closed before B319 read "Closed" (no saved fact to backfill from)
- No "receipt not sent" or "failed" wording: the design draws only the sent case

## Out of scope

See `acceptance.md`.

## Touches

`packages/shared/src/contract/jobs.ts`, `apps/api/src/modules/messaging`,
`apps/api/src/modules/jobs`, `supabase/migrations` (new table `messaging.receipt_sends`,
functions `messaging.mark_receipt_sent`, `messaging.receipt_sent_at`, `jobs.job_money` replaced),
`apps/mobile/src/features/past-job`. Tables changed: `messaging.receipt_sends` (new). Tables
read: `jobs.jobs`, `jobs.job_parts`, `messaging.receipt_sends`.
