# Acceptance: owner balances screen (B89)

Each line becomes one test with the same words. Sources: `reference/v0-acceptance.md` F5 (balance
= sum since the last settlement; Close week settles, resets and locks; tech sees the same
balance and lines, only their own), Security (per business, ADR 0010); `reference/product-spec.md`
F5 ("Per tech ... owes ... with jobs", "Close week records the payment and resets") and 8.6
(owner sees all balances, tech own only). Database lines become pgTAP in
`supabase/tests/ledger_balance.sql`; API and mobile lines vitest.

## Database and API: names on balances

- [ ] Given techs with entries, when the owner reads balances, then each row has the tech's name as the business sees it
- [ ] Given a tech whose person was deleted, when the owner reads balances, then that row's name is null and the balance is unchanged
- [ ] Given a tech, when they read balances, then they get only their own row, with their name
- [ ] Given the owner, when they call `GET /v1/balances`, then each balance has `techId`, `techName` and `balanceCents`

## Total and rows (mobile logic)

- [ ] Given Dani -41650 and Mike -18000 and Carlos 6300, when the total is made, then "Owed to you" is $596.50 and the line reads "You owe Carlos $63.00"
- [ ] Given two techs the business owes, when the total is made, then the line reads "You owe 2 techs" with their sum
- [ ] Given no tech the business owes, when the total is made, then no "You owe" line shows
- [ ] Given balances, when the rows are made, then techs at 0 are left out, the largest amount comes first and ties go by name
- [ ] Given a row below 0, then it reads "Owes you" with the amount shown positive; above 0, "You owe them"
- [ ] Given a row with no name, then it reads "Former tech"
- [ ] Given no row with a balance, when the screen shows, then it reads "No balances to settle"
- [ ] Given loading, offline or a failed read with no list yet, then the screen shows that state; a failed reload keeps the last list

## Tech balance and lines

- [ ] Given the owner taps a tech, when the tech screen opens, then it asks that tech's balance and lines in that business

## Close week

- [ ] Given Dani owes $416.50, when the owner opens Close week, then the dialog reads "Mark $416.50 as received?" and "Confirm that Dani paid you. This closes Dani's week and starts a new balance at $0."
- [ ] Given the business owes Carlos $63.00, when the owner opens Close week, then the dialog reads "Mark $63.00 as paid?" and "Confirm that you paid Carlos. This closes Carlos's week and starts a new balance at $0."
- [ ] Given the dialog, when the owner taps Cancel, then nothing is sent
- [ ] Given the dialog, when the owner confirms, then `closeSettlement` is sent with that business and tech, and balances and lines are read again
- [ ] Given a confirm that failed, when the owner taps Try again, then the same Idempotency-Key is sent, so one settlement at most
- [ ] Given 409 `nothing_to_settle`, when the owner confirms, then it reads "Already settled" and balances are read again

## Permissions

- [ ] Given a person with `balance.view_all` in a business, when the Money tab shows, then they get the by-tech Balances for it and no own-balance card
- [ ] Given a tech (`balance.view_own` only), when the Money tab shows, then they get their own card only (B19 unchanged)
- [ ] Given a person without `settlement.manage`, when a tech screen shows, then there is no Close week button; a tech at $0 has none either
- [ ] Given an owner of two businesses, when the Money tab shows, then each business has its own Balances and every call names that business
- [ ] Given business A's owner, when they read business B's balances, then they get 404 (API unchanged)

## Out of scope

- The "This week · dates" line, the Close week button's place, and closing a $0 tech (needs Edan)
- First-visit tooltip, "Change dates", cash receipt confirmation, tap a line to open the job
- Settlement history on the phone, web Money (B102)
