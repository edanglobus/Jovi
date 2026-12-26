# Acceptance: unpaid invoices in Jobs and on Today, on the phone (B589, B590)

Sources: V0 F16, the specs of B564, B373 and B590, `design/v4/calendar-customers/phone-jobs.png`. Each line becomes one test.

## Jobs: what shows

- [ ] Given an owner, when Jobs asks for the table, then every ask has `withUnpaid: true`
- [ ] Given the chips, then they are All, Needs you, In progress, Unpaid, Canceled and Filters, in that order
- [ ] Given Unpaid is pressed, then the ask has `unpaid: true` and no `statuses`, a picked status goes, and date, tech, payment and search stay
- [ ] Given two unpaid jobs of 9500 and 10284 cents, when Unpaid is on, then the line is "2 jobs" and "$197.84 unpaid"
- [ ] Given a narrowed list with money paid and unpaid, then the line is "$835 paid, $95 unpaid"; with nothing unpaid "$835 total" as before
- [ ] Given an unpaid done job of another day, then it is under Needs you with "$95 not paid, Dec 19" in amber and a Mark paid button; one of today says its time
- [ ] Given an invoice total with tax, then the row says the invoice's total, with its cents, not the job's amount
- [ ] Given an unpaid open or canceled job, then its line starts with "$95 not paid" in amber, and it has Mark paid and no other amount
- [ ] Given a late unpaid job with the tech's phone, then its button is Call and its line ends with "$95 not paid"; with no phone it is Mark paid
- [ ] Given a done job that is not unpaid, then its row is as before
- [ ] Given two rows with Mark paid, then each button is read with the job it is about
- [ ] Given Unpaid alone and no job, then it says "No unpaid jobs" with its second line; with a search too, "No jobs match"

## Jobs: Mark paid

- [ ] Given Mark paid is pressed, then the check shows the number and total, no job opens, and nothing is sent or read
- [ ] Given the check, then Confirm is off until a way is picked; Cancel sends nothing
- [ ] Given Confirm is pressed twice at once, then `payInvoice` goes once with the invoice's id, the way and an Idempotency-Key
- [ ] Given it worked, then the check closes, "Invoice 1042 is marked paid" shows, and the list is read again without the row
- [ ] Given `invoice_paid`, `invoice_replaced`, a 403 or a 404, then the check closes, a line says why and the list is read again
- [ ] Given no network or a 500, then the check stays with its line, and Confirm with the same way sends the same key
- [ ] Given a check opened again after a failure, then Confirm sends a new key
- [ ] Given a repeat that answers an invoice not paid any more, then the line says so, not that it is paid
- [ ] Given the line shows, when a chip is pressed or a search is typed, then it goes
- [ ] Given the list is refused while the check is open, then the check is gone

## Today

- [ ] Given 2 waiting invoices of $815.00, then Needs you has "2 unpaid invoices" over "$815, sent over a week ago"; 1 says "1 unpaid invoice"
- [ ] Given other rows too, then it is the last one, gray, the count adds it, and "3 more" counts only the API's rows
- [ ] Given `unpaid` is null, then there is no such row; given nothing else, the row shows and not "caught up"
- [ ] Given Review, then it is named "Review: 2 unpaid invoices" and opens Jobs with Unpaid on, and no search or other filter
- [ ] Given Review is pressed again later, after All was picked, then Unpaid is on again

## Permissions

- [ ] Given a tech, then there is no Unpaid chip, their list is asked and shown as before, and no row has Mark paid
- [ ] Given `job.view_all` without `job.close`, then there is no Unpaid chip, and one that was on is ignored
- [ ] Given the waiting invoices of a business that Jobs doesn't show, then the row has no Review

## Out of scope

- The API and the web: done. `shape.md`, "Left out"
