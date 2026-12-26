# Acceptance: unpaid invoices in Jobs and on Today, on the phone (B589, B590)

Sources: V0 F16, the specs of B564, B373 and B590, `design/v4/calendar-customers/phone-jobs.png`. Each line becomes one test.

## Jobs: what shows

- [x] Given an owner, when Jobs asks for the table, then every ask has `withUnpaid: true`
- [x] Given the chips, then they are All, Needs you, In progress, Unpaid, Canceled and Filters, in that order
- [x] Given Unpaid is pressed, then the ask has `unpaid: true` and no `statuses`, a picked status goes, and date, tech, payment and search stay
- [x] Given two unpaid jobs of 9500 and 10284 cents, when Unpaid is on, then the line is "2 jobs" and "$197.84 unpaid"
- [x] Given a narrowed list with money paid and unpaid, then the line is "$835 paid, $95 unpaid"; with nothing unpaid "$835 total" as before
- [x] Given an unpaid done job of another day, then it is under Needs you with "$95 not paid, Dec 19" in amber and a Mark paid button; one of today says its time
- [x] Given an invoice total with tax, then the row says the invoice's total, with its cents, not the job's amount
- [x] Given an unpaid open or canceled job, then its line starts with "$95 not paid" in amber, and it has Mark paid and no other amount
- [x] Given a late unpaid job with the tech's phone, then its button is Call and its line ends with "$95 not paid"; with no phone it is Mark paid
- [x] Given a done job that is not unpaid, then its row is as before
- [x] Given two rows with Mark paid, then each button is read with the job it is about
- [x] Given Unpaid alone and no job, then it says "No unpaid jobs" with its second line; with a search too, "No jobs match"

## Jobs: Mark paid

- [x] Given Mark paid is pressed, then the check shows the number and total, no job opens, and nothing is sent or read
- [x] Given the check, then Confirm is off until a way is picked; Cancel sends nothing
- [x] Given Confirm is pressed twice at once, then `payInvoice` goes once with the invoice's id, the way and an Idempotency-Key
- [x] Given it worked, then the check closes, "Invoice 1042 is marked paid" shows, and the list is read again without the row
- [x] Given `invoice_paid`, `invoice_replaced`, a 403 or a 404, then the check closes, a line says why and the list is read again
- [x] Given no network or a 500, then the check stays with its line, and Confirm with the same way sends the same key
- [x] Given a check opened again after a failure, then Confirm sends a new key
- [x] Given a repeat that answers an invoice not paid any more, then the line says so, not that it is paid
- [x] Given the line shows, when a chip is pressed or a search is typed, then it goes
- [x] Given the list is refused while the check is open, then the check is gone
- [x] Given it came back and the check is open again, when the old Confirm is answered late, then the open check stays as it is

## Today

- [x] Given 2 waiting invoices of $815.00, then Needs you has "2 unpaid invoices" over "$815, sent over a week ago"; 1 says "1 unpaid invoice"
- [x] Given other rows too, then it is the last one, gray, the count adds it, and "3 more" counts only the API's rows
- [x] Given `unpaid` is null, then there is no such row; given nothing else, the row shows and not "caught up"
- [x] Given Review, then it is named "Review: 2 unpaid invoices" and opens Jobs with Unpaid on, and no search or other filter
- [x] Given Review is pressed again later, after All was picked, then Unpaid is on again

## Permissions

- [x] Given a tech, then there is no Unpaid chip, their list is asked and shown as before, and no row has Mark paid
- [x] Given `job.view_all` without `job.close`, then there is no Unpaid chip, and one that was on is ignored
- [x] Given the waiting invoices of a business that Jobs doesn't show, then the row has no Review

## Out of scope

- The API and the web: done. `shape.md`, "Left out"
