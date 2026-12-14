# Acceptance: Monthly insights: this month in numbers (B26)

Source: `reference/v0-acceptance.md` section "F9, F12 Analytics, history, export" (approved by
Edan), product spec F9 (top numbers, compare to last month, month picker, tech "My month") and
8.6 matrix ("Monthly analytics: owner full, tech own only"), and the approved designs
`design/mobile/owner-companion-monthly-insights/` and `design/mobile/states-monthly-insights/`
(approved 2026-12-13). The app has no component test runner, so app lines test the feature logic
the screen calls (`features/insights/*.test.ts`). API lines test the route and the database function.

## Numbers by the business time zone (v0-acceptance F9)

- [ ] Given jobs done in a month in the business time zone, when the owner asks that month, then revenue is the sum of their amounts and jobs done is their count
- [ ] Given a job closed at 23:30 on the 31st in the business time zone, when the owner asks that month, then it counts in that month, not the next, even when UTC is already the next day
- [ ] Given a canceled job in the month, when the owner asks the month, then it counts in the cancel rate and not in revenue
- [ ] Given 2 canceled and 46 done jobs in the month, when the owner asks the month, then the cancel rate is 417 basis points (half up)
- [ ] Given revenue and jobs done, when the month is read, then the average is revenue / jobs done in cents, half up
- [ ] Given no job closed in the month, when the month is read, then all counts and sums are 0 and average and cancel rate are null
- [ ] Given a done job whose amount the owner corrected, when the month is read, then revenue uses the corrected amount
- [ ] Given a deleted job, when the month is read, then it counts nowhere
- [ ] Given jobs with parts paid by the business and by the tech, when the owner reads the month, then business profit is the business share minus parts the business paid
- [ ] Given no month asked, when the month is read, then the answer is the business's current month by its time zone
- [ ] Given a month, when it is read, then the answer also holds the month before with the same numbers

## Who sees what (8.6 matrix, v0-acceptance "A tech sees only their own numbers")

- [ ] Given a tech, when they ask a month, then scope is own: only jobs they were the tech of count, earnings is their tech share minus parts they paid, and business profit is null
- [ ] Given a tech and another tech's jobs in the same month, when the first asks, then none of the other's jobs change their numbers
- [ ] Given an owner (analytics.view_all), when they ask a month, then scope is business, every job counts and earnings is null
- [ ] Given someone not in the business, when they ask, then the answer is 404 `not_found` and the database refuses (42501)
- [ ] Given two businesses, when the owner of one asks, then no job of the other counts
- [ ] Given a month not in `yyyy-mm` or a bad businessId, when asked, then the answer is 400 `validation_failed`

## Screen (design Monthly Insights / This month, `standards/mobile/features.md`)

- [ ] Given the month's numbers, when This month shows, then tiles show Revenue, Business profit (owner) or My earnings (tech), Jobs, Avg. ticket and Cancel rate, money as dollars and the rate as "4.2%"
- [ ] Given this month and last month, when a tile shows, then it shows the change against last month: up or down by money, count, or "0.8 pt" for the cancel rate, and nothing when last month has no value
- [ ] Given the month picker, when it opens, then it offers the current month and the 11 before it, and choosing one reads that month
- [ ] Given no job closed in the month, when This month shows, then "No closed jobs in this period" shows with Change date range (opens the month picker)
- [ ] Given the month is loading, failed to load, or the phone is offline, when This month shows, then it shows the loading, retry or offline state; a failed reload keeps the last numbers read, unless access is gone (404)

## Out of scope

- Highlights, response times, 6-month trend, breakdowns, busiest times, new reviews, tap to filter, Ask Jovi, export, owner web, tech goal ring, `monthly_stats` table (see shape.md)
- The link from the Money tab to This month (Money feature, follow-up)
