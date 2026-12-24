# Acceptance: unpaid invoices in the job lists (B564) and the Jobs table (B373)

Sources: V0 F16, `design/v4/jobs-table.png` and `jobs-table-small-screen.png`. Each line becomes one test.
"The table" is `searchJobsTable`, "the list" is `searchJobs`. "Unpaid" is defined in `shape.md`.

## What is unpaid (both lists)

- [x] Given a job with a sent invoice, when it is listed, then `unpaidInvoice` is that version's id, number and total with tax
- [x] Given a job with no invoice, only a draft, or a paid one, then `unpaidInvoice` is null
- [x] Given a sent version 1 with a draft version 2, then `unpaidInvoice` is version 1; once version 2 is sent it is version 2
- [x] Given an invoice marked paid, then it is null; after Undo paid it is back
- [x] Given a sent invoice whose email failed, then it is unpaid
- [x] Given a sent invoice on an open job, or on a job canceled after the send, then it is unpaid
- [x] Given a deleted invoice row, then the job is not unpaid
- [x] Given a second `sent` version written for one job, then the database refuses it

## The filter and its total

- [x] Given `unpaid: true`, when either list is read, then only unpaid jobs are listed and counted
- [x] Given `unpaid: true` with another filter (dates, tech, text, statuses), then both must match
- [x] Given more unpaid jobs than the limit, when every page of either list is read by its cursor, then each shows once
- [x] Given two unpaid jobs of 9500 and 10284 cents and a limit of 1, when the list is read, then `unpaidCents` is 19784 on every page
- [x] Given a caller with two businesses, when the list is read without `businessId`, then each business has its own `unpaidCents`
- [x] Given matching jobs with none unpaid, then `unpaidCents` is 0
- [x] Given an unpaid done job, when the list is read, then `amountCents` of the row and of the totals are as before
- [x] Given `unpaid: true`, when jobs are exported to Excel, then only unpaid jobs are in the file

## The table with `withUnpaid`

- [x] Given an unpaid done job, then `needsYou` is `unpaid`, it is in the Needs you group and not in its day
- [x] Given an unpaid accepted job later today, then `needsYou` is null and it stays in its day
- [x] Given an unpaid canceled job, then `needsYou` is null
- [x] Given an unpaid job that is late, then `needsYou` is `late`
- [x] Given jobs of every reason, then the order is late, no tech, not closed, unpaid (oldest start first), then today
- [x] Given a page that ends inside the unpaid jobs, when the next page is read, then no job is missed or listed twice
- [x] Given `needsYou: true`, then unpaid done jobs are listed too
- [x] Given `unpaid: true`, `statuses` or `needsYou: true`, then `needsYouJobs` stays the same and counts unpaid done jobs
- [x] Given the 8 jobs of the design, then the totals are $1,530.00 total, $835.00 paid, $95.00 unpaid and $600.00 still to do, and Needs you is 3 jobs, $565.00

## Money

- [x] Given a done job of $95.00 with an unpaid invoice of $102.84, then 10284 is in `unpaidCents`, 0 in `paidCents`, and its group adds 10284
- [x] Given that invoice is marked paid, then `unpaidCents` drops by 10284 and `paidCents` grows by 9500
- [x] Given an unpaid open job with a quote, then its invoice total is in `unpaidCents` and its quote is not in `stillToDoCents`
- [x] Given an unpaid canceled job, then its invoice total is in `unpaidCents`
- [x] Given a done job with no invoice or only a draft, then its amount is in `paidCents`
- [x] Given an unpaid invoice of $0.00, then the job is unpaid and adds 0
- [x] Given every page, then the groups add up to `totalCents`, which is `paidCents` plus `unpaidCents` plus `stillToDoCents`

## Older apps

- [x] Given no `withUnpaid`, when a business has an unpaid done job, then `needsYou` is null, it is in its day, its amount is in `paidCents` and `unpaidCents` is 0
- [x] Given `jobs.search_jobs` and `jobs.jobs_table` called with the arguments of the version before, then they answer as before
- [x] Given Today, when a business has an unpaid done job, then its reasons and count do not change

## Permissions

- [x] Given a tech, when they read the list, then their own unpaid job has `unpaidInvoice`, and another tech's unpaid job is not listed, counted or added to `unpaidCents`
- [x] Given a tech, when they read the table with `unpaid: true`, then the answer is 403 `permission_denied`
- [x] Given `job.view_all` without `job.close`, then `unpaidInvoice` is null, `unpaid: true` finds nothing, `unpaidCents` is 0 and a done job counts as paid
- [x] Given a caller who lost `job.close` after the token was issued, then the same
- [x] Given an owner of business A who is a tech in B, when they read the list, then B shows only their own unpaid jobs
- [x] Given an owner of business A, when they ask for business B with `unpaid: true`, then the answer is 404 `not_found`
- [x] Given unpaid invoices in business B, when the owner of A reads either list, then no row or total of A holds them
- [x] Given a signed-in person or `jovi_api` at the database, when they call `documents.unpaid_invoices`, then it is refused

## Cost

- [x] Given 20 businesses with 500 jobs each and mostly paid invoices, when the unpaid read is planned, then `documents.invoices` is read only through `invoices_one_unpaid`
- [x] Given a search over many jobs, when either list runs, then the unpaid door is called once, not per job

## Web: the table

- [x] Given the Jobs page, when it reads the table, then every ask has `withUnpaid: true`
- [x] Given the views, then they are All jobs, Needs you, In progress, Unpaid and Canceled, in that order
- [x] Given Unpaid is picked, then the ask has `unpaid: true` and no `statuses`; a Status choice drops the view
- [x] Given the strip, then it is Jobs, Total, Paid, Unpaid, Still to do; Unpaid is amber, and plain at $0.00
- [x] Given a window under 900 px, then the line is "8 jobs · $835 paid · $95 unpaid", and with nothing unpaid "8 jobs · $835 paid"
- [x] Given a row with an unpaid invoice, then its amount is the invoice's total over an amber "Unpaid"; also on an open and a canceled job
- [x] Given a done job that is not unpaid, then it says "Paid" as today
- [x] Given an unpaid done job, then its button is "Mark paid", named "Mark paid for Grace Kim", in the table and on the card
- [x] Given a late unpaid job with the tech's phone, then its button is Call; given an unpaid open job that needs nothing, then Mark paid
- [x] Given the Unpaid view with no job, then it says "No unpaid jobs" and offers Clear filters

## Web: Mark paid

- [x] Given Mark paid is pressed, then the invoice check opens with the number and the total, no job panel opens and nothing is sent or read
- [x] Given the check, then Confirm is off until Cash, Card, Check, Zelle or Venmo is picked, and while offline; Cancel sends nothing
- [x] Given Confirm, then `payInvoice` is sent once with the invoice's id, the method and an Idempotency-Key, also when pressed twice
- [x] Given it worked, then the check closes, "Invoice 1042 is marked paid" shows and is read out, and the list is read again
- [x] Given the Unpaid view, when its job is marked paid, then the row leaves the list after the read
- [x] Given the job's panel is open, when its row is marked paid, then its Invoice card says Paid
- [x] Given a 409 `invoice_paid` or `invoice_replaced`, a 403 or a 404, then the check closes, a line says why and the list is read again
- [x] Given a network failure or 500, then the check stays open with its line, and Confirm with the same method sends the same key
- [x] Given a repeat that answers an invoice that is not paid any more, then the line says so, not that it is paid
- [x] Given the check closes, then the focus is on the pressed button, or on the page title when that button is gone
- [x] Given another business is picked while an answer is on its way, then the check closes and nothing about the first business shows
- [x] Given the invoice page, when its tests run, then they pass unchanged

## Out of scope

- The phone: Unpaid chip, reason and Mark paid (needs B563); it does not send `withUnpaid`
- Unpaid under Needs you on Today, web and phone
- Voiding an invoice, reminders, due dates, part payments, card payments
- An unpaid column in the Excel export, and Unpaid in saved filters
- What the job panel says about money of an unpaid job (its Invoice card already says Unpaid)
