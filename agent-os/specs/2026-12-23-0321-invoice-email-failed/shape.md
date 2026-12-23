# Shape: an invoice email that failed for good (B451, API)

Today only the error log knows. The customer got no invoice, and no receipt either (B410 skips it once
an invoice email was asked for). Now the invoice says so, and the owner gets a notice. Screens: B336.

## What "failed for good" is

| How                                                     | Today                     | Who writes the mark                    |
| ------------------------------------------------------- | ------------------------- | -------------------------------------- |
| 5th try fails (`queue_failed` parks the item)           | parked, error log         | a trigger plans a second queue item    |
| Worker died on the 5th try (`claim_queue` parks it)     | parked, error log         | the same trigger: no handler runs then |
| Provider refuses the email or our key (not tried again) | item is `done`, error log | the handler, at once                   |
| Skipped: customer erased, business closed, replaced     | item is `done`            | nobody: this is not a failure          |

The refusal has no 5 tries but the same end, so it counts. It is the common case (a wrong address).

## The mark

- `documents.invoices` gains `last_email_id uuid` (the newest email asked for) and `email_failed_at
timestamptz`. Neither is personal (`audit.columns`). `keep_invoice_frozen` lets both move after the send
- **Only the newest email counts**: a late failure or success of an older one changes nothing. An invoice
  whose email was queued before this ships has no `last_email_id`: any of its emails counts
- **Set** once per email, when the invoice is `sent` or `paid` and its customer is not erased
- **Cleared** by a resend, in its transaction (a 429 keeps the mark), and when the newest email goes out
  after all, so also when ops run `platform.rerun_queue_item` and it works. A rerun that fails again keeps
  the first time and tells nobody twice
- The mark alone does not move `updated_at` (the trigger's `when`): it is in the answer, and a jump after
  `sentAt` would tell what the mark hides (below)
- A failed resend is a new email: marked again, and one new notice, as the owner thinks it was fixed

## Contract

- `invoiceSchema.emailFailedAt`: UTC or null, on every invoice answer. In the contract now; the repo
  answers null until the build. No reason: that is for ops. No new route or error code
- Category `invoice_email_failed`: audience `owner`, its own switch, push channel `jobs`, listed after
  `job_added`. `test-writer` adds it with its words and runs `pnpm contract`
- Words, the same three places as `job_added` (both `i18n/en.ts`, `integrations/push/words.ts`):
  **"Invoice email failed"**. The row adds the job type as every row does; a tap opens the job. The row
  has no customer, address, amount or invoice number, and neither does the queue item, push or log

## Who sees what

- **Notice**: everyone with `job.view_all` in the business, also when they sent the invoice themselves: it
  fails minutes later, in the background. Switch and quiet hours work as for any category
- **Tech who holds the job**: no notice (category is for owners). `emailFailedAt` on the invoice, wherever
  they may read it, and they may resend as today
- **Tech who added the job** (B435): always null, whatever email they typed. It goes to the saved address:
  a mark, or none after a bad address, would tell whether the business knew the customer. The whole
  answer is the same for a new and a known customer. The owner has the notice and the mark
- **Replaced version**: null, the newer version is the one to send
- **Erased customer**: `emailFailedAt` is null, there is nothing left to resend. Old notices stay: they
  name nobody

## Inside

- One migration, `20261223221000_invoice_email_failed.sql`. Changed functions start from their newest text:
  `keep_invoice_frozen`, `resend_invoice` (`20261223201000`), `invoice_answer` (`20261223213200`),
  `queue_invoice_email` (`20261223070000`), `messaging.is_category` (`20261223213300`)
- `queue_invoice_email` saves the new id as `last_email_id` itself, so `send_invoice` stays untouched
- **Trigger** on `platform.queue`, after update of `state`, only when a `documents.email_invoice` item
  becomes `parked`: inserts one `documents.invoice_email_failed` item {invoiceId, emailId}. It only plans:
  an error in it would stop `claim_queue`, and so the queue of every business
- **`documents.settle_invoice_email(business, invoice_id, email_id, failed)`**: `jovi_api`, no caller (42501
  with one). One update decides (set or clear); a mark it really set calls the door
  `messaging.notify_invoice_email_failed(business, job)` in the same transaction, so the notice is written
  once with no new index. The door works as `tell_job_added`: `record` per holder, `queue_pushes`; granted
  to no one. It locks the job first (`jobs.lock_for_notice`), in the order of a resend, as the notice's
  foreign key would lock it after the invoice and the two could deadlock. Answers `{outcome: failed, notifications} | {outcome: cleared} | {outcome: unchanged}`
- API: `InvoicesRepo.settleEmail`. `email-invoice.ts` calls it after a sent email (failed false) and after a
  refusal (failed true); an error there throws, and the retry has the same key and body, so the customer
  gets one email. The new kind's handler calls it with failed true. Logs ids, outcome and count
- Neither kind has a `platform.queue_kinds` row, so no caller can add one

## Decisions (autopilot, small and reversible)

- The receipt rule stays: no receipt after a failure, the resend is the cure (question for Edan below)
- "Failed" can be wrong once: a worker that died right after the send, or settling that
  fails on the 5th try after a good send. A resend then sends a second copy
- Parked items from before this ships get no mark: the pilot has not started

## For B336

- Show the mark with Resend, and offer Resend only for a `sent` or `paid` invoice. On 409 `sent_as_paid` offer a new version instead
- `getJobInvoice` answers a draft fix when there is one, and a draft has no mark: the failed copy is behind
  `previousVersionId`

## Questions for Edan

- Should the tech who sent the invoice get a notice too? Built: owner only, the tech sees it on the invoice
  (not on a job they added)
- Should a done job send its receipt when the invoice email failed? Built: no, the owner resends
