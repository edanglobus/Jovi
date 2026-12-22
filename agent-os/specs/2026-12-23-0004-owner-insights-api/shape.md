# Shape: owner insights numbers (B458)

First slice of `2026-12-22-2030-insights-v4` (approved by Edan, 2026-12-22): the API behind the owner's
Insights and one tech, on web (B460) and phone (B461). Pictures: `design/v4/insights/web-insights`,
`web-one-tech`, `phone-insights`, `phone-one-tech`, `phone-insights-first-jobs`.

## Route (contract first: `packages/shared/src/contract/analytics.ts`)

| Method | Path                 | Access               | Id                 |
| ------ | -------------------- | -------------------- | ------------------ |
| GET    | `/v1/insights/owner` | `analytics.view_all` | `getOwnerInsights` |

- **Input** (query): `businessId`, `month` (`yyyy-mm`, optional: the business's current month), `techId`
  (optional: that tech's jobs in this business)
- **Access**: `assertCan` in the route, then membership and `analytics.view_all` live in the database
- **Answer 200**: `ownerInsightsSchema`. One answer draws the whole page, so its cards always agree
- **Errors**: 400 `validation_failed` (bad input, or a month after the current one, path `month`), 403
  `permission_denied`, 404 `not_found` (not in the business, or a tech who never was in it)
- **Additive**: `getMonthInsights`, `getMonthBreakdowns` and `getMonthByArea` keep their answers. Not in
  `analyticsRoutes` yet: `test-writer` adds it and runs `pnpm contract`

## Numbers

- A done or canceled job counts in the month of its `closed_at`, in the business time zone. Deleted jobs
  count nowhere. Amounts are the corrected ones
- `kept` = business share less parts the business paid. `techs' pay` = tech share less parts the tech paid.
  `parts` = every part line. The table keeps tech share + business share = amount, so the three add up
- **Before**: day 1 to the same day of the month before, that whole day included; a shorter month stops at
  its last day (March 31 against February 28)
- **Expected**: kept so far, plus each booked job with a quoted price less the usual pay. Booked = open job
  (not done, not canceled) whose start is in this month. Usual pay: the percent a close would use now, by
  `pickSplitPercent` and `splitJob` from the ledger module's door, so the split math stays in one place.
  A job with no tech yet uses the job type's percent, else the business default; a business with none set
  uses `DEFAULT_TECH_PERCENT`, as at close
- **Booked by day**: a booked job counts on its day; one that should have started earlier counts today
- **Busy hours**: done jobs by start (scheduled, else created), the asked month and the 2 before it. Hours
  are the clock's: 1 AM Saturday is Saturday
- **Canceled**: `numbers.jobsCanceled` counts every canceled job, as today. `gotAway` leaves out "Made by
  mistake", so it can be lower
- **First jobs**: done jobs ever, of the whole business

## What a title may say (`domain/`, pure)

- **Totals** (most kept, most charged, most jobs): the top row is named only with 3 or more done jobs. If
  the top row has fewer, no row is named: naming the second would be false
- **Rates** (per job, average): the best among the rows with 3 or more. Rows with fewer are shown, not named
- **Nothing kept**: when no row kept more than 0, none is the best: the job types and areas titles are
  null, and so are the best month and the first jobs' most kept. The kept column marks nobody
- A tie on a title goes to the first row in the answer's order
- **Best marks in the techs table**: need 2 or more techs with 3 or more jobs. A tie marks each; when all
  are equal, none. Canceled: fewest is best. The "no tech" row is never marked or named
- The kept column marks nobody when a tech with under 3 jobs kept more: it is a total
- **Best per job**: only when it is another type than the most kept one and at least 1.1 times better after rounding
- **Same job, next to the others**: compared only when this tech and the others each did 3 or more. The
  biggest difference is named, above or below
- **Busiest time**: the 4 hours (two touching blocks of one day) with the most jobs, 3 or more. A tie: more
  jobs in the asked month, then the first from Monday, then the earliest
- The "no area" and "not set" rows are never named

## Inside

- Migration `20261223090000_owner_insights.sql`, read-only functions, no table change:
  - `jobs.insight_rows_in(business, from, to)`: closed jobs from `jobs.closed_rows_in` with payment, lead
    source, area, start, quoted price and cancel kind. Never the cancel text, customer or street
  - `jobs.booked_in(business, from, to)`: open jobs by start, with tech, quoted price and the percents
  - `jobs.cancel_kind(reason)`: the fixed words the apps save ("Made by mistake", also with ": note") to a
    kind; anything else is `other`
  - `identity.was_member(business, person)`: true for a member now or before
  - `analytics.owner_insights_on(business, month, tech, today)`: raw sums, tested with a fixed `today`
  - `analytics.owner_insights(business, month, tech)`: checks the caller, passes today. The only one
    granted, to `jovi_api` only
- The 6 months and jobs ever come from `analytics.monthly_stats`; only the asked month and the 2 before are
  read job by job
- `domain/` is new in this module: titles, best marks, same day, expected. `application/get-owner-insights.ts`
  puts them together. New files: `owner-insights.routes.ts`, `owner-insights.repo.ts`

## Small decisions (easy to change)

- One route for the business and one tech, not one per card: one ask, one moment, same code
- A future month is refused. The older month routes answer zeros and stay so
- Cancel reasons are matched by their words, because that is all the app saves. A tech's "Customer canceled"
  close is typed text, so it counts as `other`. Saving a kind with the cancel is a later idea
- A tech who left can still be opened, with no percent. Left = the membership is deleted. A tech who is only
  turned off (`active = false`) keeps their percent: they can be turned on again
- Averages next to the team count every tech with a done or canceled job, and always the asked tech, as the
  picture does (87 jobs by 3 techs is 29). `team` is null when fewer than two techs have such a job
- One tech has no `firstJobs`: the first jobs page belongs to the business

## Out of scope

- Unpaid and estimates (B463), customers who come back (B464), a tech's own days (B459)
- "Techs owe you now": the balances route already answers it
- "See the jobs" on What got away: Jobs has no filter by cancel reason, so with a mistake in the month its
  list is longer than the card. B460 decides how to open the same jobs
- Any screen, and the words of the titles
