# Acceptance: web Money and Insights to v4 (B347)

Each line becomes one test with the same words, but the "Real browser" lines, checked by hand. Part 1 is
PR 697, part 2 the next PR (see `shape.md`). Dani owes $416.50, Mike $180.00, the business owes Carlos
$63.00, Sara is even.

# Part 1: Money

## Who owes you

- [x] Given balances, then the total and one row per tech with Settle up come before This month and History
- [x] Given Dani -41650, Mike -18000 and Carlos 6300, then the strip reads Techs owe you "$596.50" "From Dani and Mike" and You owe "$63.00" "To Carlos"
- [x] Given three techs who owe, then the line reads "From 3 techs"; given no tech on a side, then "$0.00" with no line
- [x] Given open questions, then the questions line still shows under the header, above the strip

## Settle up

- [x] Given balances, then the table has the band "Settle up" and a row per tech, largest first and $0 techs last, with avatar and name, status, last settled and balance
- [x] Given Dani, Carlos and Sara, then their rows read "Owes you" "+$416.50", "You owe" "−$63.00" and "Settled" "$0.00"
- [x] Given a zero balance, then it has no Settle up button
- [x] Given a balance not 0 and `settlement.manage`, then the row has Settle up, named "Settle up with Dani"
- [x] Given Dani's Settle up is pressed, then his drawer opens on "Mark $416.50 as received?" and nothing is sent; given Carlos's, then on "Mark $63.00 as paid?"
- [x] Given Mark as received is pressed, then `closeSettlement` is sent once with that business and tech, and the row then shows the API's new balance with no button
- [x] Given offline, or a failed reload with "Couldn't refresh", when Settle up is pressed, then nothing opens and nothing is sent
- [x] Given Dani's Confirm still sends and Mike's step is open, when Dani's answer comes (settled, already settled or failed), then Mike's step stays as it was
- [x] Given Dani's step was closed while it sent, when it fails, then a banner on the page says so, names Dani, and its Settle up opens his step again
- [x] Given the banner for Dani, when his balance reads $0.00 and later he owes again, then the banner doesn't come back
- [x] Given Dani's step was opened again while the first still sends, when that one settles, then no step for $0.00 is left
- [x] Given the business changed while Dani's Confirm sent, when it answers, then nothing of it shows and the new business's step stays
- [x] Given a click on a row, or Enter on its open button, then the tech drawer opens with the open lines and the row is marked
- [x] Given the drawer opened from a row, when it closes, then the focus is back on that row's open button
- [x] Given a tech with an open question, then the name reads "Naomi (disputed)"
- [x] Given the page, then the header has no Settle up menu, and no text counts jobs since the last settle-up

## Look back

- [x] Given `analytics.view_all`, then Look back shows after Settle up with This month, a link to `/insights`, and History, a link to `/insights/history`
- [x] Given no `analytics.view_all`, or Insights shows another business than Money, then Look back does not show

## Settlement history

- [x] Given settlements of two techs, then the band "Settlement history" has the 10 newest, newest first, last on the page
- [x] Given Dani's settlement of -41650 with 14 entries closed 2026-12-05, then its row reads "Dani", "Dec 5, 2026", "14 lines", "$416.50 received"; one of 6300 reads "$63.00 paid"
- [x] Given a click on a row, or Enter on its open button, then that settlement opens read only
- [x] Given no settlement, or they are loading, then the card says "No settle-ups yet" or "Loading settle-ups…" under its title
- [x] Given one tech's history failed, then the banner with Try again shows, and the rows that were read stay
- [x] Given every tech's history failed, then the banner with Try again shows under the title Settlement history

## Money opens by URL (B346)

- [x] Given `/money?settle=<techId>&business=<id>`, then that tech's confirm step opens on the new page, nothing is sent, and closing it leaves `/money`
- [x] Given held balances and the fresh read still out, when the person opens a drawer first, then the URL's drawer never takes its place
- [x] Given `/money?questions=open&business=<id>`, then the questions drawer opens; given another business's id, then neither link opens anything
- [x] Given the tests of `money-url.dom.test.tsx`, then they pass unchanged

## States and layout

- [x] Given loading, error, empty, offline, a failed reload, or a time zone not known, then the page shows what it showed before, in the same words
- [x] Given 899 px, then each tech is a card with name, balance, status, "Last settled Dec 5, 2026" and the same Settle up button; each settlement a card with "Closed Dec 5, 2026 · 14 lines"
- [x] Given a tech never settled, then the wide row reads "—" and the card has no last settled line
- [x] Real browser at 390, 700, 900 and 1440 px: no sideways page scroll, every Settle up button can be reached, a long name is cut with "…"

## Permissions

- [x] Given no `settlement.manage`, then no row has Settle up, and the tech drawer no Close week
- [x] Given no business with `balance.view_all`, then "No access to money" shows and nothing is asked
- [x] Given two businesses, then every call names the first with `balance.view_all`; when the business changes, then no balance, name or settlement of the first shows and the drawer closes
- [x] Given the balances answer 403 or 404, then no held balance, settlement or Look back shows

## Old lines this replaces

The test writer changes only these; every other old Money test stays, changed only in how a part is found.

- `2026-12-15-0715-web-money`: the Settle up menu line; the label "Owed to you"; the wide history row's
  "Closed Dec 5, 2026 · 14 lines" (now two lines); in "Settle up is off" the row's button is `aria-disabled`

# Part 2: Insights (the next PR)

## This month

- [ ] Given a month, then the strip shows Revenue, Business profit, Jobs, Avg. ticket and Cancel rate with the values and change lines of before
- [ ] Given good and bad news, then a change line is green or red; "Same as Oct" is gray; no value to compare, no line
- [ ] Given highlights, then the Highlights card has a row each, in the API's order, and See jobs opens the same `/jobs` link as before; given none, no card
- [ ] Given the month button is pressed, then the menu offers the same 12 months with the shown one marked, works with arrow keys and Escape, and a pick changes the URL as before
- [ ] Given breakdowns, then the seven cards show in the same order with the same titles, rows, amounts and subtitles
- [ ] Given a bar, row or column with a value, then it is a link with the same href and name as before; "Not set" and no tech stay plain
- [ ] Given a column chart, then only the top (or asked) bar is ink, and each bar's words can be read by a screen reader
- [ ] Given the breakdowns are loading or failed, then only their place says so, with Try again

## Technician payroll

- [ ] Given tech pay, then the table has a row per tech in the API's order, and the strip shows the API's total for Jobs, Revenue, Parts paid back and Tech share; nothing is added up in the app
- [ ] Given a share of -350, then the row reads "−$3.50"
- [ ] Given Export payroll is pressed, then `exportTechPay` gets the same month and business as before; given no tech line, offline or an export running, then the button is off
- [ ] Given loading, failed or no tech pay, then the card keeps its title with the same words as before

## History and Compare

- [ ] Given the years, then `Segmented` offers them newest first, then All time, with the URL's year picked; a pick changes the URL as before
- [ ] Given a month's row, then it shows the same seven values; a click, or Enter on its open button, opens `/insights?month=2026-11`
- [ ] Given two months, then Compare shows the same three cards and five numbers, with the Difference green for good news and red for bad
- [ ] Given Same month last year, Full year and both month menus, then each goes where it went before

## Exports, states and layout

- [ ] Given Export to Excel on each page, then what is asked, the file, "Exporting…", "Building file…" and each banner are as before
- [ ] Given loading, error, empty, offline, a failed reload or no access on each page, then it shows what it showed before, in the same words
- [ ] Given 899 px, then the payroll and History tables show as cards with every value named
- [ ] Real browser at 390, 700, 900 and 1440 px: no sideways page scroll, no value cut without its whole text in the page

## Shared parts (`packages/ui`)

- [ ] Given `BarList` and `ColumnChart`, then a row or column with `href` is a link with its `name`, one without is plain, and `size` 0 to 1 sets the bar
- [ ] Given `StatStrip` `lineTone`, `ListRow` `amountTone` and `MenuItem` `checked`, then left out they look as before

## Permissions

- [ ] Given no `analytics.view_all`, then "No access to insights" shows and nothing is asked
- [ ] Given no `export.run`, then no export button; given `export.run` with no `job.view_all`, then only Export payroll
- [ ] Given the business changes, then no number, name or export banner of the first shows

## Old line this replaces

- `2026-12-18-1931-web-reports-tech-pay`: "then a last Total row shows the total's numbers" (now the strip)

# Out of scope

- Jobs since the last settle-up (B381: `listBalances`), and the settle-up day on Money
- The drawers' new look (B374), Money's too
- Show more settle-ups, new numbers, filters or exports, a change to who may see what
- The phone (B354, B381)
