# Acceptance: editing and sending an invoice check what the person saw (B570)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B570 (review of #859); parent specs `2026-12-22-1802-invoice-api` (B335),
`2026-12-23-2230-web-create-invoice` (B562) and `2026-12-23-0320-estimate-changed-check` (B486). All their
lines still hold, but for the ones under "Replaces".

## What the person saw

- [ ] Given a draft another person saved after the owner opened it, when the owner edits it with the old updatedAt, then it answers 409 invoice_changed and the other person's lines, note and totals stay
- [ ] Given a draft another person saved after the owner opened it, when the owner sends it with the old updatedAt, then it answers 409 invoice_changed, it stays a draft, and no InvoiceSent and no email are written
- [ ] Given a draft nobody else changed, when it is edited, edited again and sent, each with the updatedAt of the answer before, then each answers 200
- [ ] Given a draft another person saved, when the owner edits or sends it with no updatedAt, then it answers 200 as before
- [ ] Given an old updatedAt, when a canceled job's draft, a sent invoice, or a draft whose earlier version is paid is edited or sent, then it answers job_canceled, invoice_frozen or invoice_paid as before; a send of a draft with no lines answers no_lines
- [ ] Given an old updatedAt, when an edit is also over the highest total, or a send has no customer email or no business address, then it answers 409 invoice_changed
- [ ] Given an updatedAt that is not a UTC time with 3 decimals, when an edit or a send holds it, then it answers 400 validation_failed and nothing changes
- [ ] Given an invoice saved at 10:00:00.123456, when it is edited or sent with updatedAt 10:00:00.123Z, then it is saved; with 10:00:00.122Z or 10:00:00.124Z the database answers invoice_changed

## Nothing in the background counts as a change

- [ ] Given a draft version 2 over a sent version 1, when version 1's email fails, is resent, or version 1 is marked paid and undone, then version 2's updatedAt stays and its edit and send with it answer 200

## At the same moment

- [ ] Given two edits with the same updatedAt, when both wait on the job's lock, then the first is saved and the second answers 409 invoice_changed
- [ ] Given an edit and a send with the same updatedAt, when both wait on the job's lock and the edit is first, then the send answers 409 invoice_changed; when the send is first, the edit answers 409 invoice_frozen

## Repeats

- [ ] Given a send with updatedAt, when it comes again with the same Idempotency-Key and body, then it answers 200 with the sent invoice, and one InvoiceSent and one email are written
- [ ] Given a send with updatedAt that landed, when the same Idempotency-Key comes with another updatedAt, then it answers 409 idempotency_key_reused
- [ ] Given a send refused with invoice_changed, when it comes with the new updatedAt and the same Idempotency-Key, then it answers 200 sent, and only that one counts for the email limits
- [ ] Given an edit that landed, when the same edit comes again with the updatedAt from before it, then it answers 409 invoice_changed and the saved invoice stays as it was

## Permissions

- [ ] Given a tech assigned to the job, when they edit or send its invoice with the right updatedAt, then it works; with an old one they get 409 invoice_changed
- [ ] Given a tech not assigned to the job, or an owner of another business, when they edit or send the invoice with a right or an old updatedAt, then they get 404 both times
- [ ] Given roles authenticated, anon and service_role, when they call the new documents.edit_invoice or documents.send_invoice, then they are refused; only jovi_api may call them, and only one version of each exists
- [ ] Given the API version from before this change, when it calls documents.edit_invoice or documents.send_invoice with three arguments, then it saves as before

## Web invoice page

- [ ] Given a draft with typed changes, when it is saved, then editInvoice holds the updatedAt of the draft the text started from, with no read of the invoice before it; the next save holds the updatedAt that save answered
- [ ] Given the check of a send is confirmed, when it is sent, then sendInvoice holds the updatedAt of the invoice that the check showed, with no read of the invoice before it
- [ ] Given typed text and a draft another person saved, when a save answers 409 invoice_changed, then the draft is read once, the typed text stays, a banner says it changed since it was opened, and Show the saved one loads it
- [ ] Given typed text and a draft another person saved, when Send by email is pressed, then its save answers 409 invoice_changed, no check opens and no sendInvoice is sent
- [ ] Given a draft another person saved while the check was open, when a send answers 409 invoice_changed, then the check closes, the invoice is read again and a line says it changed; nothing is sent by itself
- [ ] Given a read that fails after a save answered 409 invoice_changed, when Try again is pressed, then the typed text is still there and nothing another person saved is lost
- [ ] Given typed text, when a background read already showed a newer draft, then Save draft sends nothing and says it changed
- [ ] Given a send that failed with no answer and a draft saved since, when it is sent again from a new check, then it has a new Idempotency-Key

## Replaces two lines of B562

- [ ] Given a save that landed but whose answer got lost, when Try again is pressed, then the second editInvoice is refused with invoice_changed, the page shows it as saved and no banner says it changed (was: no second `editInvoice` is sent)
- [ ] Given a send as paid that landed but whose answer got lost, when Confirm is pressed again, then the second sendInvoice has the same Idempotency-Key and body, and the page shows Paid (was: no second `sendInvoice` is sent)

## Out of scope

- `updatedAt` as a required field (B498)
- `reviseInvoice`, `payInvoice`, `undoInvoicePaid` and `resendInvoice`: they work on a frozen version
- The customer's and the business's details, read live on a draft
- Dropping the reads before a write on the web estimate page (its files are in #879)
- The phone: it has no invoice draft yet
- An Idempotency-Key on `editInvoice`; merging two people's edits
