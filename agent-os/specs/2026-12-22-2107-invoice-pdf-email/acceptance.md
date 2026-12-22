# Acceptance: invoice PDF, email, resend, download (B410, light F16)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B410; product spec F16 (PDF made on the server, stored in Storage, sent in the
business's name), F6, 8 and 8.6; roadmap V0 "Release basics"; Edan on #667 (2026-12-22); designs
`phone-invoice`, `web-invoice`; the B335 spec; ADR 0011, 0015, 0020; B124.

## PDF

- [x] Given a sent invoice 1042 with "Rekey cylinder" 2 x 4500 and tax 825, when its document is made, then it shows the business's name, address and phone, "No. 1042", the issue date, the customer's name and job address, the line with 2, $45.00 and $90.00, the subtotal, "Tax 8.25%" and the total
- [x] Given an invoice with tax 0, no phone or no note, when its document is made, then that part is left out
- [x] Given an invoice sent unpaid, when its document is made, then it says "Total due" and "Due on receipt"; one sent with cash says "Paid", the date and "Cash"
- [x] Given an invoice marked paid after it was sent, when its document is made again, then it equals the first one
- [x] Given a sent invoice, when its document is made, then it holds no customer email or phone
- [x] Given one invoice document, when the real writer builds it twice at different times, then the bytes are the same
- [x] Given a sent invoice, when the business's name, address or time zone or the customer's details change, then invoice_to_email answers the same PDF facts as before
- [x] Given an invoice sent at 02:00 UTC by a business in Chicago, when it is sent, then issued_on is the Chicago day, one before the UTC day
- [x] Given names in Spanish, Polish, Vietnamese, Greek and Russian, when the PDF is built, then nothing is missing and the text can be read back from it
- [x] Given a name in Hebrew, Arabic or Chinese or an emoji, when the PDF is built, then each such character is "?", missing counts them, and the log holds the count and never the text
- [x] Given 50 lines of 200 letters and a note of 1000, when the PDF is built, then it has more than one page, every line and the total are in it, and it is under 1 MB
- [x] Given a document that gives a file over 1 MB, when it is built, then the writer throws and nothing is saved; a file of exactly 1 MB is built
- [x] Given the built API in a folder with only dist, when it starts, then /health answers and the PDF writer can build a file
- [x] Given a font file is missing, when the server starts, then it fails at start

## Send, save and email

- [x] Given a draft, when it is sent, then issued_on and email_asked_at are set and one documents.email_invoice item with {invoiceId, emailId, paid, logoId} and no requested_by is queued in the same transaction; a refused send queues nothing
- [x] Given a send, when it comes again with the same Idempotency-Key, then no second item is queued
- [x] Given the queued item, when it runs, then the PDF is saved at `<business_id>/<invoice_id>.pdf` in `invoices` and then one email goes to the frozen sent_to with that same file attached as invoice-1042.pdf
- [x] Given an invoice email, when it is made, then it has the frozen business name as sender, the total, the frozen postal address, an unsubscribe link and the key invoice-<emailId>
- [x] Given an unsubscribed address, when an invoice is sent, then it still gets the invoice
- [x] Given Storage fails, when the item runs, then nothing is emailed and it throws, so the queue tries again
- [x] Given the email provider is unavailable, when the item runs twice, then both tries carry the same key, body and attachment
- [x] Given the invoice is marked paid between two tries, when the item runs again, then the email body is the same
- [x] Given the business changes or removes its logo between two tries, when the item runs again, then the email is the same; a later resend shows the logo of then
- [x] Given the business was closed before the item ran, when it runs, then no PDF is saved and nothing is emailed
- [x] Given a closed business, when invoice_to_email runs, then it is skipped with not_found, as the receipt is
- [x] Given the provider rejects the email or refuses our key, when the item runs, then it is logged and reported with ids only and not tried again
- [x] Given the item's signal is aborted after the save, when it runs, then nothing is emailed and it throws
- [x] Given version 1 was replaced before its item ran, when it runs, then its PDF is saved and it is not emailed
- [x] Given the sender was removed from the business after the send, when the item runs, then the customer still gets the invoice
- [x] Given an InvoiceSent event from before this shipped, when the outbox delivers it, then nothing is built or emailed
- [x] Given an item runs, when it logs, then the log holds ids and reasons and never an address, name, path or text

## Email port

- [x] Given a message with a file, when the Resend adapter sends it, then the request has its name, type and base64 bytes; with no file the request is as before
- [x] Given a file name with a slash, quote or line break, or files over 1 MB in all, when any adapter sends it, then it is refused as rejected before a call is made

## Receipt or invoice

- [x] Given a job with an emailed sent or paid invoice, when it is closed, then no receipt email goes out, reason invoiced
- [x] Given a job with no invoice, or only a draft, when it is closed, then the receipt goes out as today
- [x] Given a job whose invoice was sent before this shipped, when it is closed, then the receipt goes out
- [x] Given a closed job whose receipt went out, when an invoice is sent, then the invoice is emailed too
- [x] Given another business's job with an invoice, when this business's job closes, then its receipt is not affected

## Resend

- [x] Given a sent or paid invoice, when it is resent, then it answers 200 with the invoice, and one more email goes to the same address with a new key and the same PDF
- [x] Given a resend, when it comes again with the same Idempotency-Key, then it answers the invoice as it is now and queues nothing; with another body it answers 409 idempotency_key_reused
- [x] Given an invoice marked paid after the send, when it is resent, then the email says it is marked paid and that the PDF is as it was sent
- [x] Given an invoice that went out paid, when it is emailed or resent, then the email says it is paid, as its PDF does
- [x] Given a draft, when it is resent, then it answers 409 invoice_draft; a replaced version answers 409 invoice_replaced
- [x] Given a sent version 1 with a version 2 draft, or a canceled job, when the sent version is resent, then it works
- [x] Given an invoice sent before this shipped, when it is resent, then its PDF is made and it is emailed

## Email limits (send and resend count together)

- [x] Given 5 emails of one job's invoice in an hour, when it is resent again, then it answers 429 rate_limited with Retry-After and queues nothing
- [x] Given 5 emails of one job made by revise and send, when the next version is sent or the last one resent, by the owner or the tech, then it answers 429, the version stays a draft and nothing is queued
- [x] Given 30 invoice emails asked for by one person in an hour, when they send or resend one more, then it answers 429 and queues nothing; another person still can
- [x] Given a send and a resend, when each comes again with the same Idempotency-Key, also at once, then the repeats count nothing, and they still answer 200 when the limit is full
- [x] Given a send or resend that is refused, when it is asked for many times, then it counts nothing
- [x] Given a key whose send was refused by the limit, when it comes again after the hour, then it sends
- [x] Given a take inside a caller's transaction, when the transaction is rolled back, then it counted nothing; when it is kept, then it counts

## Download

- [x] Given a sent invoice with its PDF saved, when its link is asked for, then it answers a url signed with the caller's own token that ends in 60 seconds
- [x] Given a replaced version with its PDF saved, when its link is asked for, then it works
- [x] Given a draft, when its link is asked for, then it answers 409 invoice_draft; a sent one with no file yet answers 409 pdf_not_ready
- [x] Given Storage refuses the link, when it is asked for, then it answers 404; unreachable answers 503 storage_unavailable; neither logs the url, path or token

## Erase and cleanup

- [x] Given a customer erased before the item runs, when it runs, then no PDF is saved and nothing is emailed
- [x] Given an erased customer, when their invoice is resent or its link is asked for, then it answers 404, and the Storage policy refuses the file
- [x] Given an erased customer's PDFs, when the nightly cleanup runs, then exactly those files are removed; a kept customer's PDF stays, however old
- [x] Given a PDF saved after the erase, when the next cleanup runs, then it is removed
- [x] Given the cleanup ran, when it runs again, then those files are not removed again
- [x] Given platform.re_erase runs on a restored copy, when the next cleanup runs, then that customer's PDFs are removed
- [x] Given an `invoices` file with no invoice id, another business's folder or another path, when the cleanup runs, then it is never passed to remove and counts as skipped

## Permissions

- [x] Given a tech assigned to the job, when they resend or open the PDF, then it works and sentTo is null
- [x] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech asks for the PDF link, then it answers 404 and the Storage policy refuses the file; the owner still gets it
- [x] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech resends its invoice, then it works and the answer has billTo, note and sentTo null
- [x] Given a tech not assigned to the job, or an owner of business A with business B's invoice, when they resend or ask for the link, then they get 404, and the Storage policy refuses the file
- [x] Given a person whose role lacks job.close, when they call either route, then they get 403 permission_denied, and the Storage policy answers false without an error
- [x] Given a tech removed from the business after their token was issued, when they call either route, then they get 404
- [x] Given a signed-in person, when they upload, replace or delete a file in `invoices`, then Storage RLS refuses
- [x] Given a name that is not `<uuid>/<uuid>.pdf`, when the Storage policy checks it, then it answers false without an error
- [x] Given the Storage writer, when it gets a bucket other than `exports` and `invoices`, then it refuses before a call is made
- [x] Given a call with a person's claims, when invoice_to_email runs, then it is refused with 42501; authenticated, anon and service_role may not run it, resend_invoice or invoice_pdf
- [x] Given a direct write to a sent invoice, when it changes issued_on, then the trigger refuses it; email_asked_at may change
- [x] Given a resend, when it is saved, then audit.log has the row with who asked

## Out of scope

- Invoice screens, and saying that an email failed (B336 and later); undo "paid" (B421)
- **Question for Edan**: the business logo in the PDF. It needs the secret-key logo reader for one more
  use, and the logo frozen with the invoice
- A font for Hebrew, Arabic, Chinese, Japanese and Korean names in the PDF
- Text messages with the invoice, opened by the customer, payment links, templates per business
