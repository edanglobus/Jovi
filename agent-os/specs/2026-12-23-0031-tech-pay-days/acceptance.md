# Acceptance: a tech's own pay by day and week (B459)

Every line comes from "Tech numbers", "The module" or the rules and pictures of the approved parent spec
`2026-12-22-2030-insights-v4`. Lines marked (parent) keep its words. SQL lines: `supabase/tests/tech_pay_days.sql`.
Rule lines: tests next to `apps/api/src/modules/analytics/domain/`. Route lines: `own-pay.routes.test.ts`.

## Money (cents)

- [ ] Given a tech, then every number comes only from their own done jobs in that business (parent)
- [ ] Given a month, then its days add up to the month's earnings and jobs, to the cent
- [ ] Given a month, then earnings, jobs done and canceled equal those of `getMonthInsights` for the same tech
- [ ] Given a job of $260 with $55 parts the business paid at 35%, then its line says 26000, 5500, 35 and earned 7175
- [ ] Given the same job with the parts paid by the tech, then earned is still 7175: the parts paid back are not pay
- [ ] Given parts that cost more than the job, then earned is below 0 and the day, week and month count it
- [ ] Given a corrected amount or percent, then the job, its day, week and month use the corrected one
- [ ] Given a job of 0 dollars, then it counts as a job done and its day as worked, and adds no money
- [ ] Given a canceled or deleted job, then it earns nothing in any day, week or job type; only the canceled one is in `jobsCanceled`

## Days and the time zone

- [ ] Given a job closed at 11:30 PM on Sunday in the business time zone (Monday in UTC), then it is in Sunday's day, week and month
- [ ] Given a job closed at 11:30 PM on the last day of the month there, then it is in that month
- [ ] Given a week when the clock changes, then each job is still on its day there
- [ ] Given December 22, then the month has days 1 to 22, each once, and a day with no done job has 0 jobs and 0 cents
- [ ] Given a finished month, then it has every day of the month
- [ ] Given 32 jobs on 17 days, then `daysWorked` is 17 and the pay per day is earnings / 17, half up
- [ ] Given a month with no done job, then both averages and `bestDay` are null and the job type title says `no_jobs`

## Week

- [ ] Given a week, then its days add up to the week and its jobs to each day, to the cent (parent)
- [ ] Given any day from Monday December 14 to Sunday December 20, then the answer is the week December 14 to 20
- [ ] Given no `day`, then the answer is the week of today in the business time zone, also when UTC is already in the next week
- [ ] Given a week from December 28 to January 3, then it has the jobs of both months and both years
- [ ] Given a week, then it has 7 days, Monday first; a day with no done job, or after today, has no jobs
- [ ] Given two jobs on one day, then the last closed is first
- [ ] Given Wednesday in a running week, then `before` is Monday to Wednesday of the week before
- [ ] Given a finished week, then `before` is the whole week before; with no done job in it, `before` is null

## Month before, expected and months

- [ ] Given December 22, then `before` is November 1 to 22; for a finished month it is the whole month before
- [ ] Given a month before with no job of theirs done or canceled, then `before` is null and its line is empty
- [ ] Given a booked job of $200 and a tech at 35%, then expected adds $70; a job percent or a job type percent beats the tech's, as at close
- [ ] Given booked jobs with and without a quoted price, then expected adds only those with one and says how many
- [ ] Given a job offered to the tech and not taken, or booked for another tech, then it is not in expected
- [ ] Given a finished month, then expected is null and the booked line is empty
- [ ] Given the line day by day, then its last day equals the month's earnings
- [ ] Given the 6 months, then they come oldest first, the last equals `numbers`, and an empty month has zeros
- [ ] Given a tech with no percent of their own, then `techPercent` is the business default; with none set, `DEFAULT_TECH_PERCENT`

## Naming the best

- [ ] Given December 18 with 3 jobs earned the most, then it is the best day, in the month and in its week
- [ ] Given the day or month that earned the most has 2 jobs, then none is named
- [ ] Given two days or months that earned the same most, then the latest is named; when none earned above 0, none is
- [ ] Given safe openings at $162 a job for 2 jobs and smart lock installs at $77 for 4, then safe openings come first with `isTooFew` and the title names smart lock installs with 7700
- [ ] Given only job types with under 3 jobs, then the title says `not_enough_jobs`; given none with 3 paid above 0, it is null
- [ ] Given a renamed job type, then its old and new versions are one row, and its `key` is the same as before
- [ ] Given the same trade pack type in two businesses, then both answers have the same `key` for it

## First jobs

- [ ] Given a tech with 3 done jobs in the business, ever, then `firstJobs` has those 3, last closed first, and 7 to go
- [ ] Given a tech with 10, then `firstJobs` is null
- [ ] Given a new tech with 2 done jobs here and 40 in another business, next to a tech with 50 here, then `firstJobs` has the 2
- [ ] Given no done job ever, then `firstJobs` is empty with 10 to go

## Permissions and privacy

- [ ] Given a tech asks for another tech's numbers, then the answer is 404 (parent), for the month and the week, also for an owner
- [ ] Given a tech asks with their own `techId`, then the answer is the same as without it
- [ ] Given a tech of two businesses, when they ask for one, then no job, money or sign of the other is in the answer
- [ ] Given an owner who sees all analytics and also does jobs, then the answer has only their own jobs
- [ ] Given a person without `balance.view_own`, or who lost it after the token was issued, then the answer is 403 `permission_denied`
- [ ] Given a person who is not in the business, or was removed after the token, then the answer is 404 `not_found`
- [ ] Given an answer, then it has no customer name, phone, address, cancel text or other tech
- [ ] Given a wrong businessId, techId, month or day (February 30, year 0001), then the answer is 400 `validation_failed`
- [ ] Given a month after the current one, or a week that starts after today, then the answer is 400 with path `month` or `day`; Sunday of the running week answers
- [ ] Given the database, then only `jovi_api` can run `analytics.own_month` and `analytics.own_week`, and no role can run the inner functions

## The module

- [ ] Given `pnpm boundaries`, then nothing imports the analytics module except through its `index.ts` (parent)
- [ ] Given another module's schema, then analytics functions call its definer functions and read none of its tables (parent)
- [ ] Given `getMonthInsights`, `getOwnerInsights` and `getReturningCustomers`, then their answers are unchanged

Out of scope: see `shape.md`.
