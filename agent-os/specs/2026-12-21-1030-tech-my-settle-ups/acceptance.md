# Acceptance: Tech My settle-ups (B317)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` F5 ("Dani owes the business $430" or "Business owes Dani
$210", "The tech sees the same screen"), F12 ("tech sees only own jobs, settlements and months",
"period settlements with their jobs", "Excel export on every settlement"); `reference/v0-acceptance.md`
F5 ("A tech sees exactly the same balance ... and only their own"), F9/F12 ("An old settlement
opens read-only"). The settle-up day comes from B195 (Edan, issue #286). Designs:
`design/mobile/earnings` `73:4251`, `design/mobile/states-earnings` (`130:25446` to `130:25567`).
Clock in tests: Monday, Dec 21, 2026, 10:00 in America/New_York. Business "Bright Home", tech Dani,
settle-up day Friday (`settleUp.nextOn` "2026-12-25"). No API change: the screen reads
`listBalances`, `listSettleUps`, `listHistoryMonths` and `listMyBusinesses`, as they are.

## Entry

- [ ] Given a tech (holds `balance.view_own`, not `balance.view_all`), when the Money tab shows, then a "My settle-ups" link shows and opens My settle-ups
- [ ] Given an owner (holds `balance.view_all`), when the Money tab shows, then there is no "My settle-ups" link (they keep the Settle-ups link)
- [ ] Given a dispatcher (no `balance.view_own`), when the Money tab shows, then there is no "My settle-ups" link

## Header

- [ ] Given My settle-ups, when it shows, then it reads "Money · only your own", "My settle-ups" and "Every time you and Bright Home squared up. Tap one to see the jobs in it."

## Right now

- [ ] Given Dani's balance is -41650 and the settle-up day is Friday, when the screen shows, then the Right now card reads "You owe Bright Home", "$416.50" and "Settle on Fri, Dec 25"
- [ ] Given Dani's balance is 21000, when the screen shows, then the card reads "Bright Home owes you" and "$210.00"
- [ ] Given Dani's balance is 0, when the screen shows, then the card reads "All settled" and shows no amount
- [ ] Given Dani's last settle-up closed Dec 12 (business time zone), when the screen shows, then the card's subtitle reads "Since the last settle-up on Dec 12"
- [ ] Given Dani has no settle-up yet, when the screen shows, then the card has no "Since" line
- [ ] Given the owner changed the day to Monday, when the screen shows next, then it reads "Settle on Mon, Dec 21" (asked again, no stale day)
- [ ] Given the business name did not load, when the card shows, then it reads "You owe the business" / "The business owes you"
- [ ] Given Dani taps the Right now row, when it opens, then the Money tab shows with Dani's balance and lines

## Past

- [ ] Given Dani's settle-ups closed Dec 12 and Dec 5, when the screen shows, then the Past card reads "Past", "Newest first" and lists Dec 12 then Dec 5
- [ ] Given a settle-up closed Dec 12 with `amountCents` 41650 over 9 jobs from Dec 7, when shown, then the row reads "Dec 12 · Bright Home paid you", "9 jobs · Dec 7–12" and "$416.50"
- [ ] Given a settle-up with `amountCents` -30150, when shown, then the row reads "Dec 5 · You paid Bright Home" and "$301.50"
- [ ] Given a settle-up with `amountCents` 0, when shown, then the row reads "Dec 5 · All settled" and "$0.00"
- [ ] Given a settle-up closed in 2025, when shown, then its day reads "Dec 12, 2025"
- [ ] Given more pages, when Dani scrolls to the end, then the next page loads under the same Past card
- [ ] Given Dani taps a past row, when it opens, then One settle-up shows that settle-up

## One settle-up, opened by the tech

- [ ] Given Dani opens their settle-up with `amountCents` -41650, when it shows, then the subtitle and the last totals row read "You paid Bright Home $416.50" / "You paid Bright Home"
- [ ] Given Dani opens their settle-up with `amountCents` 6300, when it shows, then they read "Bright Home paid you $63.00" / "Bright Home paid you"
- [ ] Given Dani opens their settle-up, when it shows, then the share row reads "Your share" and Export works as for the owner
- [ ] Given the owner opens the same settle-up, when it shows, then the words stay as B194 ("Dani paid you", "Dani's share")
- [ ] Given a person who is a tech in business A and the owner of business B, when they open a past row from My settle-ups, then One settle-up asks business A with the words from the tech's side; opened from the owner's list it asks business B with the owner's words
- [ ] Given a link that says `side=mine` for a business where the person sees all, when it opens, then the owner's words show

## States (design states-earnings)

- [ ] Given no settle-up and a balance of 0, when the screen shows, then only "No settlements in this period" and "You have no settlements in this period." show (no Right now card, no button)
- [ ] Given no settle-up but a balance not 0, when the screen shows, then the Right now card shows and the Past card shows the same empty words
- [ ] Given the reads are loading, when the screen shows, then "Loading settlements…" shows
- [ ] Given a read fails (5xx), when the screen shows, then "Settlements couldn't load", "No change was confirmed. Try again before continuing." and a "Try again" button that asks again show
- [ ] Given the phone is offline, when the screen shows, then "You're offline", "This view can't verify the latest record while offline. Reconnect before relying on the details or taking action." and "Check connection" show
- [ ] Given long names and big amounts, when shown, then text wraps and amounts are never cut

## Permissions

- [ ] Given Dani, when the screen asks for settle-ups, then it sends no `techId` (the API answers only Dani's own)
- [ ] Given Dani and another tech Mike with settle-ups, when Dani's screen shows, then none of Mike's settle-ups or balance show
- [ ] Given a person who is a tech in business A and the owner of business B, when they open My settle-ups, then it shows business A (where they see only their own)

## Out of scope

Product questions for Edan: issue #581.

- "cash to Avi" / "Zelle" after the day: a settlement stores no payment method (same open question as B194)
- "14 jobs" on the Right now row: no route answers the jobs since the last settle-up. Needs a small
  API field later (own row)
- The download button at the top: there is no export of the whole list (export is per settle-up, on One settle-up)
- "Change dates" on the empty state: the screen has no date filter
- My settle-ups as the tech's Money tab itself (the design draws it on the Money tab, the states
  draw Back "Earnings"): here it is a screen opened from the Money tab, Back "Money"
- A business picker for a tech in more than one business (first one, A to Z by id, as Balances)
- Any API, contract or database change
