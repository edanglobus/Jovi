# Acceptance: an owner cancels an invoice (B591, light F16)

Each line becomes one test with the same words. Rules: `shape.md`. Sources: Edan on #887 (2026-12-26), backlog B591,
`product-spec.md` F16 and 8.6, `v0-acceptance.md` (cancels in the audit log), specs B335, B421, B525, B570, B693.

## Cancel a sent invoice

- [x] Given a sent invoice, when the owner cancels it, then it answers 200 with `canceledAt` now and status replaced, and its number, version, lines, totals, billTo, sentTo, note and sentAt do not change
- [x] Given a canceled invoice, when `getInvoice` or `getJobInvoice` reads it, then both answer it with the same `canceledAt`
- [x] Given a done job whose customer paid at the close, when its unpaid invoice is canceled, then no ledger row is added and the job's amount, tax, payment method, shares and the tech's balance stay the same
- [x] Given a canceled job with a sent invoice, or a sent invoice whose customer was erased, when it is canceled, then it works
- [x] Given a sent invoice whose paid mark was undone, when it is canceled, then it works and `wentOutPaid` is false
- [x] Given a paid invoice, when it is canceled, then it answers 409 invoice_paid and stays paid; after Undo paid it can be canceled
- [x] Given a replaced version, when it is canceled, then it answers 409 invoice_replaced
- [x] Given a sent version with a newer draft, when the sent one is canceled, then it answers 409 not_newest and both stay; once the draft is deleted it can be canceled
- [x] Given a canceled invoice, when it is paid, resent, revised or canceled, then each answers 409 invoice_canceled; edited or sent, 409 invoice_frozen; undone, 409 invoice_not_paid

## Delete a draft

- [x] Given a job with only a draft, when the owner deletes it, then it answers 200 with invoice null, and `getInvoice` and `getJobInvoice` answer 404
- [x] Given a draft version 2 over a sent version 1, when the draft is deleted, then `getJobInvoice` answers version 1, still unpaid, and it can be paid, resent or canceled
- [x] Given a deleted version 2, when version 1 is revised again, then the new draft is version 2 and it can be sent
- [x] Given a draft over a version that was marked paid meanwhile, when the draft is deleted, then it works and the paid one stays
- [x] Given a draft of a canceled job or of an erased customer, when it is deleted, then it works
- [x] Given a deleted draft, when its row is read in the database, then it has `deleted_at` and its lines, and an erase of its customer still clears its note and line text

## A new invoice after it

- [x] Given a job whose invoice was canceled, when an invoice is created, then it answers 201 with the next number, version 1, status draft, and `canceledInvoices` holds the canceled one's id and number
- [x] Given a canceled version 2 whose version 1 is replaced, when an invoice is created, sent and paid, then each works, and `getJobInvoice` answers the new one at each step
- [x] Given two canceled invoices and a live one, when the job's invoice is read, then `canceledInvoices` has both, highest number first; for a job with none it is empty
- [x] Given a deleted draft with the highest number, when the next invoice is created, then it gets the number after it, never the same one
- [x] Given a job with a live invoice beside a canceled one, when an invoice is created, then it answers 409 invoice_exists
- [x] Given a canceled job whose invoice was canceled, when an invoice is created, then it answers 409 job_canceled

## Unpaid, Insights and lists

- [x] Given an unpaid invoice sent 8 days ago on a done job, when it is canceled, then the job leaves Unpaid and its total, Today's unpaid count, Jobs to settle and Insights money to act on
- [x] Given a done job with an invoice, when the invoice is canceled, then the month's revenue, the owner insights and the returning customers stay the same

## Email, receipt and PDF

- [x] Given an invoice email still in the queue, when the invoice is canceled before its turn, then the PDF is saved, no email goes out, and the log says canceled
- [x] Given an invoice canceled while its PDF is made, when the email is about to go out, then it is not sent
- [x] Given an invoice email held back by the daily limit, when the invoice is canceled and its turn comes, then nothing is sent or queued
- [x] Given an invoice canceled while its email is tried, when that email fails for good, then no notice is made and `emailFailedAt` is null
- [x] Given an invoice whose email failed or waits, when it is canceled, then `emailFailedAt` and `emailWaitsUntil` are null, and a notice given before stays
- [x] Given a cancel or a delete, when it is saved, then no email, notice or outbox event is written
- [x] Given a canceled invoice, when its PDF is asked for, then it answers the PDF as it was sent; a tech off the job gets 404
- [x] Given an open job whose only sent invoice was canceled, when the job is closed with a receipt asked, then the receipt goes out

## Two people at once and repeats

- [x] Given a draft another person edited, when it is deleted with the old updatedAt, then it answers 409 invoice_changed and the draft stays
- [x] Given a draft another person sent, when it is deleted with the draft's updatedAt, then it answers 409 invoice_changed and it stays unpaid, not canceled
- [x] Given a cancel and a mark paid that both wait on the job's lock, when the paid mark is first, then the cancel answers 409 invoice_paid; when the cancel is first, the paid mark answers 409 invoice_canceled
- [x] Given a delete and an edit, a send, a new version, a mark paid or a resend of the same draft that wait on the job's lock, when the delete is first, then the other answers 404 and writes nothing
- [x] Given two cancels at once with different keys, when both finish, then one works and the other answers 409 invoice_canceled; for a draft the other answers 404
- [x] Given two creates at once after a cancel, when both finish, then one works and the other answers 409 invoice_exists
- [x] Given a cancel or a delete that landed, when it comes again with the same Idempotency-Key and body, then it answers 200 as the first time and changes nothing; with another updatedAt it answers 409 idempotency_key_reused
- [x] Given a cancel refused with invoice_changed, when it comes with the new updatedAt and the same Idempotency-Key, then it works
- [x] Given a cancel with no updatedAt or no Idempotency-Key, when it is sent, then it answers 400 and nothing changes

## Audit and database

- [x] Given a cancel, when it is saved, then the row has `canceled_by` and `canceled_at`, and audit.log has the owner, the time, and status before and after; a deleted draft's row has `deleted_at` after, and the owner
- [x] Given a sent invoice, when a direct database write cancels it with no `canceled_by`, or changes a line, a total or the note with it, then it is refused
- [x] Given a canceled invoice, when a direct database write gives it another status or deletes the row, then it is refused; an erase of its customer still clears its details
- [x] Given two rows of one number and version not deleted, when the second is written, then it is refused
- [x] Given a job with a draft not deleted, when a second draft is written, then it is refused
- [x] Given a sent or a canceled invoice, when a direct database write sets `deleted_at`, then it is refused

## Permissions

- [x] Given a tech assigned to the job, when they cancel its invoice or delete its draft, also their own, then they get 403 permission_denied and nothing changes
- [x] Given an owner whose rights were taken away after their token was issued, when they cancel, or repeat a cancel with the same Idempotency-Key, then a tech now gets 403 and a removed person 404
- [x] Given an owner of business A, when they cancel business B's invoice or draft, with A's or B's id, then they get 404 both times and nothing changes
- [x] Given roles authenticated, anon and service_role, when they call `documents.cancel_invoice` or `documents.canceled_invoice`, then they are refused; only jovi_api may call them

- [x] Given a tech who added the job, when its invoice is canceled, then they read null marks and no `sentTo`, its PDF is not_found, and the answer is the same for a new and a known customer

## Shared rules

- [x] Given an invoice with status replaced and `canceledAt`, when the apps ask what it is, then it is canceled; missing or null `canceledAt` is not
- [x] Given a canceled invoice version 2 on the page, when the answer is a new invoice's version 1 with a higher number, then `withAnswer` makes it the current one
- [x] Given an answer of an older API with no `canceledAt` and no `canceledInvoices`, when the app reads it, then it works as before

## Web invoice page

- [x] Given an unpaid invoice and a person with `job.change_amount_after_close`, when Cancel invoice is pressed, then a check shows its number and total and says nobody is emailed and no money moves; Keep invoice sends nothing
- [x] Given that check, when Cancel invoice is confirmed, then `cancelInvoice` holds the `updatedAt` the page showed, and the page shows Canceled, no Resend, Mark as paid or new version, and reads the lists again
- [x] Given a draft, when Delete draft is confirmed, then the page shows the version it fixed with a line that the draft is deleted, or, when there is none, that this job has no invoice yet, with Create invoice; the focus goes to the title
- [x] Given a draft with typed changes, when Delete draft is pressed, then the check says unsaved changes go too, and after it the page asks nothing about leaving
- [x] Given a paid or replaced version, an unpaid one with a newer draft, or a person without `job.change_amount_after_close`, when the page opens, then neither button is there
- [x] Given a canceled invoice, when the page opens, then it shows Canceled, its total without "due", when it was canceled, Download PDF and Create invoice; on a canceled job or for an erased customer there is no Create invoice
- [x] Given a canceled invoice, when Create invoice is pressed, then the new draft shows with its own number, and History opens the canceled one and goes back
- [x] Given a cancel with no answer, when it is confirmed again in the same check, then it has the same Idempotency-Key and the page shows Canceled
- [x] Given a cancel that answers 409 invoice_paid, invoice_canceled, invoice_changed or not_newest, or 404, when it lands, then the check closes, a line says why and the invoice is read again
- [x] Given a draft with typed changes that another person saved, when Delete draft answers 409 invoice_changed, then the typed text stays, a banner says it changed, and Show the saved one loads theirs
- [x] Given a refused delete and then another action, when a later read finds no invoice, then the old refusal does not show again
- [x] Given the job's only draft, when another person deleted it first, then the page says the draft was already deleted, not that an invoice shows
- [x] Given no network, when the page shows, then both buttons are off
- [x] Given a job whose invoice is canceled, when its drawer opens, then the card says Canceled, and the job has no unpaid mark; Mark paid from a list that answers invoice_canceled says so

## Phone

- [x] Given a canceled invoice, when the invoice page or the job's card opens on the phone, then it says Canceled, not Replaced, and offers the PDF only
- [x] Given Mark paid on the phone answers invoice_canceled, when it lands, then a line says the invoice was canceled

## Out of scope

- The phone's Cancel, Delete and Create after a cancel (`shape.md`, Left)
- Telling the customer, a stamped PDF, a credit note, a reason, bringing a canceled invoice back
- Canceling an invoice by itself when its job is canceled; refunds; part payments
- An accountant's list of all invoices
