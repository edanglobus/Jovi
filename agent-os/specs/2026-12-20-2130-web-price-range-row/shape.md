# Shape: Price row shows the job type's price range in the web job drawer (B310)

## Scope

B296 (PR #522) left this Out of scope: the approved design `jobs-job-drawer-tech-share-row`
(Figma `222:12213`, folder `web/new-job-edit-money-fixes-erase-and-setup-web`) shows the open
job's Money card with **Price** `$180 to $420`, but the job detail had no job type range, so
the row shows only a quoted price. This item adds the range to the job detail and shows it.

Smallest change, additive:

- **Contract** (`packages/shared/src/contract/jobs.ts`): `jobDetailSchema.jobType` gains
  `priceMinCents` and `priceMaxCents` (`z.int().nullable()`, same as `jobTypeSchema`). No new
  route, no route change: `getJobDetail` GET `/v1/jobs/{jobId}`, `job.view_all`, same errors
- **Database**: a new migration `20261220213000_job_detail_price_range.sql` (sorted after every
  migration on `pre-develop`; no open PR adds one) redefines `jobs.job_detail` (security
  definer, `jovi_api` only) as in `20261220203400_resend_declined_techs.sql`, with the
  `job_type` object adding `price_min_cents` and `price_max_cents` of the job's own job type row
- **API**: `job-detail.repo.ts` reads and maps the two fields
- **Web**: `features/jobs/share.ts` `priceText` takes the quoted price and the range; the
  JobDrawer passes both. The "{min} to {max}" words move down to `features/ui`
  (`priceRangeText`), and `features/new-job` `pricePlaceholder` uses it (reuse, one rule)

Traces: approved design (Price `$180 to $420`); product-spec F1 (job type "fills a price range",
"price quoted on the phone (optional)"); phone S.4 (`owner-job.ts`: Price row is the quoted
price, none without it); B296 (quoted price `$180`, no row without one); B112 (a job type that
jobs use is never changed: an edit adds a new type, so a job keeps the range it was made with).

## Price row rules (open job Money card, `team.manage`, as B296)

| Job has                                   | Price row                           |
| ----------------------------------------- | ----------------------------------- |
| a quoted price                            | the quote, `$180` (B296, phone S.4) |
| no quote, job type min and max both set   | `$180 to $420` (design)             |
| no quote, job type range empty or one end | no Price row (B296)                 |

Money words as the new job form's range: whole dollars when no cents (`trimZeroCents`), min
equal to max reads `$180 to $180` like the form's placeholder (one rule, no new case).

## Decisions (derived, small and reversible)

- **Quote wins over range**: the quote is this job's price told to the customer; the range is
  the type's guide (F1). Phone S.4 shows the quote; the design job has none and shows the range
- **The range lives inside `jobType`** of the detail, not as a job type id: one read, no second
  call, and it is the job's own type row (an edited type is a new row, B112)
- **Range is not behind `team.manage`** in the API: it is job type config the owner sees in
  setup; the web shows it only in the Money card, which needs `team.manage` (as B296)
- **Phone S.4 unchanged**: it gets the new fields (additive) but keeps the quote-only row. See
  Out of scope

## Touches

`packages/shared/src/contract/jobs.ts` (`jobDetailSchema`), `apps/api/openapi.yaml`
(`pnpm contract`), `supabase/migrations/20261220213000_job_detail_price_range.sql` (new),
`supabase/tests/job_detail.sql`, `apps/api/src/modules/jobs/adapters/db/job-detail.repo.ts`
(+ its tests and job detail fixtures), `apps/web/src/features/jobs` (`share.ts`,
`components/JobDrawer.tsx`, tests and `JobDetail` fixtures), `apps/web/src/features/ui`
(`priceRangeText`, door), `apps/web/src/features/new-job/form.ts`, `JobDetail` fixtures in
`apps/mobile` if typed. Tables read: `jobs.jobs`, `jobs.job_types`. No new table, no new route.
Not `apps/web/src/features/team` (PR #516), not identity, messaging, analytics.

## Out of scope

See `acceptance.md`.
