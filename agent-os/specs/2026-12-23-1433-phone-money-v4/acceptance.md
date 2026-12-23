# Acceptance: phone Money starts with who owes you (B381)

Each line becomes one test with the same words. Dani owes $310.00, Mike $106.50, the business owes Carlos
$63.00, Sara is even.

## API: jobs since the last settle-up

- [ ] Given a tech with entries on 3 jobs, one of them corrected, and no settle-up, when balances are read, then `jobs` is 3 and `settledAt` is null
- [ ] Given a settle-up and 2 jobs closed after it, then `jobs` is 2 and `settledAt` is the time of the last settle-up
- [ ] Given two settle-ups, then `settledAt` is the newer one's time
- [ ] Given a job settled and then corrected, then it counts once in `jobs`
- [ ] Given everything is settled, then `balanceCents` is 0, `jobs` is 0 and `settledAt` is set
- [ ] Given a tech with no entries who reads their own, then one row with `balanceCents` 0, `jobs` 0 and `settledAt` null
- [ ] Given open and settled entries, then balance, jobs and last settle-up are the same as in `ledger.open_balances` (Today)
- [ ] Given the route, then it answers `jobs` and `settledAt` as a UTC time, and every balance is the number it was before

## Permissions

- [ ] Given a tech, when they read balances, then they get only their own row, with only their own jobs and last settle-up
- [ ] Given an owner of business B, or a caller without `balance.view_own`, when they read business A's balances, then the database refuses as before
- [ ] Given entries and settle-ups of the same tech in business B, then business A's `jobs` and `settledAt` don't count them
- [ ] Given `ledger.balances` after the migration, then only `jovi_api` may run it
- [ ] Given no `settlement.manage`, then no row has Settle up
- [ ] Given a tech, then Money shows no total card, no Settle up card, no other tech and no settle-up day

## Who owes you

- [ ] Given balances, then the total and one row per tech with Settle up come before This month and History
- [ ] Given Dani -31000, Mike -10650 and Carlos 6300, then the card reads "Techs owe you", "$416.50" and "You owe Carlos $63.00"
- [ ] Given two techs the business owes, then the line reads "You owe 2 techs $120.00"; given none, then no line
- [ ] Given no tech owes, then the card reads "$0.00"
- [ ] Given one owner business and settle-up weekday 5, then the line under the title reads "Settle-up day is Friday"
- [ ] Given two owner businesses, no `business.manage`, or the day not read, then there is no line under the title

## Settle up rows

- [ ] Given Dani, Carlos and Sara, then their rows read "Dani owes $310.00", "You owe Carlos $63.00" and "All settled with Sara"
- [ ] Given balances, then the largest amount comes first, ties go by name, and $0 techs come last
- [ ] Given 6 jobs and a last settle-up at 2026-12-19T03:00Z in New York, then the line reads "6 jobs since Fri, Dec 18"; given 1 job, "1 job since Fri, Dec 18"
- [ ] Given 6 jobs and no settle-up, then the line reads "6 jobs"
- [ ] Given no open job, then the line reads "Last settled Fri, Dec 18"
- [ ] Given a zero balance, then it has no Settle up button
- [ ] Given a row with no name, then it reads "Removed person owes $5.00" and still has Settle up
- [ ] Given a balance not 0 and `settlement.manage`, then the row's button is read aloud as "Settle up with Dani"
- [ ] Given a tap on the row beside the button, then that tech's balance and lines open, as today

## Settling

- [ ] Given Dani's Settle up, then the dialog asks "Mark $310.00 as received?" and nothing is sent; given Carlos's, "Mark $63.00 as paid?"
- [ ] Given Mark as received, then `closeSettlement` is sent with that business, that tech and the balance seen, and balances and that tech's lines are read again
- [ ] Given the answer is settled, then the dialog closes and the success haptic plays
- [ ] Given a failure and Try again, then the same Idempotency-Key is sent
- [ ] Given `balance_changed` or `nothing_to_settle`, then the dialog closes, balances are read again and the line over the rows says why
- [ ] Given Dani's dialog was closed while it sent and Mike's is open, when Dani's answer comes, then Mike's dialog stays as it was and can be confirmed
- [ ] Given Dani's dialog was closed while it sent, when it fails, then the line over the rows reads "Couldn't complete settlement with Dani"; the next Settle up clears it
- [ ] Given the tech's balance screen, then Close week works as before with the same dialog

## Look back

- [ ] Given an owner, then Look back comes after Settle up with This month, History and Settle-ups, each opening the screen it opened before
- [ ] Given a tech, then Look back comes first with This month, History and My settle-ups, then their own balance card
- [ ] Given `analytics.view_all` in the business This month shows, then its line reads "Income, profit, best job types"; without it, "Your earnings and best job types"
- [ ] Given a person who owns one business and works in another, then the owner parts, Look back once, then the balance card of the other business

## The tech's view keeps working

- [ ] Given a tech, then the card shows the same balance words, lines, Show more and "Question a line" as before
- [ ] Given a person with no balance in any business, then "No balance of your own to show here yet." shows as before

## States and layout

- [ ] Given loading, offline or a failed read with no list, then the words are as before, with Try again when it failed, and Look back still shows
- [ ] Given a failed reload, then the last list stays
- [ ] Given no tech with entries, then "No balances to settle" shows; given only $0 techs, then their rows show
- [ ] Given the page, then it scrolls as one, with the tab bar's room under it
- [ ] Given large text or a narrow phone, then the button moves under the words and nothing is cut (looked at by hand next to the picture)
- [ ] Given the app's bundle, then it stays under `bundle-limit.json` with no new library

## Old lines this replaces

The test writer changes only these; every other test of these features stays.

- `2026-12-15-0630-owner-balances`: "Owed to you" is "Techs owe you"; "techs at 0 are left out" (now last); the row
  words "Owes you" and "You owe them"; "No balances to settle" with only $0 rows
- `phone-shell.test.ts`: the balances' own scroll with the bar's room (now `TabScreen scroll`)
- `ledger_balance.sql`: exact rows of `ledger.balances` get the two new fields; `today_api.sql`: its comparison
  with `ledger.balances` compares them too
- Every fixture of a `listBalances` answer (api, web, phone tests) gets `jobs` and `settledAt`

## Out of scope

- "Jobs since" on the web's Money (it keeps Last settled), "(disputed)" names on the phone
- A v4 look for the tech's balance card and screen, Settle-ups, History, This month (B354, B461, B462)
- Settle-ups inside History, a reminder to settle, any change to who may see what
