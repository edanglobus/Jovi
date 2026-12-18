# Shape: This month breakdowns open the filtered jobs list (B266)

## Scope

Backlog row B266: "Web This month: click a breakdown bar or highlight to open the jobs list
filtered to it (needs lead source, weekday, hour filters; from B247)". B247 left it out because the
job search had no lead source, weekday or hour filter. The approved designs ask for it:
`212:10779` "Click a bar to open those jobs" (page subtitle "Click any bar to open those jobs",
highlights with a chevron) and B191's `72:2594` "Click a bar to open the filtered jobs". Product
spec F9 (breakdowns) and F10 (job list filters).

Three parts:

1. **API**: `searchJobs` (and so `exportJobs`, which takes the same filters) gains lead source,
   weekday, hour and "done in" filters. Contract first, one migration replacing `jobs.search_jobs`
2. **This month** (`features/insights`): every breakdown bar, row, column and highlight with a
   value the search can ask is a link to `/jobs` with the drill in the URL search
3. **Jobs list** (`features/jobs`, route `/jobs`): reads the drill from the URL, sends it with the
   search, shows it as one accent chip with ×

## The drill: the same jobs the bar counts

A bar counts **done jobs closed in the month** (business time zone), split by one value
(`jobs.done_in`, B192). The list must show exactly those, so its count and total match the bar
(`jobsDone`, `revenueCents`). So the drill always sends `doneFrom`/`doneTo` (the month's bounds,
`monthBounds` in the business zone), never the start-time `from`/`to`.

| Clicked                                   | URL search                  | Search body adds      |
| ----------------------------------------- | --------------------------- | --------------------- |
| Revenue trend bar, `best_month` highlight | `month`                     | doneFrom, doneTo      |
| Job type row, `top_job_type` highlight    | `month`, `jobType=<id>`     | + `jobTypeIds: [id]`  |
| Tech row, `top_tech` highlight            | `month`, `tech=<id>`        | + `techIds: [id]`     |
| Payment row, `top_payment_method`         | `month`, `payment=<method>` | + `paymentMethods`    |
| Lead source row                           | `month`, `source=<source>`  | + `leadSources` (new) |
| Weekday column                            | `month`, `weekday=0..6`     | + `weekdays` (new)    |
| Hour column                               | `month`, `hour=0..23`       | + `hours` (new)       |

One value at a time. `month` is the month on screen (for trend bars, the bar's month).

## Contract (written: `packages/shared/src/contract/jobs.ts`)

`POST /v1/jobs/search` (`searchJobs`), access `signed_in`, otherwise unchanged. `jobFiltersSchema`
gains (all optional; `exportJobs` takes them too, it reads through `searchJobs`):

- `leadSources`: `leadSources` enum array, 1 to 5. Any status (a job has a source from creation)
- `weekdays`: ints 0 (Sunday) to 6, 1 to 7 of them. Weekday of the job start (scheduled, else
  created) in **that job's business time zone**
- `hours`: ints 0 to 23, 1 to 24 of them. Hour of the job start in the business time zone
- `doneFrom`, `doneTo`: UTC datetimes. Done jobs closed at or after / before. Like the amount and
  payment filters, they match done jobs only
- Errors: 400 `validation_failed` also when `doneFrom` is not before `doneTo`, or a weekday, hour
  or source is out of range. 403/404 as today

`WEEKDAYS` and `DAY_HOURS` move from `contract/analytics.ts` to `contract/jobs.ts` (analytics
imports jobs; analytics re-exports them, so `@jovi/shared` names them as before). The routes list
is unchanged (same route). `test-writer` runs `pnpm contract` and stages `apps/api/openapi.yaml`.

## Database

Migration `supabase/migrations/20261219090000_job_search_drilldown.sql` (after pre-develop's
`20261219060000` and open PR 403's `2026121905xx00`): drop `jobs.search_jobs` (14 args) and create
it with 19, appending `lead_sources text[], weekdays integer[], hours integer[], done_from
timestamptz, done_to timestamptz`; same revoke and grant. Weekday and hour by
`extract(dow|hour from jobs.job_start(...) at time zone <zone>)`, the zone from
`identity.business_time_zone` once per target business, not per row. Read only: no table,
column, index or RLS change. `job-search.repo.ts` passes the five new values.

## Decisions (autopilot, small and reversible)

- **Time zone**: weekday and hour use the business time zone, as the B192 breakdowns do (never
  the browser's, never UTC)
- **Which jobs**: done jobs closed in the month, as the bar counts them, so list totals equal the
  bar. Filters the owner then adds apply on top (all must match). The drill holds one value, so
  on its own filter (a drawer Payment or Technician pick) the drill's value is what is asked
- **Not set lines are not links**: the "Not set" payment and lead source rows and the no tech line
  have no "none" filter; that is a new API concept, so they stay plain
- **Highlights**: `top_job_type`, `top_payment_method`, `top_tech` open their value's jobs;
  `best_month` opens the month's done jobs. Every highlight card is a link
- **Links, not buttons**: each clickable bar is an `<a href>` (`AppLink`), so it can open in a new
  tab, with an `aria-label` naming it ("Open Cash jobs, November 2026")
- **URL, not page state**: `/jobs?month=2026-11&payment=cash`, read by the route's
  `validateSearch`. A wrong or missing `month`, a wrong value, or two values drop the whole drill
  (plain jobs list)
- **No business in the URL**: both pages show the first business the owner sees all of; the
  pilot has one business. A business change on the jobs page drops the drill (goes to `/jobs`)
- **The chip**: one accent chip with ×, like the design's date chip: "Cash · November 2026",
  "Google · November 2026", "Saturday · November 2026", "9 to 10 AM · November 2026", the tech's
  or job type's name, and "Done in November 2026" for a month only. Tech name from the page's
  techs; job type name from `listJobTypes`; unknown (tech gone, type archived) reads "Technician"
  or "Job type". × or Clear filters drops the drill (goes to `/jobs`)
- **Where the shared part lives**: the URL shape (`JobsDrill`, `jobsDrillHref`, `jobsDrillSearch`)
  is in `features/ui/jobs-drill.ts`, so insights and jobs share it without importing each other

## Out of scope

- A "Not set" / no tech filter (needs a null filter in the API)
- Lead source, weekday and hour in the Filter jobs drawer or saved filters (no design)
- Export to Excel of a drill, Compare and History links, phone app breakdowns
- Several businesses: the drill names no business
- Any change to the breakdown numbers, cards' layout or highlight words
