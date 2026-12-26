# Acceptance: Money hides what a refusal took back (B731)

Sources: `reference/v0-acceptance.md` ("Disabling a tech blocks that business at once") and the approved rule of
`2026-12-25-2330-jobs-to-settle` ("the list is refused, then its name and amount are gone"). "Refused" is `not_found`,
`permission_denied` or `no_business`; each first line of a part is tested with all three. "Pin" is green before and after.

## Money and a tech's balance

- [x] Given balances on Money, when the next read is refused, then the total, names and amounts are gone, and the refused line and Try again show
- [x] Given a tech's balance, when the balances are refused, then the name, the amount, the lines and Close week are gone, and the refused line and Try again show
- [x] Given refused balances on either screen, when the next read has no network or gets a 500, then no name or amount comes back
- [x] Given refused balances on either screen, when Try again is answered, then the balances show again
- [x] Given an open Settle up or Close week, when the balances are refused, then the check closes, nothing is sent, and it stays closed when the balances are back
- [x] Given a settle note that names a tech, when the balances are refused, then the note is gone, also when the balances are back
- [x] Given a settle-up on its way, when the balances are refused and its answer then lands, then no name or amount shows, and no note comes
      back with the balances

## Lines and a person's own balance

- [x] Given a tech's lines, when they are refused, then every line is gone and the refused line and Try again show
- [x] Given two pages of lines, when Show more is refused for the third, then the first two are gone too
- [x] Given refused lines, when the next read has no network, then no line comes back
- [x] Given two techs' lines read before, when one tech's are refused, then the other's page shows no line with no network
- [x] Given a person's own balance card, when its balance is refused, then the amount and the lines are gone, also after a next read with no network

- [x] Given a tech's lines, when only they are refused, then the refused line speaks of lines, not balances

## Settle-ups

- [x] Given the settle-ups list, when it is refused, then rows and tech chips are gone, also after a next read with no network
- [x] Given every tech's settle-ups read before, when one tech's are refused, then opening the list again with no network shows no name or amount
- [x] Given a refused list, when access is back and it is opened again right away, then the rows show
- [x] Given a loaded list, when its next page is refused, then the rows and chips are gone
- [x] Given one settle-up, when it is refused, then its name, amounts, jobs and Export are gone, also after a next read with no network
- [x] Given My settle-ups, when the balance or the list is refused, then both are gone, also after a next read with no network

## History

- [x] Given a month's jobs, when the list or its next page is refused, then customers, techs, amounts and tiles are gone, also after a next read with no network
- [x] Given a month or the months list, when its numbers are refused, then "You no longer have access to this business." shows and no amount does
- [x] Given a month's jobs, when only its numbers are refused, then no job comes back after a read with no network, nor when the month is opened again
- [x] Given a month's jobs, when the jobs under the Closed chip are refused, then no job shows when the month is opened again, with no
      network or right away
- [x] Given jobs still on their way, when the month's numbers are refused and the jobs then land, then no job shows with no network
- [x] Given two months read before, when one's numbers are refused, then the other shows no job with no network
- [x] Given a month gone because its list or its numbers were refused, when access is back and it is opened or read again right away, then the jobs show

## Unchanged

- [x] Pin: given any of these screens with data, when a read has no network, then the data stays as today
- [x] Pin: given any of these screens with data, when a read gets a 500, then the data stays as today

## Permissions

- [x] Given two businesses on Money, when A's balances are refused, then only A's names and amounts go and B can still settle

## Out of scope

- History's month tiles and month totals when a read with no network follows a refusal: their keys are shared with owner-job,
  past-job, search and insights, so all must change together. Those answers hold totals and no names, and a month's refusal empties the held job lists, which
  do hold names. A row of its own
- Question a line (it never reads again under its data), a refused export, the filter sheet's job count
- Owner job and Past job (B713), the web, the API
