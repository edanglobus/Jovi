# Acceptance: undo "paid" on an invoice (B421, light F16)

Each line becomes one test with the same words. Tests are written before code.
Sources: Edan on #667 (2026-12-22); backlog B421; the B335 and B410 specs; product spec 8.6;
standards `api/http-contract.md`, `database/audit-and-delete.md`.

## Undo

- [x] Given a sent invoice marked paid, when the owner undoes it, then it answers 200 with status sent, paidAt and paymentMethod null, and its number, version, lines, totals, billTo and sentAt do not change
- [x] Given an undo, when it is saved, then the row has paid_undone_by the owner and paid_undone_at now
- [x] Given an undo, when it is saved, then audit.log keeps the row of the paid mark, and a new row has the owner, the time, and before it status paid, paid_at, paid_by and payment_method
- [x] Given an invoice a tech marked paid, when the owner undoes it, then it works, also after that tech left or was erased
- [x] Given a done job with a paid invoice, when the paid mark is undone, then no ledger row is added and the job's amount, payment method, shares and the tech's balance stay the same
- [x] Given an undo, when it is saved, then no email is queued and no outbox event is written
- [x] Given a draft, a sent or a replaced invoice, when its paid mark is undone, then it answers 409 invoice_not_paid and nothing changes
- [x] Given a paid invoice of a job canceled after the send, when it is undone, then it works; a deleted job answers 404
- [x] Given a paid invoice whose customer was erased, when it is undone, then it works, billTo, note and sentTo stay null, and it can be marked paid again

## After an undo

- [x] Given an undone invoice, when it is marked paid again with another method, then it is paid with the new paidAt and method, and the last undo stays on the row
- [x] Given an invoice undone and marked paid again, when it is undone again, then it works and paid_undone_at is the time of the second undo
- [x] Given an undone invoice, when it is revised and version 2 is sent, then version 1 becomes replaced
- [x] Given version 1 paid while a version 2 draft exists, when version 1 is undone, then getJobInvoice answers version 2, and version 2 can be edited and sent
- [x] Given a job with an undone emailed invoice, when the job is closed, then no receipt email goes out, reason invoiced

## PDF and email

- [x] Given an invoice marked paid after it was sent, when it is undone and resent, then the email says it is due and the PDF equals the first one
- [x] Given an invoice that went out paid with cash, when it is undone, then invoice_to_email still answers paid_with cash and its other facts as before, also after it is marked paid again with check
- [x] Given an invoice that went out paid and is undone between two tries of its email, when the item runs again, then the email body and the PDF are the same
- [x] Given an invoice that went out paid and was undone, when it is resent, then it answers 409 sent_as_paid, queues nothing and counts no email; marked paid again it can be resent
- [x] Given an invoice that went out paid and was undone, when it is revised and version 2 is sent unpaid, then version 2's PDF says "Total due"

## Repeats and races

- [x] Given an undo, when it comes again with the same Idempotency-Key, then it answers the invoice as it is now and changes nothing, also when it was marked paid again in between; with another body it answers 409 idempotency_key_reused
- [x] Given an undone invoice, when the old payInvoice request comes again with its key, then it answers the invoice as it is now, unpaid
- [x] Given two undos of one invoice at once with different keys, when both finish, then one works and the other answers 409 invoice_not_paid
- [x] Given a paid mark saved with a later time than the start of the undo that waited for it, when the undo is saved, then it works and paid_undone_at is the time of the paid mark

## Database

- [x] Given a paid invoice, when a direct database write makes it sent without saying who undid it and when, with an undo time before the paid mark, with a wrong sent_paid_with, or with a changed line total or note, then the trigger refuses it
- [x] Given a sent or paid invoice, when a direct database write changes paid_undone_at, paid_undone_by or sent_paid_with outside an undo, then the trigger refuses it

## Permissions

- [x] Given a tech assigned to the job, when they undo a paid mark, also their own, then they get 403 permission_denied and it stays paid
- [x] Given an owner whose rights were taken away after their token was issued, when they undo a paid mark, then a tech now gets 403 and a removed person 404, and it stays paid
- [x] Given an owner whose rights were taken away after an undo, when the undo comes again with the same Idempotency-Key, then a tech now gets 403 and a removed person 404
- [x] Given an owner of business A, when they undo a paid mark of business B's invoice, then they get 404 and it stays paid
- [x] Given roles authenticated, anon and service_role, when they call documents.undo_invoice_paid, then they are refused; no role but the owner of the function may call documents.went_out_paid_with

## Out of scope

- The screens and their "are you sure" (B336); the unpaid list (B373)
- A refund or any ledger change: the paid mark never moved money
- Telling the customer about the undo; a reason; showing who undid it
- Undoing a send, or changing only the payment method (undo, then mark paid again)
