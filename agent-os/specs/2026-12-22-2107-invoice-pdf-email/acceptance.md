# Acceptance: invoice PDF, email, resend, download (B410, light F16)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B410; product spec F16 (PDF made on the server, stored in Storage, sent in the
business's name), F6, 8 and 8.6; roadmap V0 "Release basics"; Edan on #667 (2026-12-22); designs
`phone-invoice`, `web-invoice`; the B335 spec; ADR 0011, 0015, 0020; B124.

## PDF

- [ ] Given a sent invoice 1042 with "Rekey cylinder" 2 x 4500 and tax 825, when its document is made, then it shows the business's name, address and phone, "No. 1042", the issue date, the customer's name and job address, the line with 2, $45.00 and $90.00, the subtotal, "Tax 8.25%" and the total
- [ ] Given an invoice with tax 0, no phone or no note, when its document is made, then that part is left out
- [ ] Given an invoice sent unpaid, when its document is made, then it says "Total due" and "Due on receipt"; one sent with cash says "Paid", the date and "Cash"
- [ ] Given an invoice marked paid after it was sent, when its document is made again, then it equals the first one
- [ ] Given a sent invoice, when its document is made, then it holds no customer email or phone
- [ ] Given one invoice document, when the real writer builds it twice at different times, then the bytes are the same
- [ ] Given a sent invoice, when the business's name, address or time zone or the customer's details change, then invoice_to_email answers the same PDF facts as before
- [ ] Given an invoice sent at 02:00 UTC by a business in Chicago, when it is sent, then issued_on is the Chicago day, one before the UTC day
- [ ] Given names in Spanish, Polish, Vietnamese, Greek and Russian, when the PDF is built, then nothing is missing and the text can be read back from it
- [ ] Given a name in Hebrew, Arabic or Chinese or an emoji, when the PDF is built, then each such character is "?", missing counts them, and the log holds the count and never the text
- [ ] Given 50 lines of 200 letters and a note of 1000, when the PDF is built, then it has more than one page, every line and the total are in it, and it is under 1 MB
- [ ] Given a document that gives a file over 1 MB, when it is built, then the writer throws and nothing is saved
- [ ] Given the built API in a folder with only dist, when it starts, then /health answers and the PDF writer can build a file
- [ ] Given a font file is missing, when the server starts, then it fails at start

## Send, save and email

- [ ] Given a draft, when it is sent, then issued_on and email_asked_at are set and one documents.email_invoice item with {invoiceId, emailId, paid} and no requested_by is queued in the same transaction; a refused send queues nothing
- [ ] Given a send, when it comes again with the same Idempotency-Key, then no second item is queued
- [ ] Given the queued item, when it runs, then the PDF is saved at `<business_id>/<invoice_id>.pdf` in `invoices` and then one email goes to the frozen sent_to with that same file attached as invoice-1042.pdf
- [ ] Given an invoice email, when it is made, then it has the frozen business name as sender, the total, the frozen postal address, an unsubscribe link and the key invoice-<emailId>
- [ ] Given an unsubscribed address, when an invoice is sent, then it still gets the invoice
- [ ] Given Storage fails, when the item runs, then nothing is emailed and it throws, so the queue tries again
- [ ] Given the email provider is unavailable, when the item runs twice, then both tries carry the same key, body and attachment
- [ ] Given the invoice is marked paid between two tries, when the item runs again, then the email body is the same
- [ ] Given the provider rejects the email or refuses our key, when the item runs, then it is logged and reported with ids only and not tried again
- [ ] Given the item's signal is aborted after the save, when it runs, then nothing is emailed and it throws
- [ ] Given version 1 was replaced before its item ran, when it runs, then its PDF is saved and it is not emailed
- [ ] Given the sender was removed from the business after the send, when the item runs, then the customer still gets the invoice
- [ ] Given an InvoiceSent event from before this shipped, when the outbox delivers it, then nothing is built or emailed
- [ ] Given an item runs, when it logs, then the log holds ids and reasons and never an address, name, path or text

## Email port

- [ ] Given a message with a file, when the Resend adapter sends it, then the request has its name, type and base64 bytes; with no file the request is as before
- [ ] Given a file name with a slash, quote or line break, or files over 1 MB in all, when any adapter sends it, then it is refused as rejected before a call is made

## Receipt or invoice

- [ ] Given a job with an emailed sent or paid invoice, when it is closed, then no receipt email goes out, reason invoiced
- [ ] Given a job with no invoice, or only a draft, when it is closed, then the receipt goes out as today
- [ ] Given a job whose invoice was sent before this shipped, when it is closed, then the receipt goes out
- [ ] Given a closed job whose receipt went out, when an invoice is sent, then the invoice is emailed too
- [ ] Given another business's job with an invoice, when this business's job closes, then its receipt is not affected

## Resend

- [ ] Given a sent or paid invoice, when it is resent, then it answers 200 with the invoice, and one more email goes to the same address with a new key and the same PDF
- [ ] Given a resend, when it comes again with the same Idempotency-Key, then it answers the invoice as it is now and queues nothing; with another body it answers 409 idempotency_key_reused
- [ ] Given an invoice marked paid after the send, when it is resent, then the email says it is paid
- [ ] Given a draft, when it is resent, then it answers 409 invoice_draft; a replaced version answers 409 invoice_replaced
- [ ] Given a sent version 1 with a version 2 draft, or a canceled job, when the sent version is resent, then it works
- [ ] Given an invoice sent before this shipped, when it is resent, then its PDF is made and it is emailed
- [ ] Given 5 resends of one invoice by one person in an hour, or 30 by one person, when they resend again, then it answers 429 rate_limited with Retry-After and queues nothing

## Download

- [ ] Given a sent invoice with its PDF saved, when its link is asked for, then it answers a url signed with the caller's own token that ends in 60 seconds
- [ ] Given a replaced version with its PDF saved, when its link is asked for, then it works
- [ ] Given a draft, when its link is asked for, then it answers 409 invoice_draft; a sent one with no file yet answers 409 pdf_not_ready
- [ ] Given Storage refuses the link, when it is asked for, then it answers 404; unreachable answers 503 storage_unavailable; neither logs the url, path or token

## Erase and cleanup

- [ ] Given a customer erased before the item runs, when it runs, then no PDF is saved and nothing is emailed
- [ ] Given an erased customer, when their invoice is resent or its link is asked for, then it answers 404, and the Storage policy refuses the file
- [ ] Given an erased customer's PDFs, when the nightly cleanup runs, then exactly those files are removed; a kept customer's PDF stays, however old
- [ ] Given a PDF saved after the erase, when the next cleanup runs, then it is removed
- [ ] Given the cleanup ran, when it runs again, then those files are not removed again
- [ ] Given platform.re_erase runs on a restored copy, when the next cleanup runs, then that customer's PDFs are removed
- [ ] Given an `invoices` file with no invoice id, another business's folder or another path, when the cleanup runs, then it is never passed to remove and counts as skipped

## Permissions

- [ ] Given a tech assigned to the job, when they resend or open the PDF, then it works and sentTo is null
- [ ] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech asks for the PDF link, then it answers 404 and the Storage policy refuses the file; the owner still gets it
- [ ] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech resends its invoice, then it works and the answer has billTo, note and sentTo null
- [ ] Given a tech not assigned to the job, or an owner of business A with business B's invoice, when they resend or ask for the link, then they get 404, and the Storage policy refuses the file
- [ ] Given a person whose role lacks job.close, when they call either route, then they get 403 permission_denied, and the Storage policy answers false without an error
- [ ] Given a tech removed from the business after their token was issued, when they call either route, then they get 404
- [ ] Given a signed-in person, when they upload, replace or delete a file in `invoices`, then Storage RLS refuses
- [ ] Given a name that is not `<uuid>/<uuid>.pdf`, when the Storage policy checks it, then it answers false without an error
- [ ] Given the Storage writer, when it gets a bucket other than `exports` and `invoices`, then it refuses before a call is made
- [ ] Given a call with a person's claims, when invoice_to_email runs, then it is refused with 42501; authenticated, anon and service_role may not run it, resend_invoice or invoice_pdf
- [ ] Given a direct write to a sent invoice, when it changes issued_on, then the trigger refuses it; email_asked_at may change
- [ ] Given a resend, when it is saved, then audit.log has the row with who asked

## Out of scope

- Invoice screens, and saying that an email failed (B336 and later); undo "paid" (B421)
- **Question for Edan**: the business logo in the PDF. It needs the secret-key logo reader for one more
  use, and the logo frozen with the invoice
- A font for Hebrew, Arabic, Chinese, Japanese and Korean names in the PDF
- Text messages with the invoice, opened by the customer, payment links, templates per business
