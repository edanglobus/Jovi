# Shape: Monthly insights: this month in numbers (B26)

## Scope

F9, first slice: the top numbers of one month for one business, with the month before, on the
phone. Months follow the business time zone. The owner sees the whole business; anyone else in
the business (a tech) sees only their own jobs. Design: `design/mobile/owner-companion-monthly-insights/`
(This month / Default: the month picker, "vs last month" and the number tiles) and its states in
`design/mobile/states-monthly-insights/` (This month: Empty, Loading, Error, Offline, Long content).

## Routes

| Method | Path                 | Access      | Errors                                            |
| ------ | -------------------- | ----------- | ------------------------------------------------- |
| GET    | `/v1/insights/month` | `signed_in` | 400 `validation_failed`, 404 `not_found` (member) |

- Contract: `getMonthInsights` in `packages/shared/src/contract/analytics.ts`.
- Query: `businessId`, optional `month` (`yyyy-mm`; default the business's current month).
- Answer 200: `{ timeZone, month, scope: "business" | "own", current: MonthNumbers, previous: MonthNumbers }`.
  `MonthNumbers` = `{ revenueCents, jobsDone, jobsCanceled, averageCents, cancelRateBasisPoints,
  businessProfitCents, earningsCents }`. Profit only in scope `business`, earnings only in scope
  `own` (the other is null).
- Read through a definer function `analytics.month_numbers(business, month)` granted to `jovi_api`.
  It refuses (42501) a caller who is not a member, checked live, and picks the scope from the
  caller's live `analytics.view_all`. It reads closed jobs through a jobs door
  `jobs.closed_in(business, from, to)` (granted to no one), so analytics never reads jobs tables
  itself. Month bounds come from `identity.business_time_zone`.

## Decisions (autopilot, small and reversible)

- **Revenue** = sum of `amount_cents` of jobs done with `closed_at` in the month (business time
  zone), deleted jobs left out. A corrected amount counts at its new value (correction updates
  the job). Canceled jobs add to the cancel rate only. Same rule as the board's daily revenue
- **Cancel rate** = canceled / (done + canceled) closed in the month, basis points, half up;
  null when nothing closed. Sent as an integer so the API decides the number, the app only shows it
- **Average** = revenue / jobs done, cents, half up; null when no job done
- **Business profit** = business share minus parts the business paid (product spec F9 "after
  tech share and parts"). **Earnings** (tech, "My month") = tech share minus parts the tech paid
- **Own scope**: jobs whose tech is the caller. A canceled job no tech took counts only for the
  business
- **No access key for "own"**: every member may read their own numbers (matrix: tech "own only");
  `analytics.view_all` widens to the business. No new permission key, no identity table change
- **Read on ask, no `monthly_stats` table yet**: the pilot has 2-3 techs, so a sum over one
  month's closed jobs is cheap (index `jobs_business_closed_at` exists). The table fed by
  `JobClosed` (product spec F9, architecture) comes when volume needs it, behind the same route
- **Many businesses** (ADR 0010): the screen shows the first business the person is in, sorted by
  id, until a business picker exists (B41)
- **Month picker**: the current month and the 11 before it. "vs <last month>" is a label for the
  compare, not a second picker
- **Tech tiles**: same tiles as the owner design; "Business profit" becomes "My earnings"
- **Where it opens**: Money > This month (reference `design.md`: "Insights = Money > This month")
  as the stack screen `app/insights.tsx`. The link on the Money tab lives in `app/(tabs)/money.tsx`
  and the money feature, outside this item's Touches: a one-line follow-up for the Money owner.
  Until that follow-up lands the screen has no entry point in the app (only its route)
- **Month list after midnight**: the picker's months start at the business's current month from
  the first answer. A screen left open as a new month starts keeps the old list (the new month is
  missing) until it opens again. Accepted for the pilot
- **Empty**: no job closed in the month: "No closed jobs in this period" with Change date range (opens the month picker)

## Out of scope

- Highlights (rule-based insight cards), response times, 6-month trend, breakdowns by job type,
  tech, area, payment method, lead source, busiest times (later F9 rows)
- New Google reviews (no reviews data yet), tap a number to open the filtered list (F10, B24)
- Ask Jovi (V1, LLM), export (B27), owner web (B106), tech goal ring and best days
- `monthly_stats` table and `JobClosed` listener (see decision above)
- Tech "My month" line "balance with the business" (F9): the balance lives on the Money tab
  (B17, B19), so This month does not repeat it
