# Acceptance: an invoice email that failed for good (B451)

Each line becomes one test with the same words. Rules: `shape.md`. "Failed email": the newest email of a
sent invoice whose queue item was parked, or that the provider refused.

## The mark (pgTAP, `supabase/tests/invoice_email_failed.sql`)

- [x] Given a sent invoice, when its email item fails the 5th time in `queue_failed`, then one `documents.invoice_email_failed` item is planned with the invoice and email ids only; the first 4 failures plan none
- [x] Given an email item whose lease ran out on the 5th try, when `claim_queue` parks it, then the same item is planned
- [x] Given a parked item of another kind, when it is parked, then nothing is planned
- [x] Given a sent or a paid invoice, when its newest email is settled as failed, then `email_failed_at` is set and nothing else on the frozen invoice changes
- [x] Given a sent invoice, when the mark is set or cleared by settling, then `updated_at` stays, and any other change still moves it
- [x] Given a resend was asked for after it, when the older email is settled as failed or as sent, then the invoice does not change and nobody is told
- [x] Given an invoice emailed before this shipped (no `last_email_id`), when its email is settled as failed, then it is marked
- [x] Given an invoice that was replaced, or whose customer was erased, when its email is settled as failed, then it is not marked and nobody is told
- [x] Given a failed email, when the invoice is replaced by a new version, then the old version answers null
- [x] Given a failed email, when a person resends, then the mark is null in the answer and on the row, and the new email is the newest
- [x] Given a failed email, when its parked item is rerun by ops and settled as sent, then the mark is cleared
- [x] Given a failed email, when its item is rerun and parked again, then the mark keeps its first time
- [x] Given a failed email, when the parked item is deleted after 30 days, then the mark stays
- [x] Given an email that went out at the first try, when it is settled as sent, then the invoice row is not written

## The owner's notice (pgTAP, same file)

- [x] Given a business with an owner and a tech, when an invoice email fails, then each `job.view_all` holder gets one `invoice_email_failed` notice with the job, also the one who sent it, and the tech gets none
- [x] Given a failed email, when it is settled as failed again (a second run or a rerun), then no second notice is written
- [x] Given a failed email, when a resend fails too, then one more notice is written
- [x] Given an owner who turned the category off, when an email fails, then they get no notice and the mark is still set
- [x] Given an owner in quiet hours, when an email fails, then the notice is saved and no push is queued
- [x] Given a failed email, when the notice, the queue item and the push event are read, then none holds the customer's name, address, phone or email

## The handler (`email-invoice` and queue handler tests)

- [x] Given a provider that refuses the email, when the item runs, then it is settled as failed, the error is reported as today and the item is not tried again
- [x] Given a provider that is down, when the item runs, then it throws and settles nothing
- [x] Given an email that went out, when the item runs, then it is settled as sent after the send
- [x] Given settling throws after a send, when the item runs again, then the email has the same key and body
- [x] Given a skipped or replaced invoice, when the item runs, then nothing is settled
- [x] Given a `documents.invoice_email_failed` item, when it runs, then it is settled as failed, and the log has ids, the outcome and the count only
- [x] Given the app is built, when the queue worker's handlers are listed, then `documents.invoice_email_failed` has one handler

## End to end (`invoice-files.db.test.ts`)

- [x] Given a provider that is down for 5 tries, when the queue has run, then `getInvoice` and `getJobInvoice` answer `emailFailedAt` and the owner's list has one notice with the job type
- [x] Given that failed invoice, when a resend works, then it answers `emailFailedAt` null and it stays null
- [x] Given that failed invoice, when a resend is refused with 429, then `emailFailedAt` stays
- [x] Given a repeat of a resend with its Idempotency-Key after the new email failed, then nothing is queued and it answers the mark as it is now
- [x] Given a resend that holds the job, when the email it follows is settled as failed at the same time, then neither ends in a deadlock

## The words

- [x] Given the categories, when they are read, then `invoice_email_failed` is an owner category with its own switch and push channel `jobs`
- [x] Given an `invoice_email_failed` notice, when the web panel opens, then its row says "Invoice email failed" and the job type
- [x] Given an `invoice_email_failed` notice, when the phone inbox shows it, then its title says "Invoice email failed" and a tap opens the job
- [x] Given a push of `invoice_email_failed`, when it is sent, then its title is "Invoice email failed"

## Permissions (pgTAP)

- [x] Given a tech who sent their own job's invoice, when its email failed, then they read `email_failed_at` on it, before and after the close, and never `sent_to`
- [x] Given a tech who added the job and typed another email than the saved one, none or the same, when the invoice email failed, then they read null and the owner reads the time
- [x] Given a tech who typed the same bad email for a new and a known customer, when the emails are settled, then the whole invoice answer is the same but for its ids and number
- [x] Given a customer erased after the failure, when the invoice is read, then `email_failed_at` is null
- [x] Given a tech of another job, or an owner of another business, when they ask for the failed invoice, then they get not_found, and business B gets no notice
- [x] Given an invoice id with the wrong business, when it is settled, then nothing changes
- [x] Given a signed-in caller, when they run `settle_invoice_email`, then it is refused (42501); anon, authenticated and service_role have no grant on it or on the notice door
- [x] Given a member, when they enqueue `documents.invoice_email_failed` with `platform.enqueue`, then it is refused

## Out of scope

- Screens: the mark and Resend on the invoice (B336)
- A notice for the tech, and a receipt in place of the failed invoice (questions in `shape.md`)
- Bounces the provider reports later, and failures of other emails (receipt, estimate, on the way)
- Why it failed, in the app; marks for items parked before this ships
