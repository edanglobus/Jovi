# Shape: Past job in full on the phone (B316)

## Scope

Backlog row B316, B314's first two "Out of scope" lines: the rest of the phone Past job screen
(73:4165): the Money split card with parts, and the status Timeline; and done jobs open Past job
from the owner's Jobs list too. Sources: product spec 1 "every job saved with photos, amount"
(line 33), F3 every status change saved with time, F4 close and split (parts back to the payer,
the rest by percent), F12 "all closed jobs", "owner sees all"; v0-acceptance F4 examples.
Designs: `design/mobile/owner-companion-history-and-export/history-and-export-past-job-read-only.png`
(73:4165) and `design/mobile/new-business-logo-settle-up-day-and-close-photo/history-and-export-past-job-close-photo.png`
(268:9504, the same screen with B314's Close photo card in place of Photos).

**What exists** (B314): `features/past-job` with header, read-only note and Close photo card,
opened from History's Month detail; `getJobDetail` (job type, tech, lead source, timeline).
**What is missing**: any read of a done job's saved money for the phone (`previewJobCorrection`
needs `job.change_amount_after_close` and has no payment method or names), the Money and
Timeline cards, and the Jobs list entry.

## Route (contract first)

`getJobMoney` in `packages/shared/src/contract/jobs.ts` (written, exported from
`@jovi/shared`, not yet in `jobRoutes`; `test-writer` adds it and runs `pnpm contract`):

- `GET /v1/jobs/{jobId}/money?businessId=`, tag `jobs`, access `job.view_all` (the same key as
  `getJobDetail`; Past job's other read)
- Answer 200 `{ money: { amountCents, paymentMethod, paidTo, techPercent, techName,
businessName, partsByTechCents, partsByBusinessCents, techCutCents, businessCutCents } }`.
  Values as saved on `jobs.jobs` after the close or the last correction; parts from
  `jobs.job_parts`. Cut = that side's saved share less the parts it paid (below zero on a loss).
  The API answers the cuts so the phone does no money math
- Errors: 404 `not_found` (not in the business, no such or deleted job, `job.view_all` off live),
  409 `illegal_status_change` (open or customer canceled: no money)

## API (`apps/api/src/modules/jobs`)

- Migration (new file, function only, no table change): `jobs.job_money(business, job)`,
  security definer, `search_path = ''`, executed by `jovi_api` only. Checks
  `platform.can(business, 'job.view_all')` live like `jobs.job_detail`. Answers `{outcome}`:
  `not_found` | `illegal` | `found` with the money; names through `identity.member_name` and
  `identity.business_name`
- `JobMoneyRepo` port, `adapters/db/job-money.repo.ts`, `application/get-job-money.ts`,
  `adapters/http/job-money.routes.ts` (`assertCan` then the use case), wired in `index.ts`
- No rate limit (a read, like `getJobDetail`)

## Phone (owner, `apps/mobile/src/features/past-job`)

- **Money card** (73:4165): "Money", "How the $150 was split" (whole dollars when even),
  "Collected · cash", one "Parts · paid by Dani" row per payer with parts (tech first, below
  zero), "Dani's share (35%)", "Bright Home's share (65%)". Shown under Close photo. Its own
  loading and "Money didn't load" + Try again, so a failed money read never hides the rest
- **Timeline card**: "Timeline", "Status changes", one line per `timeline` entry oldest first,
  blue dot, time right. Created: "Created by Avi · Google" (lead source); accepted: "Accepted
  by Dani"; others the status word alone ("On the way", "Arrived", "Closed", "Offered"); back to
  new: "Back to Unassigned". Time in the business zone; the day in front when not the close day
- Pure `.ts`: `moneyRows(money)`, `timelineLines(job, timeZone)` in `past-job.ts` (or a sibling
  `past-job-money.ts` if it grows past the file limit); hook `use-job-money.ts` (React Query key
  `["jobMoney", businessId, jobId]`); components `MoneyCard.tsx`, `TimelineCard.tsx` using
  `@jovi/ui` card, tokens, `formatMoney`. Text through `t()` (`pastJob.money.*`,
  `pastJob.timeline.*`)
- **Jobs list** (`features/search`): a done row opens `pastJobRoute` for a person with
  `job.view_all`; open rows keep `ownerJobRoute` (`job.view_all` + `team.manage`); canceled
  rows and techs open nothing. One pure `jobRowRoute(item, actions, businessId)` replaces the
  `jobRowOpens` call in `JobsList.tsx`; it imports the `past-job` door, as `history` does

## Decisions (small, reversible)

- A new read route instead of adding money to `getJobDetail`: the web drawer and Owner job
  don't need it, and open jobs would carry nulls
- The cuts come from the API (spec F4 math stays in the API); the phone only words them
- Parts shown as totals per payer, as the design draws them; names and quantities later
- No download button until Edan says what it gives (needs-edan #582)

## Out of scope

See `acceptance.md`.

## Touches

`packages/shared/src/contract/jobs.ts`, `apps/api/src/modules/jobs`, `supabase/migrations` (new
function `jobs.job_money`, no table change), `apps/mobile/src/features/past-job`,
`apps/mobile/src/features/search`. Tables read: `jobs.jobs`, `jobs.job_parts`, members and
businesses (through identity doors). Tables changed: none.
