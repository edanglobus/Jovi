# Acceptance: the invoice says it went out already paid (B494)

Each line becomes one test with the same words, in
`apps/api/src/modules/documents/adapters/storage/invoice-files.db.test.ts`. Rules: `shape.md`.

## The flag

- [x] Given an invoice that went out paid, when the paid mark is undone, then the undo, getInvoice and getJobInvoice answer wentOutPaid true, and a resend answers 409 sent_as_paid
- [x] Given a draft, a sent invoice, one that went out paid and one marked paid after the send and then undone, when they are read, then wentOutPaid is false, and all but the draft can be resent
- [x] Given an undone invoice that went out paid, when it is marked paid again, then wentOutPaid is false and it can be resent; undone again it is true
- [x] Given an undone invoice that went out paid, when it is revised and version 2 is sent unpaid, then wentOutPaid is false on version 2, as a draft and sent, and on the replaced version 1

## Permissions

- [x] Given a tech assigned to the job, when they read that undone invoice before and after the close, then wentOutPaid is true and sentTo is null
- [x] Given a tech of another job or an owner of another business, when they read that undone invoice, then they get 404 not_found

## Out of scope

- The invoice screens and their buttons (B336)
- Any change to 409 `sent_as_paid`, the PDF or the email
- Who undid the mark, when, and how it was paid at the send
