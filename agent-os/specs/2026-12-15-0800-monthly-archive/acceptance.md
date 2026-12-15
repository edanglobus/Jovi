# Acceptance: Monthly archive and Excel export per settlement (B71)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F12 ("Monthly archive (newest first: revenue, profit, jobs,
settlement open/closed), period settlements with their jobs", "Excel export (V0) on every ...
settlement", "Permissions: owner sees all; tech sees only own jobs, settlements and months",
"A closed settlement is locked"), F5, 8.6 (audit of export); `reference/v0-acceptance.md` "F9,
F12" ("Monthly revenue equals the sum of jobs closed that month in the business time zone",
"An old settlement opens read-only", "its totals match the screen") and "Security and
permissions".

## Months archive (API)

- [ ] Given a business created in 2026-09 and today in 2026-11, when the owner lists months, then the answer has 2026-11, 2026-10, 2026-09 in that order, a month with no job included with zeros
- [ ] Given done jobs of $50.00 and $300.25 closed in 2026-10 and a canceled job, when the owner lists months, then 2026-10 has `revenueCents` 35025, `jobsDone` 2 and `businessProfitCents` equal to `getMonthInsights` for 2026-10
- [ ] Given a job closed at 23:30 on Oct 31 in the business time zone (Nov 1 in UTC), when months are listed, then it counts in 2026-10
- [ ] Given months in 2025 and 2026, when listed, then `years` has 2026 then 2025, each the sum of its months' revenue and jobs
- [ ] Given a business older than `HISTORY_MAX_MONTHS` months, when listed, then only the newest `HISTORY_MAX_MONTHS` months are answered

## Settlement state (API)

- [ ] Given the current month, when months are listed, then its `settlement` is `open` even with every move settled
- [ ] Given a past month with a move not in any settlement, when listed, then its `settlement` is `open`
- [ ] Given a past month whose every move is in a settlement, when listed, then its `settlement` is `closed`
- [ ] Given a past month with no ledger move, when listed, then its `settlement` is `closed`
- [ ] Given a settled month and a correction written in it later, not settled yet, when listed, then the month is `open` again

## Months archive errors (API)

- [ ] Given a `businessId` that is not a uuid, when months are listed, then 400 `validation_failed` with path `businessId`
- [ ] Given no token, when months are listed, then 401 `not_signed_in`

## Settlement export (API)

- [ ] Given a closed settlement of 3 moves on 2 jobs, when the owner exports it, then the Jobs sheet has 2 rows and the Moves sheet 3 rows, newest first
- [ ] Given a settlement, when exported, then `settlement` equals what `getSettlement` answers and the Summary Total and the Moves sum equal `settlement.amountCents`
- [ ] Given a job move of $73.50 and a correction of -$10.00 on the same job, when exported, then that job's Tech move cell reads 63.50 and the Moves sheet shows 73.50 and -10.00
- [ ] Given a settled job, when exported, then its row shows closed date in the business time zone, job type, customer and the amount in dollars with 2 decimals
- [ ] Given an export, when it is done, then one `export.run` audit entry for the business is recorded with the caller, and no personal value
- [ ] Given a settlement exported twice, when compared, then no ledger, settlement or job row changed (read-only)

## Settlement export errors (API)

- [ ] Given a `settlementId` that is not a uuid, when exported, then 400 `validation_failed` with path `settlementId`
- [ ] Given no settlement with that id in the business, when exported, then 404 `not_found`
- [ ] Given no token, when exported, then 401 `not_signed_in`

## Permissions (API)

- [ ] Given a tech, when they list months, then `scope` is `own`, numbers count only their jobs with `earningsCents`, and `businessProfitCents` is null
- [ ] Given a tech whose own moves of a past month are all settled while another tech's are not, when they list months, then that month is `closed` for them
- [ ] Given a tech, when they export their own settlement, then they get the file
- [ ] Given a tech, when they export another tech's settlement, then 404 `not_found`
- [ ] Given a tech's own settled job closed 24 hours ago or more, when they export the settlement, then its Customer cell is empty
- [ ] Given a user of business A, when they list months or export with `businessId` of business B, then 404 `not_found`
- [ ] Given a dispatcher without `balance.view_own`, when they export a settlement, then 403 `permission_denied`
- [ ] Given a user of business A, when they export a settlement of business B with `businessId` of A, then 404 `not_found`
- [ ] Given an owner turned off in the business after the token was issued, when they list months, then 404 `not_found`

## History screen (phone)

- [ ] Given the Money tab, when History is pressed, then the History screen opens
- [ ] Given the months answer, when shown, then each year card reads "<year> · $<revenue> revenue · <jobs> jobs so far" and its months follow newest first
- [ ] Given an owner's month, when shown, then the row reads "<Month>" and "$18,420 · profit $9,870 · 142 jobs"
- [ ] Given a month with `settlement` open or closed, when shown, then the row shows the Open or Closed pill
- [ ] Given a month row, when pressed, then Month detail of that month opens, and Back returns to History
- [ ] Given no month with a job, when the screen loads, then it shows the History Empty state
- [ ] Given the list fails or the phone is offline, when the screen loads, then it shows the Error (Try again) or Offline state from the design

## Month detail (phone)

- [ ] Given a month with `settlement` open, when Month detail shows, then the subtitle reads "Settlement open. Export sends exactly what you see."
- [ ] Given a month with `settlement` closed, when Month detail shows, then the subtitle reads "Settlement closed. Export sends exactly what you see."

## Permissions (phone)

- [ ] Given a tech, when the History screen shows, then each month row shows "earned $X" and no profit

## Out of scope

- Settle-ups tab, one settle-up with its jobs and phone export per settlement (Design missing),
  settle-up weekday ("closes Fri"), History export button, compare, year view, PDF, imported
  years. See `shape.md`
