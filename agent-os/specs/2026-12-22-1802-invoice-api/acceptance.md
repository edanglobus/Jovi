# Acceptance: invoice API, slice 1 (B335, light F16)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B335; product spec F16 (light in V0); roadmap V0 "Release basics (Edan
2026-12-22)"; Edan's light F16 choices; designs `phone-invoice`, `web-invoice`; the B332 spec; B124
(techs never see the customer's contact); product spec 8.6; standards `api/http-contract.md`,
`api/events.md`, `database/money-and-time.md`, `database/audit-and-delete.md`.

## Create and read

- [x] Given an owner and a job, when they create an invoice with lines "Rekey cylinder" 2 x 4500, "Smart lock" 1 x 24900, "Install labor" 1 x 9500 and tax 825, then it answers 201 with status draft, version 1, subtotalCents 43400, taxCents 3581, totalCents 46981, and sentAt, paidAt, paymentMethod and sentTo null
- [x] Given a business with no invoices, when its first invoice is created, then its number is 1001; the next in that business (another job) is 1002, and another business's first is 1001 too
- [x] Given two invoices created at once in one business, when both save, then they get two different numbers
- [x] Given a job with an approved estimate E-1007, when an invoice is created with no lines, then it has the estimate's lines and tax and estimateNumber 1007
- [x] Given a job with an approved version 1 and a draft version 2 of its estimate, when an invoice is created with no lines, then it copies version 1
- [x] Given a job with an approved estimate, when an invoice is created with lines, then it has only those lines, tax 0 and estimateNumber null; with only a tax given, it copies the lines and uses the given tax
- [x] Given a job with an approved estimate, when an invoice is created with an empty list of lines, then it is an empty draft: nothing is copied, tax 0 and estimateNumber null
- [x] Given a done job with no approved estimate, when an invoice is created with no lines, then it has one line: the job type's name, quantity 1, the job's amount
- [x] Given a done job with an approved estimate, when an invoice is created with no lines, then it copies the estimate only when its total is the amount charged; else it has one line: the job type's name at that amount, tax 0 and estimateNumber null
- [x] Given an open job with a quoted price and no approved estimate, when an invoice is created with no lines, then its one line has the quoted price; with no quoted price, lines is empty and totals are 0
- [x] Given a job that has an invoice, when another invoice is created for it, then it answers 409 invoice_exists
- [x] Given a canceled job, when an invoice is created, edited, sent or revised on it, then it answers 409 job_canceled; a deleted job answers 404
- [x] Given an invoice, when getJobInvoice is called, then it answers its newest version; a job with no invoice answers 404
- [x] Given version 1 is paid and a version 2 draft exists, when getJobInvoice is called, then it answers version 1
- [x] Given a version 2, when getInvoice is called with version 1's id, then it answers version 1 as it was, and version 2's previousVersionId is version 1's id
- [x] Given a draft, when it is read, then from has the business's name, phone and address and billTo the customer's name and job address, as they are now

## Money

- [x] Given a subtotal of 1000 and tax 825, when totals are worked out, then taxCents is 83 (82.5 rounds up); tax 0 gives taxCents 0
- [x] Given a line of 0 cents, when the invoice saves, then it saves and that line totals 0
- [x] Given a total with tax above MAX_QUOTED_PRICE_CENTS, when it is created or edited, then it answers 422 total_too_large and nothing is saved
- [x] Given 51 lines, a quantity of 0 or 1000, a negative price, a fraction of a cent, tax above 10000, a line text empty or over 200 chars, or a note over 1000 chars, when it is sent, then it answers 400 validation_failed
- [x] Given a direct table write that skips the API with a wrong total, negative cents or a bad status, when it runs, then the database refuses it

## Edit a draft

- [x] Given a draft, when it is edited with new lines, then every old line is replaced and the totals are worked out again
- [x] Given a draft, when only the note or tax is edited, then the lines stay; an empty note clears it
- [x] Given a sent, paid or replaced invoice, when it is edited, then it answers 409 invoice_frozen and nothing changes

## Send (frozen)

- [x] Given a draft with lines and a customer with an email, when it is sent, then it answers 200 with status sent, sentAt now, paidAt null and, for the owner, sentTo the customer's email
- [x] Given a draft, when it is sent with paymentMethod cash, then it is paid with paidAt equal to sentAt and paymentMethod cash
- [x] Given a send, when it commits, then one InvoiceSent outbox row with the business and payload {invoiceId} is written in the same transaction
- [x] Given a draft with no lines, when it is sent, then it answers 422 no_lines; no customer email answers 422 no_customer_email; no business address answers 422 no_business_address; each time it stays a draft
- [x] Given a sent invoice, when it is sent again with a new key, then it answers 409 invoice_frozen; with the same Idempotency-Key it answers the invoice as it is now and writes no second event
- [x] Given a create, revise or pay, when it is sent again with the same Idempotency-Key, then it answers the same invoice and saves nothing new
- [x] Given an Idempotency-Key used for one request, when it comes with another body, then it answers 409 idempotency_key_reused
- [x] Given a sent invoice, when the business's name or address or the customer's name, email or job address changes, then from, billTo and sentTo stay as they were at the send
- [x] Given a sent invoice, when a direct database write changes its lines, tax, note, totals or saved details, or deletes it, then the trigger refuses it
- [x] Given a paid or replaced invoice, when a direct database write makes it sent, changes how or when it was paid, or deletes it, or turns a draft into replaced, then the trigger refuses it

## Revise (new version)

- [x] Given a sent invoice, when it is revised, then it answers 201 with a draft of the same number, version 2, previousVersionId the sent one and a copy of its lines, tax, note and estimateNumber; the sent one stays sent
- [x] Given a version 2 draft, when it is sent, then version 1 becomes replaced and version 2 is sent
- [x] Given a draft, when it is revised, then it answers 409 invoice_draft
- [x] Given version 1 when version 2 exists, when version 1 is revised, then it answers 409 not_newest

## Paid by hand

- [x] Given a sent invoice, when it is marked paid with check, then it answers 200 with status paid, paidAt now and paymentMethod check, and its lines and totals do not change
- [x] Given a done job with a sent invoice, when the invoice is marked paid, then no ledger row is added and the job's amount, payment method, shares and the tech's balance stay the same
- [x] Given a draft, when it is marked paid, then it answers 409 invoice_draft; a replaced version answers 409 invoice_replaced; a paid one answers 409 invoice_paid
- [x] Given version 1 paid while a version 2 draft exists, when version 2 is edited, sent or revised, then it answers 409 invoice_paid
- [x] Given version 1 paid while a version 2 draft exists, when version 2 is marked paid, then it answers 409 invoice_paid and stays a draft
- [x] Given a paid invoice, when it is revised, then it answers 409 invoice_paid
- [x] Given an invoice marked paid and a version 2 of it sent at the same time, when both finish, then exactly one succeeds
- [x] Given a job canceled after its invoice was sent, when the invoice is marked paid, then it works
- [x] Given a job with a paid version, when a direct database write saves a second paid version of it, then the database refuses it

## Erase

- [x] Given a customer is erased, when their jobs' invoices are read, then billTo, sentTo and note are null, the line text is erased, and number, amounts and dates stay, for drafts and sent copies
- [x] Given a done job whose customer is erased, when its invoice is created, edited, sent or revised, then it answers 404 not_found and saves nothing; marking a sent one paid still works
- [x] Given a restored copy with a listed erased customer, when platform.re_erase runs, then their invoices are erased again
- [x] Given no erase is running, when a write sets a sent line's text to erased or clears the customer's name, then the trigger refuses it

## Permissions

- [x] Given a tech assigned to the job, when they create, read, edit, send, revise and pay its invoice, then it works and sentTo is null
- [x] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech reads its invoice, then billTo and note are null; for the owner they show
- [x] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech creates, edits, sends or revises its invoice, then it works and the answer has billTo, note and sentTo null
- [x] Given a tech's create, send, revise and pay, when they come again with the same key after the contact hours, then billTo and note are null; when the job is another tech's, then 404
- [x] Given a tech not assigned to the job, when they call any invoice route for it, then they get 404
- [x] Given a person whose role lacks job.close, when they call any invoice route, then they get 403 permission_denied
- [x] Given an owner of business A, when they call an invoice route with business B's invoice or job, then they get 404
- [x] Given a tech removed from the business after their token was issued, when they call an invoice route, then they get 404
- [x] Given roles authenticated, anon and service_role, when they read or write the documents tables or call their functions, then they are refused; jovi_api may only call the invoice functions
- [x] Given an invoice change, when it is saved, then audit.log has the row with the note, line text, customer name, job address, sent to and the business's name, phone and address logged as "changed"

## Out of scope

- Slice 2 of B335: PDF, invoice email, resend, download link, and the receipt skipped when an invoice
  was sent. Until then sending writes `InvoiceSent` and nothing is emailed
- An automatic invoice at the close (F16) is not built: a person sends each invoice by hand. The
  receipt at the close stays
- The invoice screens (B336); unpaid in the jobs table and an unpaid filter in history (B373, B336)
- "Opened by customer" (open tracking); a due date; reminders for unpaid invoices
- Undoing a paid mark or fixing a paid invoice; an invoice for a customer with no email: product
  questions for Edan
- Card payments, part payments, deposits, refunds, templates per business (V1, F16 full)

Note for B336: invoice numbers are their own counter (from 1001 per business), not the job number.
