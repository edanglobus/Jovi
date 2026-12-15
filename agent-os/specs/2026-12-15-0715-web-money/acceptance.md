# Acceptance: Money on web, balances, lines, close week, old settlements (B102, W4)

Sources: `reference/v0-acceptance.md` F5 (balance = sum since the last settlement; Close week
settles, resets and locks its jobs; the tech sees exactly the same balance and lines as the
owner), F9/F12 ("An old settlement opens read-only"), Security (balances per business, ADR 0010);
`reference/product-spec.md` F5 ("Dani owes the business $430", "Business owes Dani $210", "with
jobs", "Close week records the payment and resets"), F12 ("period settlements with their jobs", "A
closed settlement is locked"), 8.6 (Balances and settlements: owner yes, tech own only). Design:
`design/web/reports-and-payroll` Balances and settlements; confirm words from the phone's approved
Confirm settlement dialog (B89). The API decides every number (B17, B18); these lines test what
the page asks and shows. Logic in plain `.ts` tested in node; components with `renderToString`.

## Shared balance logic (moved down, not copied)

- [ ] Given Dani -41650, Mike -18000 and Carlos 6300, when `balanceTotals` runs, then owed to you is 59650 from Dani and Mike, and you owe is 6300 to Carlos
- [ ] Given balances, when `compareBalances` sorts them, then the largest amount comes first, ties go by name, and $0 techs come last
- [ ] Given a balance below 0, above 0 and at 0, when `settleSide` runs, then it answers "received", "paid" and null
- [ ] Given `balanceTotals`, `compareBalances` and `settleSide` in `@jovi/shared`, when the phone's owner balances and settle dialog use them, then their tests still pass

## Cards (product spec F5)

- [ ] Given Dani -41650, Mike -18000 and Carlos 6300, when the cards show, then Owed to you reads "$596.50" "From Dani and Mike" and You owe reads "$63.00" "To Carlos"
- [ ] Given three techs who owe, when the Owed to you card shows, then its detail reads "From 3 techs"
- [ ] Given no tech on a side, when that card shows, then it reads "$0.00" with no detail line

## Table (product spec F5, v0-acceptance F5)

- [ ] Given balances, when the table shows, then each tech has one row with name, status, balance and last settled, $0 techs included
- [ ] Given Dani -41650, Carlos 6300 and Sara 0, when the rows show, then they read "Owes you" "+$416.50", "You owe" "−$63.00" and "Settled" "$0.00"
- [ ] Given a tech with no name, when the row shows, then it reads "Former tech"
- [ ] Given a tech whose newest settlement closed 2026-12-05 in America/Chicago, when the row shows, then Last settled reads "Dec 5, 2026"; with none it reads "—"
- [ ] Given balances, when the table shows, then rows keep the `compareBalances` order

## Tech drawer and lines (v0-acceptance F5 "same balance and lines")

- [ ] Given the owner opens Dani's row, when the drawer opens, then it asks `listLedgerEntries` with that business, Dani's id and 20 a page, and shows "Dani owes you" and "$416.50"
- [ ] Given Dani's open lines, when the drawer shows them, then each line has the phone's title, date and signed amount (job type, "Amount corrected")
- [ ] Given a next page, when Show more is pressed, then the next cursor is asked and the lines are added below
- [ ] Given Sara at $0 with no open lines, when her drawer opens, then it reads "All settled with Sara" and has no Close week

## Close week (v0-acceptance F5, product spec F5)

- [ ] Given Dani owes $416.50, when Close week is pressed, then the drawer reads "Mark $416.50 as received?" and "Confirm that Dani paid you. This closes Dani's week and starts a new balance at $0."
- [ ] Given the business owes Carlos $63.00, when Close week is pressed, then it reads "Mark $63.00 as paid?" and "Confirm that you paid Carlos. This closes Carlos's week and starts a new balance at $0."
- [ ] Given the confirm step, when Cancel is pressed, then nothing is sent
- [ ] Given the confirm step, when the owner confirms, then `closeSettlement` is sent with that business and tech and an Idempotency-Key, and balances, that tech's lines and the history are read again
- [ ] Given a confirm that failed, when Try again is pressed, then the same Idempotency-Key is sent, so one settlement at most
- [ ] Given 409 `nothing_to_settle`, when the owner confirms, then it reads "Already settled" and balances are read again
- [ ] Given another failure, when it arrives, then it reads "Couldn't complete settlement" with Try again
- [ ] Given the browser is offline, when the confirm step shows, then Confirm is off
- [ ] Given a reload failed and "Couldn't refresh" shows, when the confirm step shows, then Confirm and Settle up are off (Close week settles the live balance, not the held one)
- [ ] Given Settle up, when it is pressed, then a menu lists every tech with a balance not 0 with name and amount, and picking Carlos opens his drawer at the confirm step

## Settlement history and old settlements (v0-acceptance F12, product spec F12)

- [ ] Given balances for Dani and Carlos, when the history loads, then `listSettlements` is asked once per tech with that business and 10 a page
- [ ] Given settlements of both techs, when the history shows, then the 10 newest show, newest first
- [ ] Given a settlement of -41650 with 14 entries closed 2026-12-05, when its row shows, then it reads "Dani", "Closed Dec 5, 2026 · 14 lines" and "$416.50 received"; a settlement of 6300 reads "$63.00 paid"
- [ ] Given no settlement yet, when the history shows, then it reads "No settle-ups yet"
- [ ] Given a tech's history failed, when the page shows, then the table stays and "Couldn't load settle-ups" shows with Try again
- [ ] Given the owner opens a settlement, when the drawer opens, then it asks `getSettlement` with its id and business and shows its lines
- [ ] Given a settlement drawer, when it shows, then it has no Close week, no correction and no other button that changes anything (read-only)

## States (B99 states)

- [ ] Given balances are loading with nothing held, when the page shows, then the loading state shows
- [ ] Given no tech with entries, when the page shows, then "No balances to settle" shows and no Settle up
- [ ] Given balances failed to load, when the page shows, then "Money couldn't load" shows with Try again, and Try again asks again
- [ ] Given data was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held data and Settle up is off
- [ ] Given data was held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above it
- [ ] Given the `/money` route, when it renders, then it shows the money page, not "Coming soon"

## Permissions (display only; the API decides, 8.6, ADR 0010)

- [ ] Given a person with `balance.view_all` in two businesses, when the page opens, then every call names the first business by id
- [ ] Given a person with no business giving `balance.view_all`, when the page shows, then "No access to money" shows and nothing is asked
- [ ] Given a person with `balance.view_all` but not `settlement.manage`, when the page shows, then there is no Settle up and no Close week
- [ ] Given business A's money is shown, when the business in view changes to B, then A's balances, lines and history are not kept while B's load
- [ ] Given the balances answer 403 or 404, when the page shows, then held data no longer shows and the error state shows

## Out of scope

- Owner correction on web (no approved web design, needs-edan), Jobs / Collected / Their share
  columns, period chips, Collected this week and Next settle-up cards, Export to Excel of
  balances or a settlement, See all and week grouping, job type names on settlement lines,
  payroll designs. See `shape.md`
