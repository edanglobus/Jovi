# Shape: Jobs table API (B371)

## Scope

One read for the final Jobs table (web B345): rows with quoted price, late mark, "needs you"
reason and the tech's phone, in groups, with counts and money over the whole filter. API and
database only. The "needs you" rule lives in one SQL function, so Today (B375) reuses it.

Sources: `specs/2026-12-22-0100-ui-shift-v4/shape.md` ("Jobs table"),
`specs/2026-12-22-0900-ux-review/shape.md` ("Rules for the build"), `design/v4/jobs-table*.png`.

## Contract

`searchJobsTable`: `POST /v1/jobs-table/search`, access `job.view_all`, in
`packages/shared/src/contract/jobs.ts`. New route: `searchJobs` and its clients do not change.

- **Input**: the job filters of `searchJobs` with `businessId` required, `limit`, `cursor`, and
  `needsYou: true` for the Needs you tab
- **Answer**: `items` (job list row plus `day`, `quotedPriceCents`, `needsYou`, `lateSince`,
  `techPhone`), `nextCursor`, `timeZone`, `today`, `groups`, `totals`, `needsYouJobs`, `allJobs`
- **Errors**: 400 `validation_failed` (bad field or cursor), 403 `permission_denied`, 404
  `not_found` (not in the business)

What the screen reads:

| On the screen           | Field                                                              |
| ----------------------- | ------------------------------------------------------------------ |
| Jobs, Total, Paid       | `totals.jobs`, `totals.totalCents`, `totals.paidCents`             |
| Still to do             | `totals.stillToDoCents`                                            |
| Needs you 3 (tab)       | `needsYouJobs`                                                     |
| Showing 8 of 128 jobs   | `totals.jobs` of `allJobs`                                         |
| "Yesterday, 2 jobs · $" | `groups[]`; a row is in Needs you if `needsYou` is set, else `day` |
| 40 min late             | now minus `lateSince`                                              |

## The rules (SQL, one place)

Pure functions in schema `jobs`, granted to no one, that take the moment as an argument:

- `jobs.late_since(status, start, status_changed_at, at)`: accepted and `start` 15 minutes ago or
  more gives `start`. On the way for 60 minutes or more gives `start` if it has passed, else
  `status_changed_at` (the tech left early). Else null. The 60 minutes are the rule of `jobs.stuck_since`: a test keeps
  the two equal
- `jobs.needs_you(status, start, status_changed_at, at, day_start)`: the first that fits
  1. `late`: `late_since` is not null
  2. `no_tech`: status `new` or `offered`
  3. `not_closed`: `on_the_way` or `arrived`, and `start` is before `day_start`
     (midnight today in the business time zone)

  Done and canceled give null. `start` is `jobs.job_start`, as in every list and the calendar.
  The order is `needsYouReasons` in `@jovi/shared`

## Order, groups and pages

- Order: Needs you (by reason, then start), today, days ahead (nearest first), earlier days
  (newest first). Inside a day by start, earliest first. Ties by id
- `groups` lists only the groups with a row on the page, each with its count over every page. A
  group cut by the page comes again on the next page with the same numbers
- The cursor holds the last row's place in this order and the moment of page one, so a job does
  not turn late between pages. It is opaque and checked like other cursors
  (times Postgres can't read are a 400). It grants nothing: a
  made-up one only moves the caller's own view

## Database

One migration, `<version>_jobs_table.sql`, newer than every one on `pre-develop`. No table, column
or RLS change.

- `jobs.search_jobs` holds the filter and "what may I see" rules. Move them to one inner function
  (granted to no one) that `search_jobs` and the new `jobs.jobs_table` both read, so the two lists
  never disagree. `search_jobs` keeps its arguments, answer and tests
- `jobs.jobs_table(...)`: definer, granted to `jovi_api` only, checks `job.view_all` live (42501).
  Join the list in `tests/business_isolation.sql`
- `jobs.list_row(job, start, contact)`: the row both lists answer, so what a caller sees is written once
- `identity.member_phone(business, person)`: door beside `member_name`, same erase and rejoin rule,
  granted to no one
- **Cost**: one call, one pass over the matching jobs of one business for groups and totals. Names,
  phones and customer details are looked up only for the rows of the page (at most 101). `allJobs`
  is a count on an existing `business_id` index. No new index unless the plan test shows a need

## Permissions

| Who                        | Gets                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| No `job.view_all` (a tech) | 403, nothing else. Their own list stays `searchJobs`, unchanged       |
| `job.view_all`             | Every job and quoted price, as in the calendar and job detail         |
| No `customer.view`         | Customer name and address null and not searchable, bar their own jobs |
| `team.manage`              | Also `techPhone`, the same right that shows phones on the Team page   |

The customer's phone is never in the answer.

## Decisions (autopilot, small and reversible)

- A new route, not new fields on `searchJobs`: other order, one business, and techs stay out
- First reason wins, in the order late, no tech, not closed: the UX review's, shared with Today
  (B375). The UI shift text and picture list no tech first; the later UX review wins
- `not_closed` is only for jobs on the way or arrived. An accepted job from yesterday is `late`; one
  from 23:50 read at 00:02 has no reason until it turns late at 00:05
- `no_tech` is any open job with no tech, also one offered or planned for a later day
- `techPhone` needs `team.manage`: the UX review changes nothing about who may see what
- `quotedPriceCents` is null on done and canceled rows. A canceled job counts as a job and adds no
  money ("No charge"). A job with no quoted price adds 0
- `needsYouJobs` leaves out `statuses` and `needsYou`, so the tab count is what the tab opens
- Days ahead come after today: the design shows none, and "Show older jobs" must end the list

## Touches

`packages/shared/src/contract`, `packages/shared/src/index.ts`, `apps/api/openapi.yaml`,
`apps/api/src/modules/jobs`, `supabase/migrations` (new file), `supabase/tests`. No table changes.
Reads `jobs.jobs`, `jobs.job_types`, `identity.users`, `identity.memberships`, `customers.customers`.
