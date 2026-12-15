# Acceptance: More monthly breakdowns (B192)

Sources: product spec F9 ("Breakdowns: by ... payment method, lead source, day and hour", "2-3
rule-based insight cards (no AI in V0)"), 8.6 ("Monthly analytics: owner full, tech own only"),
`reference/v0-acceptance.md` "F9, F12" (revenue by close date in the business time zone, canceled
not in revenue, a tech sees only their own numbers). Design: `design/web/reports-and-payroll`
This month (`72:2594`) "Cash was 61% of payments" / "$11,240 collected by techs". API lines test
the route and the database function; web lines test `breakdowns.ts` in node.

## By payment method (F9 payment method)

- [ ] Given done jobs paid by cash, card and Zelle in November 2026, when the owner asks 2026-11, then `byPaymentMethod` has one line per method with its jobs done and revenue, most revenue first
- [ ] Given two methods with the same revenue, when the lines are read, then they follow `paymentMethods` order (cash, card, check, zelle, venmo); a method with no done job has no line
- [ ] Given cash jobs of $300 paid to the tech and $200 paid to the business, when the month is read, then the cash line has revenue 50000 and `collectedByTechsCents` 30000
- [ ] Given the payment method lines, when they are added, then revenue equals `getMonthInsights` `current.revenueCents` and jobs equal the month's done jobs

## By lead source (F9 lead source)

- [ ] Given done jobs from Google, Yelp and referral, when the owner reads the month, then `byLeadSource` has one line per source with jobs done and revenue, most revenue first, ties in `leadSources` order
- [ ] Given done jobs saved with no lead source, when the month is read, then one line with `leadSource` null holds them and comes last
- [ ] Given the lead source lines, when they are added, then revenue equals `current.revenueCents`

## By day and hour (F9 day and hour)

- [ ] Given any month, when the breakdowns are read, then `byWeekday` has 7 items, weekday 0 (Sunday) to 6, and `byHour` 24 items, hour 0 to 23, with 0 jobs and 0 revenue where none
- [ ] Given a job scheduled for Saturday 19:30 in the business time zone and closed on Monday, when the month is read, then it counts on weekday 6 and hour 19
- [ ] Given a job with no scheduled time created at 23:30 on a Friday in the business time zone (Saturday in UTC), when the month is read, then it counts on weekday 5 and hour 23
- [ ] Given the weekday items and the hour items, when each list is added, then revenue equals `current.revenueCents` and jobs the month's done jobs

## Same rules as B191 (v0-acceptance F9)

- [ ] Given a canceled job, a deleted job and a done job closed in October, when November is read, then none of them counts in any new list
- [ ] Given a done job whose amount the owner corrected, when the month is read, then the new lists use the corrected amount
- [ ] Given two businesses, when the owner of one asks, then no job of the other counts in any new list

## Payment method highlight (F9 insight cards, design "Cash was 61% of payments")

- [ ] Given cash is 61% of the month's revenue from 80 jobs, $11,240 of it paid to techs, and 2 or more methods have revenue, when the owner reads the month, then a `top_payment_method` highlight has method cash, its revenue, `collectedByTechsCents` 1124000, 80 jobs and 6100 basis points
- [ ] Given only one payment method has revenue, or the month's revenue is 0, when the month is read, then there is no `top_payment_method` highlight
- [ ] Given two methods tie on revenue, when the month is read, then the highlight names the one first in `paymentMethods` order
- [ ] Given all four rules apply, when the month is read, then the highlights are `top_job_type`, `top_payment_method`, `top_tech`, and `best_month` is left out (at most 3)
- [ ] Given `top_job_type` does not apply and the other three do, when the month is read, then the highlights are `top_payment_method`, `top_tech`, `best_month`

## Who sees what (8.6, v0-acceptance "A tech sees only their own numbers")

- [ ] Given a tech and another tech's jobs, when the first asks a month, then the payment method, lead source, weekday and hour lists count only the caller's jobs
- [ ] Given a tech, when they ask, then highlights are empty (no `top_payment_method`)
- [ ] Given someone not in the business, when they ask, then the answer is still 404 `not_found` (B191 errors unchanged)

## Web (design This month highlight)

- [ ] Given a `top_payment_method` highlight of cash, 6100 basis points, $11,240 collected by techs, when This month shows, then its card reads "Cash was 61% of payments" / "$11,240 collected by techs"
- [ ] Given a `top_payment_method` highlight of card, 2900 basis points, 0 collected by techs, $5,400 from 30 jobs, when it shows, then it reads "Card was 29% of payments" / "$5,400 from 30 jobs"
- [ ] Given the highlights `top_job_type`, `top_payment_method`, `top_tech`, when This month shows, then the cards are in that order

## Out of scope

- City or area breakdown: jobs have no city or ZIP yet (needs B62 structured addresses and a
  design; needs-edan)
- Web cards for payment method, lead source, weekday and hour: no approved design (Design
  missing, Edan); the API answers them
- Response time highlight, click to open filtered jobs (#183), phone, Compare, year view,
  `monthly_stats` (B177), export. See `shape.md`
