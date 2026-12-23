# Shape: a tech's own pay by day and week (B459)

Slice of `2026-12-22-2030-insights-v4` (approved by Edan, 2026-12-22): the API behind My month, My week and
Compare, on the phone (B462) and later the web (B427). Pictures: `design/v4/insights/phone-my-month`,
`phone-my-week`, `phone-my-month-employers`, `web-my-month`, `web-my-month-employers`. Follows
`2026-12-23-0004-owner-insights-api` (B458).

## Routes (contract first: `packages/shared/src/contract/analytics.ts`)

| Method | Path                     | Access             | Id            |
| ------ | ------------------------ | ------------------ | ------------- |
| GET    | `/v1/insights/own-month` | `balance.view_own` | `getOwnMonth` |
| GET    | `/v1/insights/own-week`  | `balance.view_own` | `getOwnWeek`  |

- **Input** (query): `businessId`; `month` (`yyyy-mm`, default the current one) or `day` (`yyyy-mm-dd`, default
  today: the answer is the week that holds it); `techId` (optional, only the caller's own id)
- **Access**: `assertCan` in the route, then membership and `balance.view_own` live in the database, as for the
  tech's own balance and settle-ups. The database takes the tech from the caller, never from the input
- **Answer 200**: `ownMonthSchema`, `ownWeekSchema`
- **Errors**: 400 `validation_failed` (bad input, a future month or week; path `month` or `day`), 403
  `permission_denied` (a dispatcher), 404 `not_found` (not in the business, or another person's `techId`)
- **Additive**: `getMonthInsights` and its `myMonth` (B144) stay as they are, for the apps in use. The new routes
  are not in `analyticsRoutes` yet: `test-writer` adds them and runs `pnpm contract`

## Rules

- **Earned**: tech share less parts the tech paid, of done jobs that are not deleted, at `closed_at` in the
  business time zone. The same number as `earningsCents` in `getMonthInsights`. Corrected amounts count
- **One job's line**: (amount less all parts) x the percent saved on the job = earned, to the cent. Read from
  the saved split, never split again
- **Week**: Monday to Sunday (the picture, `weekStart` in `@jovi/shared`), in the business time zone. The month
  calendar starts on Sunday, but that is only how the screen draws it. A week may lie in two months
- **Empty days**: the month has every day up to today, the week always 7. No job is `jobsDone: 0` or an empty
  list, so the screen can tell it from a day that paid $0. The days after today: not in the month, empty in the week
- **Against the time before**: a running month as in B458 (`sameDayBefore`); a running week against the same
  weekdays of the week before. Finished ones against the whole one
- **Expected** and the **booked line**: B458's code, but adding the tech's share of the quoted price. Booked =
  the tech has it (accepted or given), starts in this month and is open. An offer not taken is not booked
- **Per day worked**: earned / days with a done job
- **Best day and best month**: B458's `bestMonth` rule: most earned, above 0, latest on a tie, and only with 3 or
  more jobs. If the top one has fewer, none is named
- **What pays you best**: the most per job among types with 3 or more jobs. The others show, marked `isTooFew`
- **First jobs**: under 10 done jobs by this tech in this business, ever: `firstJobs` lists them and the page
  shows no charts. Counted per tech and business, as a new tech in an old business has little to chart

## What the screens need

| Card                        | From                                                                         |
| --------------------------- | ---------------------------------------------------------------------------- |
| You earned, the line        | `numbers`, `expected`, `earningsByDay`                                       |
| You owe, settle up on       | Already there: `listBalances`, and `settleUp` in `listHistoryMonths`         |
| Your days                   | `days`; a tap asks `getOwnWeek` with that `day`                              |
| Four tiles, web small bars  | `numbers`, `before.numbers`, `months`                                        |
| What pays you best          | `jobTypes`                                                                   |
| Month by month              | `months`, `bestMonth`                                                        |
| My week                     | `getOwnWeek`; the arrows ask with `from` less or plus 7 days                 |
| Compare (2 or more)         | `getOwnMonth` once per employer; `techPercent`; job types matched by `key`   |

Compare's sentences come from putting two answers side by side on the screen. No route sees two employers and
no total of both exists.

## Inside

- Migration `20261223205000_tech_pay_days.sql`, functions only, no table change:
  - `jobs.closed_by_tech_in(business, tech, from, to)`: one tech's closed jobs with type, `closed_at`, amount, all
    parts, saved percent and earnings. No customer, address or cancel text. Granted to no one. Not
    `closed_rows_in`: that reads every tech's jobs, here for 6 months. A test keeps the two equal
  - `analytics.own_month_on(business, tech, month, today)` and `analytics.own_week_on(business, tech, day, today)`:
    raw sums, tested with a fixed `today`. Granted to no one
  - `analytics.own_month(business, month)` and `analytics.own_week(business, day)`: check the caller, pass
    `auth.uid()` and today. The only ones granted, to `jovi_api` only
  - Reused: `jobs.booked_in`, `jobs.latest_job_types`, `identity.split_percents`, `analytics.monthly_stats` (jobs
    ever). The type's `key` needs a small door, or `latest_job_types` made again with it
- The 6 months are read job by job: days worked is not in `monthly_stats`, and it is one tech
- `domain/`: `same-day.ts`, `expected.ts`, `numbers.ts`, `in-order.ts` and the title helpers are reused.
  `overTime` and `bestMonth` add up kept money today: make the added value an input, don't copy them. New:
  `domain/own-pay.ts`, `application/get-own-month.ts`, `get-own-week.ts`, `own-pay.routes.ts`, `own-pay.repo.ts`

## Small decisions (easy to change)

- Two routes: the week needs each job's money and can lie in two months; the month doesn't need the jobs
- Own jobs only, also for an owner who does jobs. An owner reads a tech with `getOwnerInsights`
- `techId` is there so that asking for another tech is a clear 404 and not a silent answer about yourself
- `techPercent` is the share now, as a close would pick it with no job or job type percent. Old jobs keep theirs
- Tiles next to the month before use `before` (same days), by the parent's rule 4. `months` has the whole month
- `getOwnWeek` has no cursor: one tech's week is a handful of jobs

## Out of scope

- Any screen and the words of the titles (B462, B427), and time on job or pay per hour (parent spec)
- A tech who left the business reading old months: they get 404, as everywhere
