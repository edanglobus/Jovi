# Acceptance: owner insights numbers (B458)

Every line comes from "Owner numbers", "The module" or the rules and pictures of the approved parent spec
`2026-12-22-2030-insights-v4`. Lines marked (parent) keep its words. SQL lines: `supabase/tests/owner_insights.sql`.
Rule lines: tests next to `apps/api/src/modules/analytics/domain/`. Route lines: `owner-insights.routes.test.ts`.

## Against the month before

- [ ] Given December 22, when the owner reads December, then the change is against November 1 to 22 (parent)
- [ ] Given a finished month, then the change is against the whole month before (parent)
- [ ] Given March 31, then the change is against February 1 to 28
- [ ] Given a job closed at 11 PM on November 22 in the business time zone (November 23 in UTC), then it is in November 1 to 22
- [ ] Given a typed month before the year 1000, then the answer is not an error: years keep 4 digits
- [ ] Given a month before with no job done or canceled, then `before` is null and its days are empty

## Money (cents)

- [ ] Given any month, then kept + techs' pay + parts = charged, to the cent (parent)
- [ ] Given parts paid by the tech and parts paid by the business on one job, then each comes off the share of who paid
- [ ] Given parts that cost more than the business share, then kept is below 0 and the title says `nothing_kept`
- [ ] Given a job of 0 dollars, then it counts as a job done and adds no money
- [ ] Given a corrected amount, then the month uses the corrected one
- [ ] Given $19,065 charged and $10,474 kept, then the title says 5494 basis points
- [ ] Given the day by day kept line, then its last day equals the month's kept
- [ ] Given the 6 months, then the last one equals the month's numbers, and an empty month has zeros
- [ ] Given job types, techs, areas and payments, then each list's money adds up to the month's
- [ ] Given a month, then charged, jobs done, canceled and kept equal those of `getMonthInsights`

## One tech

- [ ] Given a tech, then their kept and canceled numbers add up to the business's with the other techs' (parent)
- [ ] Given a tech who also works for another business, then the owner's answer has only this business's jobs and no sign of the other (parent)
- [ ] Given a tech, then `techs` and `firstJobs` are null and `nextToTechs` is set; for the business it is the other way
- [ ] Given 3 techs with 87 jobs and 5 canceled, then the team averages are 29 and 1.7 per tech
- [ ] Given only one tech with a done or canceled job, the asked one or another, then `team` is null
- [ ] Given the asked tech with no closed job and two others with some, then the averages count 3 techs
- [ ] Given a job type this tech did 4 times and the others 3 times, then both average prices show and it may be named
- [ ] Given a job type this tech or the others did 2 times, then it is too few to compare and never named
- [ ] Given a job type no other tech did, then the others' average is null
- [ ] Given a tech who left the business, then their months still answer, with no percent
- [ ] Given a tech who is only turned off, then the answer still has their percent

## Naming the best

- [ ] Given a job type with 2 jobs, then it is never named as the best per job (parent)
- [ ] Given the job type that kept the most has 2 jobs, then no type is named as bringing the most
- [ ] Given a safe opening at $276 per job and lockouts, the most kept, at $98, then the title says 2.8 times
- [ ] Given the most kept type is also the best per job, then only the most kept is named
- [ ] Given two techs with the same most jobs, then both are marked best in that column
- [ ] Given all techs with the same number canceled, then none is marked in that column
- [ ] Given one tech with jobs, then no column is marked and the title says `one_tech`
- [ ] Given job types, areas, techs, months or first jobs that all kept 0 or less, then none is named the best (null title)
- [ ] Given most jobs with no area, or no lead source set, then that row is last and never named
- [ ] Given a renamed job type, then its old and new versions are one row

## Busy hours

- [ ] Given a job at 11 PM Friday in the business time zone, then it counts as Friday, 11 PM (parent): the 10 PM to midnight block, not Saturday
- [ ] Given December, then done jobs of October, November and December count, by start and not by close
- [ ] Given most jobs on Friday from 4 to 8 PM, then the title says so, with how many of the month's jobs came in those hours
- [ ] Given no 4 hours with 3 jobs, then no time is named
- [ ] Given a job with no scheduled time, then it counts at the time it was created

## What got away

- [ ] Given a job canceled as "Made by mistake", then it is not in "What got away" (parent), and is still in the month's canceled jobs
- [ ] Given jobs canceled as "Customer found someone else" and "Price too high: too far", then each counts under its reason
- [ ] Given a typed or erased reason, then it counts as `other` and the text is nowhere in the answer
- [ ] Given a canceled job with no quoted price, then it counts as a job and adds no money

## Expected

- [ ] Given booked jobs with and without a quoted price, then expected adds only those with one and says how many (parent)
- [ ] Given a finished month, then there is no expected number (parent)
- [ ] Given a booked job of $200 and a tech at 35%, then expected adds $130; a job percent or a job type percent beats the tech's, as at close
- [ ] Given a booked job with no tech, then the business default percent is used; with no default set, `DEFAULT_TECH_PERCENT`, as at close
- [ ] Given a booked job that starts next month, or a deleted one, then it is not in expected
- [ ] Given a booked job whose time passed on the 20th and today is the 22nd, then the booked line adds it today
- [ ] Given one tech, then expected adds only jobs given to them

## First jobs

- [ ] Given 3 jobs done ever, then `firstJobs` has those 3, last closed first, the sums and 7 to go
- [ ] Given 10 jobs done ever, then `firstJobs` is null
- [ ] Given no job ever, then every list is empty, every title says `no_jobs` or `nothing_kept`, and 10 to go

## Permissions and privacy

- [ ] Given a person without `analytics.view_all`, then the owner numbers answer `permission_denied` (parent)
- [ ] Given a person who lost `analytics.view_all` after the token was issued, then the answer is 403 `permission_denied`
- [ ] Given a person who is not in the business, or was removed after the token, then the answer is 404 `not_found`
- [ ] Given a `techId` only of another business, or of no one, then both answer the same 404 `not_found`
- [ ] Given an owner of two businesses, when they ask for one, then no job or money of the other counts
- [ ] Given an answer, then it has no customer name, phone, address or cancel text
- [ ] Given a wrong businessId, techId or month, or a month after the current one, then the answer is 400 `validation_failed`
- [ ] Given the database, then only `jovi_api` can run `analytics.owner_insights`, and no role can run the inner functions

## The module

- [ ] Given `pnpm boundaries`, then nothing imports the analytics module except through its `index.ts` (parent)
- [ ] Given another module's schema, then analytics functions call its definer functions and read none of its tables (parent)
- [ ] Given `getMonthInsights`, `getMonthBreakdowns` and `getMonthByArea`, then their answers are unchanged

Out of scope: see `shape.md`.
