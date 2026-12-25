# Shape: jobs whose estimate waits for an answer (B594)

Left over by `2026-12-24-0530-insights-to-act-on` (B463): "a Jobs view of jobs with a waiting estimate, then the
card's 'Follow up on 2' opens it". Pictures: `design/v4/insights/web-insights.png` (the Estimates card's button),
`design/v4/jobs-table.png` (the chip and the table). Mirrors "See the 5 jobs" (B523) and Unpaid (B373).

## Scope

- **Insights**: the Estimates card gets its drawn button, "Follow up on 2"
- **Jobs**: `/jobs?estimates=waiting` lists exactly the jobs of the card's Waiting row, under one chip
- **API**: `searchJobsTable` gets the filter `estimateWaiting`

## The same jobs, the same money

The card counts the **last 10 sent** estimates, not all of them, so the list does too: a job is in it when
`jobs.last_estimates(business, MAX_ESTIMATES_COUNTED)` says `waiting`. That door stays the one place with the
rule (sent, no answer, job still open, also past its valid until date). The chip says so: "Waiting, of your last
10 estimates".

With the filter on, a job's money is its waiting estimate's total, before an unpaid invoice or the quote. It
goes in `stillToDoCents`, so the strip's Total is the card's Waiting money, to the cent. Without the filter no
number changes.

It is a chip, as every other link from Insights, not a sixth view: the views are drawn as five, and a view
named "Waiting" that leaves out the 11th estimate would mislead.

## Contract (`packages/shared/src/contract/jobs.ts`)

Not in this commit: `openapi.yaml` would drift. `test-writer` adds it with the red tests and runs `pnpm contract`.

```ts
// jobsTableSearchSchema only (as needsYou): searchJobs and the Excel export don't get it
estimateWaiting: z.literal(true).optional().describe(
  "Only jobs whose estimate waits for an answer, of the last 10 sent: the Waiting row of getMoneyToActOn. A job's money is then its estimate's total",
),
// jobsTableRowSchema. Optional, so other lists, older apps and test builders stay as they are
waitingEstimateCents: z.int().optional().describe("The estimate's total, tax too. Only with estimateWaiting"),
// totals.stillToDoCents: "Quoted prices of open jobs; with estimateWaiting their estimates' totals"
```

Route, access (`job.view_all`), errors and cursor stay. No new error code.

## Database

One migration, `20261225183000_estimate_waiting_in_jobs_table.sql` (check at build: later than `pre-develop` and open
PRs). Functions only:

- `jobs.last_estimates`: also answers `job_id`. Drop and create; `analytics.money_to_act_on` picks its columns by
  name and stays as it is
- `jobs.jobs_table`: last argument `waiting_of_last integer default null`, how many sent estimates to look at; null is
  no filter. Drop and create; the default keeps the running API version working. The API passes the constant, so SQL has no 10
  - The waiting estimates are one `materialized` CTE, joined on the job. It must be empty when the argument is
    null: `limit null` would read every estimate on every poll
  - Filtered in `found`, as the other filters, so `needsYouJobs` counts inside it (the views do not)
- Revoke and grant both signatures again; update `supabase/tests/business_isolation.sql`

#910 replaces `jobs.search_jobs`, not these.

## Permissions

| Who                                             | Sees                                          |
| ----------------------------------------------- | --------------------------------------------- |
| `job.view_all` and `job.close` in the business  | The waiting jobs and their estimates' totals  |
| `job.view_all` without `job.close`              | An empty list: they can't read estimates      |
| No `job.view_all`                               | 403 `permission_denied`, as today             |
| Not in the business                             | 404 `not_found`, as today                     |

`job.close` is checked live in the function. The button shows by the rule of "See unpaid jobs"
(`canSeeUnpaidJobs`, renamed as it now serves both).

## Web

- `ESTIMATES_WAITING_HREF` beside `UNPAID_JOBS_HREF` in `features/ui/jobs-drill.ts`
- It is a drill with no month: ×, Clear all and a business change go to `/jobs`, and filters, views and search narrow
  it, by the code month drills have (`useAskedDrill`, `drillBody`, `drillChip`). `month` or `view` in the same URL
  wins; any other value is the plain list
- A row with `waitingEstimateCents` shows it over "Estimate". The row's button and the job panel don't change: the
  panel has the customer's Call and Text, and the Estimate card
- An answer on the estimate page or a cancel from the panel reads `["jobs"]` again, so the job leaves the list
- Empty: today's "No jobs match these filters" with Clear filters
- Button: `ButtonLink` as "See unpaid jobs", at the card's bottom; none when nothing waits
- Refusals (#905, B566): no new read and no refusal code here. The list keeps going through `use-jobs-pages.ts`, the card
  through `use-read.ts`. Build after #905 is merged in: it changes `jobs.ts`, `use-jobs.ts` and `jobs-page.tsx`

## Out of scope

The phone, reminders to customers, a sixth view, the filter in `searchJobs`, Excel or saved filters, sorting by
the day of the send.

## Question for Edan (not blocking)

An estimate older than the last 10 sent that still waits is not in this list, as it is not on the card. Should there
also be a list of every waiting estimate?

## Touches

`packages/shared/src/contract` (jobs), `apps/api/openapi.yaml`, `apps/api/src/modules/jobs` (Jobs table only),
`apps/web/src/features/jobs`, `apps/web/src/features/insights`, `apps/web/src/features/ui` (`jobs-drill.ts`, `index.ts`),
`apps/web/src/i18n/en.ts`, `apps/web/test`, `apps/web/AGENTS.md`, `supabase/migrations`, `supabase/tests`,
`supabase/AGENTS.md`, `agent-os/product/architecture.md`. Functions `jobs.jobs_table`, `jobs.last_estimates`; no table changes.
