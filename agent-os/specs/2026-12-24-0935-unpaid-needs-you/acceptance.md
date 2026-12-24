# Acceptance: unpaid invoices under Needs you on Today (B590, API and web)

Sources: V0 F16, `design/v4/ux-review/web-today.png`. Each line becomes one test. "Waiting" is defined in
`shape.md`, "When it shows". `unpaid` is the field of `GET /v1/board`.

## What counts (API)

- [x] Given a done job whose invoice was sent 8 days ago, when the board is read, then `unpaid` is 1 invoice and its total with tax
- [x] Given an invoice sent `UNPAID_NEW_DAYS` days ago or today, then `unpaid` is null
- [x] Given an invoice sent at 11:30 PM business time, when its eighth business day starts, then it counts, and one minute before it does not
- [x] Given two waiting invoices of 9500 and 10284 cents and one sent yesterday, then `unpaid` is 2 invoices and 19784
- [x] Given no invoice, only a draft, or a paid one, then `unpaid` is null
- [x] Given a waiting invoice is marked paid, then it leaves `unpaid`; after Undo paid it is back
- [x] Given a version sent 10 days ago and a newer one sent today, then `unpaid` is null
- [x] Given a version sent 10 days ago and a newer draft, then `unpaid` has the sent version's total
- [x] Given an invoice sent 8 days ago, when its email is sent again (`documents.resend_invoice`), then the days do not start again and it still counts
- [x] Given a waiting invoice whose job is open, canceled or deleted, then it does not count
- [x] Given a waiting invoice of $0.00, then `unpaid` is 1 invoice and 0

## The rest of the board

- [x] Given a waiting invoice, then `needsYou`, `needsYouCount`, `techs` and `totals` are as without it
- [x] Given a board answer with `unpaid`, when it is read with the contract of the version before, then it parses and the field is left out
- [x] Given the reasons of Today, then "unpaid" is not one of them
- [x] Given `getMoneyToActOn`, then its answer is as before

## Permissions

- [x] Given `job.view_all` without `job.close`, then `unpaid` is null and the rest of the board is there
- [x] Given a caller who lost `job.close` after the token was issued, then `unpaid` is null
- [x] Given a tech, when they read the board, then the answer is 403 `permission_denied`
- [x] Given waiting invoices in business B, when the owner of A reads A's board, then `unpaid` is null; B's board is 404 `not_found`
- [x] Given a signed-in person or `jovi_api` at the database, when they call `jobs.unpaid_waiting` or `documents.unpaid_sent`, then it is refused

## Cost

- [x] Given 20 businesses with 500 jobs each and mostly paid invoices, when the waiting read is planned, then `documents.invoices` is read only by index

## Web

- [x] Given 2 waiting invoices of $815.00, then Needs you has "2 unpaid invoices" over "$815.00 · sent over a week ago"
- [x] Given 1 waiting invoice, then the title is "1 unpaid invoice"
- [x] Given late, not closed and balance rows too, then the unpaid row is the last one, and its line is not amber
- [x] Given the row, then its button is "Review", named "Review: 2 unpaid invoices", and opens `/jobs?view=unpaid`
- [x] Given `unpaid` is null, then there is no such row
- [x] Given nothing else needs the owner, then the card shows the row and not "Nothing needs you right now"
- [x] Given more rows than the API lists, then the unpaid row shows and "3 more" counts only the API's rows
- [x] Given a day with no jobs and a waiting invoice, then the board is not empty and no first job is offered

## Out of scope

- The phone's row (the other half of B590, stays open)
- One row per invoice, Mark paid on Today, a filter by age in Jobs, a link to one age
- Reminders to customers, due dates, voiding an invoice (B591)
- A live signal for invoices
