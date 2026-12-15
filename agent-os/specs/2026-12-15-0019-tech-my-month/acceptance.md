# Acceptance: Tech "My month" on Monthly insights (B144)

Source: product spec F9 ("Tech, My month: earnings, jobs, average, vs last month, by job type,
best days ... Never sees other techs"), 8.6 matrix ("tech own only"), `reference/v0-acceptance.md`
("A tech sees only their own numbers in analytics") and the approved design
`design/mobile/earnings/earnings-my-month-default.png` (approved 2026-12-13). App lines test the
feature logic (`features/insights/*.test.ts`); API lines test the route and the database function.

## Numbers (own jobs, business time zone)

- [ ] Given a tech with 3 done jobs in the month, when they ask the month, then `myMonth.averageEarningsCents` is their earnings / 3 in cents, half up
- [ ] Given a tech with no done job in the month, when they ask the month, then `averageEarningsCents` is null, `bestDays` is seven 0s and `byJobType` is empty
- [ ] Given a tech's job done at 23:30 Sunday in the business time zone (Monday in UTC), when they ask the month, then its earnings count on Sunday (`bestDays[6]`)
- [ ] Given done jobs of two job types, when the tech asks the month, then `byJobType` has one row per type with the sum of earnings (tech share minus parts the tech paid), most first
- [ ] Given a canceled or deleted job of the tech, when they ask the month, then it counts in no best day and no job type
- [ ] Given a month asked, when the answer comes, then `myMonth` covers that month only, not the month before

## Who sees what

- [ ] Given a tech and another tech's done jobs in the same month, when the first asks, then `myMonth` (average, best days, job types) holds none of the other's jobs
- [ ] Given an owner (analytics.view_all), when they ask a month, then `myMonth` is null and the owner answer is unchanged
- [ ] Given someone not in the business, when they ask, then the answer is 404 `not_found` (unchanged)
- [ ] Given two businesses, when a tech of one asks, then no job of the other counts in `myMonth`

## Screen (design Earnings / My month / Default)

- [ ] Given scope own, when This month shows, then it shows "You earned" with the month's earnings in whole dollars, not the owner tiles
- [ ] Given earnings of $3,960 this month and $3,667 last month, 41 jobs done and an average of 9600 cents, when the line under it shows, then it reads "↑ 8% vs October · 41 jobs · $96 average"
- [ ] Given last month's earnings are 0, when the line shows, then it leaves out the % part and shows jobs and average
- [ ] Given earnings lower than last month, when the line shows, then it shows "↓" with the % in the danger colour
- [ ] Given best days with Saturday highest, when Best days shows, then 7 bars M to S show with Saturday highlighted and "Saturday paid the most"
- [ ] Given two days tie for highest, when Best days shows, then the earlier day is highlighted
- [ ] Given every day is 0, when Best days shows, then no bar is highlighted and no "paid the most" line shows
- [ ] Given earnings by job type, when the card shows, then each type shows its name and dollars, with a bar relative to the top type
- [ ] Given scope business, when This month shows, then the owner tiles show as before
- [ ] Given no job closed in the month, or loading, failed or offline, when My month shows, then the This month empty, loading, retry or offline state shows (B26)

## Out of scope

- Goal ring and Set goal (follow-up row B159, personal monthly goal), balance card, By business card, Ask bar, My settle-ups history (see shape.md)
