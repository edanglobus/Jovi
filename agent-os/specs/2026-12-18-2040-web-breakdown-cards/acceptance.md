# Acceptance: Web monthly breakdown cards (B247)

Sources: approved design `design/web/new-team-actions-job-money-insights-and-log-in-web`
"Insights · This month · Breakdowns" (`212:10779`, 2026-12-18); Edan on #283 (cards wait for a
design, now given); product spec F9 ("payment method, lead source, day and hour"); B192 answer
(`getMonthBreakdowns`). Logic lines test `breakdowns.ts` in node; page lines render
`insights-breakdowns.tsx` with `renderToString` or the DOM tests.

## By payment method (design card 1)

- [ ] Given lines cash $11,240, card $4,420, check $1,660, zelle $1,100, when the card is worded, then the rows read "Cash · 61%" "$11,240", "Card · 24%" "$4,420", "Check · 9%" "$1,660", "Zelle · 6%" "$1,100" in that order and the subtitle reads "Cash was 61% of payments"
- [ ] Given those lines, when the bars are sized, then cash is 1 and each other bar is its revenue over $11,240
- [ ] Given a share that is 60.496% (6050 basis points half up), when the row is worded, then it reads 61%, the same as the `top_payment_method` highlight
- [ ] Given a line with method null, when the card is worded, then its row reads "Not set" and stays last
- [ ] Given every line has revenue 0, when the card is worded, then rows read 0% and there is no subtitle
- [ ] Given the null line has the most money, when the card is worded, then the subtitle names the top line with a method ("Cash was 30% of payments"), and with money only on the null line there is no subtitle

## By lead source (design card 2)

- [ ] Given lines Google $6,980, repeat $4,870, referral $3,310, Yelp $1,840, other $1,420, when the card is worded, then the rows read "Google", "Repeat", "Referral", "Yelp", "Other" with their amounts in that order and the subtitle reads "Google brought the most money"
- [ ] Given a line with lead source null, when the card is worded, then its row reads "Not set" and stays last
- [ ] Given every line has revenue 0, when the card is worded, then there is no subtitle
- [ ] Given the null line has the most money, when the card is worded, then the subtitle names the top line with a source ("Google brought the most money"), and with money only on the null line there is no subtitle

## By weekday (design card 3)

- [ ] Given the 7 API weekdays (0 = Sunday), when the card is built, then the columns read Mon, Tue, Wed, Thu, Fri, Sat, Sun in that order
- [ ] Given Saturday has the most revenue, when the card is built, then Saturday's bar is 1 and marked top, the others are their revenue over Saturday's, and the subtitle reads "Saturday paid the most"
- [ ] Given Friday and Saturday tie on the most revenue, when the card is built, then Friday is marked top
- [ ] Given no weekday has revenue, when the card is built, then no bar is marked top and there is no subtitle
- [ ] Given Saturday $4,210 from 12 jobs, when its bar shows, then its hover title reads "Sat · $4,210 · 12 jobs"

## By hour (design card 4)

- [ ] Given jobs only between 8 AM and 7 PM, when the card is built, then it shows 12 columns labeled 8a, 9a, 10a, 11a, 12p, 1p, 2p, 3p, 4p, 5p, 6p, 7p
- [ ] Given a job at hour 6 and one at hour 22, when the card is built, then the columns run 6a to 10p
- [ ] Given 10 AM has the most jobs, when the card is built, then 10a's bar is 1 and marked top and the others are their jobs over 10a's
- [ ] Given 9 AM and 10 AM together have the most jobs of any two hours side by side, when the card is built, then the subtitle reads "Most jobs start 9 to 11 AM"
- [ ] Given the busiest two hours are 11 AM and 12 PM, when the card is built, then the subtitle reads "Most jobs start 11 AM to 1 PM"
- [ ] Given two windows tie, when the card is built, then the subtitle names the earlier one
- [ ] Given the most jobs are at 11 PM and midnight, when the card is built, then the window stays within the day and the subtitle reads "Most jobs start 10 PM to 12 AM"
- [ ] Given no jobs in any hour, when the card is built, then no bar is marked top and there is no subtitle

## On the page (design layout and B191 states)

- [ ] Given ready breakdowns, when This month shows, then after the three B191 cards come "By payment method", "By lead source", "By weekday" and "By hour" in that order
- [ ] Given the breakdowns are loading, fail, or the month is empty, when This month shows, then none of the four cards shows (B191 skeletons, failed line or nothing)
- [ ] Given a lead source or payment row with a long amount in a narrow card, when it shows, then the name and amount stay on one line cut with "…"

## Permissions

- [ ] Given a tech's own-scope answer (only their jobs, no highlights), when This month shows, then the four cards show the caller's lines only, as the API sent them

## Out of scope

- Click a bar to open those jobs (no lead source, weekday or hour job filter; jobs feature busy in B227)
- City or area card (B62, B242; Edan #283)
- Response time highlight, Excel export of these breakdowns, Compare, Full year, phone
