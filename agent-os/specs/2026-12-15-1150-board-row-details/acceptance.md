# Acceptance: board rows carry job number and customer name (B121)

Source: product spec F7 (owner board) and 8.6 ("See customer details": owner yes, tech only on
own active job), B155 (job number), and the approved web design
`design/web/01-dashboard-owner-and-dispatcher/` (Default: "Job / customer" column, approved
2026-12-13). API lines test the route (`board.routes.test.ts`), the repo (`board.repo.test.ts`)
and the database function (`supabase/tests/board.sql`).

## Job number (B155, already shipped)

- [x] Given a job with number 1042, when the owner asks the board, then its row carries `number` 1042 (covered by `job_number.sql` and `board.repo.test.ts`)

## Customer name

- [x] Given a job for a customer named "Derrick Cho", when the owner asks the board, then its row carries `customerName` "Derrick Cho" on every list it is in (Open now, Today, Closed)
- [x] Given a job whose customer has no name, when the owner asks the board, then its row carries `customerName` null
- [x] Given a job whose customer was erased, when the owner asks the board, then its row carries `customerName` null and the job stays on the board
- [x] Given a board row, when the owner asks the board, then it carries no customer phone or address
- [x] Given the database answer, when the repo reads it, then `customer_name` becomes `customerName` and a missing or non-text value fails the parse
- [x] Given the contract, when `getBoard` is read, then `BoardJob` has `customerName` as a string or null

## Permissions

- [x] Given a person with `job.view_all` but without `customer.view` in the business, when they ask the board, then every row carries `customerName` null
- [x] Given an owner whose `customer.view` is taken away after the token was issued, when they ask the board, then names are null (checked live)
- [x] Given a tech (no `job.view_all`), when they ask the board, then the answer is still 403 and the database refuses (42501)
- [x] Given two businesses with customers of the same phone (different names), when the owner of one asks the board, then each row's name is its own business's customer

## Out of scope

- Showing the number and name on web and phone rows (B186), customer phone or address on the board, tapping a row (B101)
