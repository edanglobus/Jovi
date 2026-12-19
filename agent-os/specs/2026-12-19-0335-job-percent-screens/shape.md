# Shape: Job percent screens, the owner sets and sees a job's tech share (B187)

## Scope

B65 gave the API (`PUT /v1/jobs/{jobId}/percent`, `team.manage`, open jobs only). This item adds
the screens the approved designs show, and the reads they need:

- **Phone, Owner job** (design `mobile/new-settle-ups-job-share-and-give-backs`, S.4 frame
  `owner-job-given-back-default`, Figma 208:8468): header `#1042 · Today 2:00 PM`, job type,
  `customer · address`; one card with Status, Price ("Quoted on the phone") and **Tech share**
  (`40% · this job only` or `35% · business default`, chevron). Opens from a tap on an open job
  in the owner's Jobs tab list (the design shows the Jobs tab selected)
- **Phone, Tech share sheet** (S.5 `owner-job-tech-share-sheet`, Figma 208:8595): title "Tech share
  for this job", "Changes this job only. Closed jobs keep the split they closed with."; two
  choices, **Business default** (`35% for Dani`) and **Custom for this job** (whole percent
  stepper 0-100, "Whole percents, 0 to 100"); a money card from the API (`Job $180 less $20
parts`, `Dani gets 40%`, `Business keeps`); **Save share** sends `setJobPercent` (default sends
  `null`)
- **Web, New job drawer** (design `web/new-team-actions-job-money-insights-and-log-in-web`,
  `jobs-new-job-drawer`, Figma 212:10536): under "Who gets it" the line
  `{when} · tech share 35% (business default)`, read only, from `getBusinessSplit`
- Web job drawer of a **done** job already shows "Tech share" and "Change" (B240, B260). Nothing
  changes there

Traces: product-spec F4 ("default 35%, overridable per tech or per job") and 8.6 ("Manage techs and
split percents": owner only); V0 acceptance F4 ("Job percent beats tech percent, which beats the
business default", "Percents are whole numbers 0-100", the rounding rule); B65 spec (open jobs
only, `null` clears, closed jobs keep their percent); the designs above.

## Contract

| Method | Path                               | Access         | Errors                                                                                         |
| ------ | ---------------------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/v1/jobs/{jobId}/percent-preview` | `team.manage`  | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change` |
| GET    | `/v1/jobs/{jobId}` (changed)       | `job.view_all` | unchanged; `jobPercent` is null without `team.manage`                                          |

- `previewJobPercent` (written in `packages/shared/src/contract/jobs.ts`, exported, not yet in
  `jobRoutes`: the drift test). Query `businessId`, optional `jobPercent` (whole 0-100; empty
  means not sent). Answers `{ preview }`: `jobId`, `jobPercent` (saved), `followPercent` (the
  tech's percent, else the business default: what close uses without a job percent), `techName`,
  `percent` (asked, else saved, else follow), `quotedPriceCents`, `partsCents` (part lines saved
  on the job, 0 when none), `split` `{ netCents, techCutCents, businessKeepsCents }` or `null`
  without a quoted price. `techCutCents` rounds like the close (`splitJob` from `ledger/index.ts`)
- `getJobDetail` answer gains `quotedPriceCents` (nullable) and `jobPercent` (nullable; null
  without `team.manage`, as split percents are owner-only, product-spec 8.6).
  **test-writer** adds the two fields to `jobDetailSchema` with the red tests (adding them now
  breaks the API typecheck before the repo reads them)
- Writes go through B65's `setJobPercent`, unchanged. Nothing new in the database: the read uses
  `jobs.jobs.job_percent`, `quoted_price_cents`, the tech's and the business's percent. If a
  definer read function is needed, it is a new migration granted to `jovi_api` only

## Decisions (derived, small and reversible)

- **"Business default" means "no job percent"**: the sheet's first choice and the row's
  `· business default` show `followPercent`, which is the tech's own percent when they have one
  (as the design's "35% for Dani"). It saves `null`
- **Owner job opens for open jobs only** (new to arrived). Done and canceled rows in the list stay
  as they are (closed jobs: B240 web correction)
- **Money card** shows only with a quoted price; "less N parts" only when `partsCents` > 0
- **Save share** is on only when the pick differs from the saved value; on 409 it says the job
  closed and Owner job goes back to the Jobs list (a closed job has nothing left to change here);
  offline it keeps the pick and says to try again. `saveShare` reloads Owner job and the Jobs
  list after a save or a 409, so the reloads live in one place
- **No tech yet**: the default choice reads `35%` with no name, and "Tech gets" in place of
  "Dani gets"

## Touches

API `apps/api/src/modules/jobs` (detail repo, new preview use case, repo and route);
`packages/shared/src/contract/jobs.ts`, `packages/shared/src/index.ts`, `apps/api/openapi.yaml`;
phone `apps/mobile/src/features/owner-job` (new), `apps/mobile/src/app/owner-job/[jobId].tsx`
(new), `apps/mobile/src/features/search` (row tap), `apps/mobile/src/i18n`; web
`apps/web/src/features/new-job`, `apps/web/src/i18n`; `@jovi/ui` only if a stepper moves down.
Tables: `jobs.jobs`, `jobs.job_parts` (read only). Migration `20261219163000_job_percent_preview`:
new definer read `jobs.job_percent_peek` (`jovi_api` only), and `jobs.job_detail` adds the two
fields (`job_percent` only with `team.manage`); pgTAP `supabase/tests/job_percent_preview.sql`.

## Out of scope

See `acceptance.md`.
