# Acceptance: Monthly breakdowns API and web cards (B191)

Sources: product spec F9 ("Breakdowns: by tech, job type", "6-month trend; 2-3 rule-based
insight cards (no AI in V0)", business profit "after tech share and parts"), 8.6 ("Monthly
analytics: owner full, tech own only"), `reference/v0-acceptance.md` "F9, F12" (revenue by close
date in the business time zone, canceled not in revenue, a tech sees only their own numbers).
Design: `design/web/reports-and-payroll` This month (`72:2594`), states from
`design/web/07-reports-and-payroll-owner-and-dispatcher`. API lines test the route and the
database function; web logic in plain `.ts` in node, cards with `renderToString`.

## 6-month revenue (F9 6-month trend, v0-acceptance F9)

- [ ] Given done jobs in November 2026 and the 5 months before, when the owner asks 2026-11, then `revenueByMonth` is June to November 2026, oldest first, each the sum of its done jobs' amounts
- [ ] Given a job closed at 23:30 on October 31 in the business time zone, when the owner asks 2026-11, then it counts in October, not November, even when UTC is already November
- [ ] Given a canceled job and a deleted job in the month, when the breakdowns are read, then neither counts in any revenue, profit or tech line
- [ ] Given a done job whose amount the owner corrected, when the breakdowns are read, then every line uses the corrected amount
- [ ] Given no month asked, when the breakdowns are read, then `month` is the business's current month by its time zone and the trend ends there
- [ ] Given the same business and month, when `getMonthInsights` and `getMonthBreakdowns` are read, then the trend's last two items equal `current` and `previous` revenue
- [ ] Given November has the most revenue of the six, when the breakdowns are read, then `bestMonth` is 2026-11; given two months tie, then it is the later one; given all six are 0, then it is null
- [ ] Given months before the business's first job, when the trend is read, then they are 0, not missing

## Profit by job type (F9 by job type, "after tech share and parts")

- [ ] Given done jobs of three job types, when the owner reads the month, then each type's profit is the sum of business share minus parts the business paid, and parts the tech paid do not lower it
- [ ] Given the profit lines, when they are added, then they equal `getMonthInsights` `current.businessProfitCents`
- [ ] Given types with 4210, 2980 and 2980 dollars of profit, when the lines are read, then they are most profit first, then by name, then by id, and a type with no done job has no line
- [ ] Given a job type whose parts the business paid are more than its business share, when the month is read, then its profit is below 0

## Revenue by tech (F9 by tech)

- [ ] Given done jobs of three techs, when the owner reads the month, then each tech's line has their name, jobs done and revenue, most revenue first, then name, then id
- [ ] Given the tech lines, when they are added, then they equal `current.revenueCents`
- [ ] Given a done job with no tech, when the month is read, then one line with `techId` null holds it

## Highlights (F9 2-3 rule-based insight cards)

- [ ] Given AC service call has 38% of the month's business profit from 54 jobs and 2 or more types have done jobs, when the owner reads the month, then the first highlight is `top_job_type` with its name, profit, 54 jobs and 3800 basis points
- [ ] Given the month's business profit is 0 or below, or only one job type has done jobs, when the month is read, then there is no `top_job_type` highlight
- [ ] Given one job type made $5 and another lost $2, when the month is read, then there is no `top_job_type` highlight (its share would be above 10000 basis points)
- [ ] Given Dani has 41% of revenue from 58 jobs and 2 or more techs have revenue, when the owner reads the month, then a `top_tech` highlight names Dani with her revenue, 58 jobs and 4100 basis points
- [ ] Given only one tech has revenue, when the month is read, then there is no `top_tech` highlight
- [ ] Given the month's revenue is above each of the 5 months before and one of them had revenue, when the month is read, then a `best_month` highlight holds the month and its revenue
- [ ] Given a month that ties an earlier month, or the first month with revenue, when it is read, then there is no `best_month` highlight
- [ ] Given all three rules apply, when the month is read, then the highlights are `top_job_type`, `top_tech`, `best_month` in that order; given none applies, then they are empty
- [ ] Given a share of 2/3, when it is read, then it is 6667 basis points (half up)

## Who sees what (8.6, v0-acceptance "A tech sees only their own numbers")

- [ ] Given a tech, when they ask a month, then scope is own: the trend and their one `byTech` line count only their jobs, `profitByJobType` is null and highlights are empty
- [ ] Given a tech and another tech's jobs, when the first asks, then none of the other's jobs or names are in the answer
- [ ] Given an owner (`analytics.view_all`), when they ask, then scope is business and every tech's jobs count
- [ ] Given two businesses, when the owner of one asks, then no job of the other counts
- [ ] Given someone not in the business, or removed after the token was issued, when they ask, then the answer is 404 `not_found` and the database refuses (42501)
- [ ] Given a month not in `yyyy-mm` or a bad businessId, when asked, then the answer is 400 `validation_failed`

## Web cards (design This month)

- [ ] Given three highlights, when This month shows, then a Highlights row above the tiles reads "AC service call was 38% of profit" / "$4,210 from 54 jobs", "Dani brought in 41% of revenue" / "$7,540 from 58 jobs" and "November is your best month in 6" / "$18,420 revenue"
- [ ] Given no highlights, when This month shows, then there is no Highlights row
- [ ] Given the trend June to November with `bestMonth` 2026-11, when the 6-month revenue card shows, then it reads "November is your best month", six bars labeled "Jun" to "Nov", November's bar marked and highest, a 0 month an empty bar
- [ ] Given `bestMonth` null, when the card shows, then it has no subtitle
- [ ] Given seven job types, when Profit by job type shows, then it lists the first 4 and "Other" with the sum of the other 3, each with its amount and a bar sized against the highest row
- [ ] Given a job type with profit below 0, when it shows, then its amount reads "−$40" and its bar is empty
- [ ] Given tech lines, when By technician shows, then each row has the initial, the name, "58 jobs" and "$7,540"; the no-tech line reads "Unassigned" and a null name "Former tech"
- [ ] Given a very long name or amount, when a card shows, then it stays on one line cut with "…"

## Web states (design 07)

- [ ] Given the breakdowns are loading, when This month shows its numbers, then three skeleton cards show below the tiles
- [ ] Given the breakdowns failed while the month loaded, when This month shows, then the tiles show and "Breakdowns couldn't load" with Try again shows in place of the cards, and Try again asks the breakdowns again
- [ ] Given an empty month (B106 empty state), when This month shows, then no highlights or cards show
- [ ] Given the breakdowns answer 403 or 404, when This month shows, then the held breakdowns no longer show
- [ ] Given the month or the business changes, when the page asks again, then the breakdowns are asked with the same business and month as the tiles and the old ones are not kept

## Out of scope

- Response times on This month (create to accept/arrive per tech, slow offers highlight),
  a follow-up; payment method share and other
  breakdowns (B192), click to open filtered jobs (#183), new reviews, phone and compare
  breakdowns, `monthly_stats` (B177). See `shape.md`
