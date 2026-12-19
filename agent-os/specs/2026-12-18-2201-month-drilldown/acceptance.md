# Acceptance: This month breakdowns open the filtered jobs list (B266)

Sources: design `212:10779` ("Click a bar to open those jobs", highlight chevrons) and `72:2594`
("Click a bar to open the filtered jobs"); product spec F9 (breakdowns) and F10 (job list
filters); B192 breakdown rules (`jobs.done_in`: done, closed in the month, job start in the
business zone); B247 Out of scope. Each line is one test, same words; ids in brackets.

## Contract (`packages/shared/src/contract/jobs.test.ts`)

- [ ] [A1] Given a search body with leadSources ["google"], weekdays [6], hours [9] and doneFrom before doneTo, when it is parsed, then it passes
- [ ] [A2] Given weekdays [7], hours [24], hours [-1] or leadSources ["tv"], when the body is parsed, then it fails
- [ ] [A3] Given doneFrom equal to or after doneTo, when the body is parsed, then it fails on doneTo
- [ ] [A4] Given empty leadSources, weekdays or hours arrays, when the body is parsed, then it fails

## API (`apps/api/src/modules/jobs/adapters/http/job-search.routes.test.ts`, `adapters/db/job-search.repo.test.ts`, `apps/api/src/modules/analytics/adapters/http/export.routes.test.ts`)

- [ ] [R1] Given doneFrom after doneTo, when POST /v1/jobs/search, then 400 validation_failed
- [ ] [R2] Given leadSources, weekdays, hours, doneFrom and doneTo, when the search runs, then the repo gets each one, and null for each left out
- [ ] [R3] Given the same new filters, when POST /v1/exports/jobs, then the export asks searchJobs with them

## Database (`supabase/tests/job_search_drilldown.sql`)

- [ ] [D1] Given jobs from google, yelp and none, when searched with lead_sources {google}, then only the google jobs come, of any status
- [ ] [D2] Given a Chicago business and a job scheduled Saturday 23:30 Chicago (Sunday 05:30 UTC), when searched with weekdays {6}, then it comes, and with {0} it does not
- [ ] [D3] Given that job, when searched with hours {23}, then it comes, and with {5} it does not
- [ ] [D4] Given a now job (no scheduled time), when searched by weekday and hour, then its created time in the business zone is used
- [ ] [D5] Given a done job closed in November and one closed in December, and an open job, when searched with done_from and done_to of November, then only the November done job comes
- [ ] [D6] Given done jobs of one month with cash and card, when searched with that month's done range and methods {cash}, then the count and amount equal the cash line of analytics.month_breakdowns
- [ ] [D7] Given the same month, when searched with done range and weekdays {6}, hours {9} or lead_sources {google}, then each count and amount equal that weekday, hour or source line of analytics.month_breakdowns
- [ ] [D8] Given two businesses in different zones, when searched across both with hours {9}, then each job is matched by its own business's zone
- [ ] [D9] Given a renamed job type with done jobs on its old and new versions, when searched with job_type_ids of either version, then the jobs of every version come, and the count equals that profit by job type bar's jobs_done

## This month links (`apps/web/src/features/ui/jobs-drill.test.ts`, `apps/web/src/features/insights/drill-links.test.ts`)

- [ ] [L1] Given month 2026-11 and payment cash, when the href is made, then it reads /jobs?month=2026-11&payment=cash
- [ ] [L2] Given a search with month and one of payment, source, weekday, hour, tech or jobType, when it is read, then the drill holds the month and that value
- [ ] [L3] Given a search with a bad month, a bad value (weekday 7, hour 24, source tv, tech not a uuid) or two values, when it is read, then there is no drill
- [ ] [L4] Given November's breakdowns, when the rows are linked, then each payment, lead source, job type and tech row links to its value in 2026-11, and the Not set and no tech rows have no link
- [ ] [L5] Given the weekday card, when its columns are linked, then Sat links to weekday=6 and Sun to weekday=0
- [ ] [L6] Given the hour card, when its columns are linked, then 9a links to hour=9
- [ ] [L7] Given the revenue trend, when its bars are linked, then the October bar links to month=2026-10 only
- [ ] [L8] Given highlights top_job_type, top_payment_method, top_tech and best_month, when linked, then they open jobType, payment, tech, and the month only

## This month page (`apps/web/src/features/insights/pages/insights-breakdowns.dom.test.tsx`, `insights-page.dom.test.tsx`)

- [ ] [M1] Given ready breakdowns, when This month shows, then each linked bar, row, column and highlight is a link with its href and a name like "Open Cash jobs, November 2026"
- [ ] [M2] Given a Not set row, when This month shows, then it is not a link

## Jobs list (`apps/web/src/features/jobs/drill.test.ts`, `pages/jobs-page.dom.test.tsx`, `apps/web/src/router.test.ts`)

- [ ] [J1] Given drill payment cash in 2026-11 and business zone America/Chicago, when the search body is made, then it has paymentMethods ["cash"] and doneFrom, doneTo of November in Chicago, and no from or to
- [ ] [J2] Given a source, weekday, hour, tech, job type or month-only drill, when the body is made, then it has leadSources, weekdays, hours, techIds, jobTypeIds or only the done range
- [ ] [J3] Given a drill and the Paid view or a picked tech, when the body is made, then both are sent (all must match)
- [ ] [J4] Given each drill, when the chip is worded, then it reads "Cash · November 2026", "Google · November 2026", "Saturday · November 2026", "9 to 10 AM · November 2026", the tech's or job type's name, or "Done in November 2026"
- [ ] [J5] Given a tech or job type the page does not know, when the chip is worded, then it reads "Technician · November 2026" or "Job type · November 2026"
- [ ] [J6] Given /jobs?month=2026-11&payment=cash, when the jobs page opens, then the chip shows and the list asks with the drill
- [ ] [J7] Given the chip, when × or Clear filters is pressed, then the page goes to /jobs and asks without the drill
- [ ] [J8] Given /jobs with a bad drill search, when the route reads it, then the page shows the plain list

## Permissions

- [ ] [P1] Given a tech in business A, when they search with the new filters, then only their own jobs come (`supabase/tests/job_search_drilldown.sql`)
- [ ] [P2] Given an owner of A only, when they search with the new filters and businessId B, then 404 not_found (`job-search.routes.test.ts`); across their businesses no job of B comes (`job_search_drilldown.sql`)

## Out of scope

- Not set / no tech filter; lead source, weekday, hour in the Filter jobs drawer or saved filters
- Export of a drill, Compare and History links, phone breakdowns, a business in the URL
