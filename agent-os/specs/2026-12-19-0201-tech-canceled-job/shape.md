# Shape: The tech's canceled job view (B244)

## Scope

B108 lets the owner cancel a job a tech holds; the tech gets a `job_changed` notification
("Job changed or canceled") whose tap opens `/job/[jobId]`. `getJobWork` answers 404 for a
closed job, so today the tech reads "This job is no longer yours or it was closed." Edan (#327,
2026-12-18) asked for a canceled job view once designed; the design is approved:
`design/mobile/new-settle-ups-job-share-and-give-backs`, **Job / Canceled by owner / Default**
(S.6, Figma `208:8730`, approved 2026-12-18). No states frames exist for it.

What the design shows, top to bottom:

- Back link, then `#{number} · {business name}`, title **Job canceled**, `{job type} · {when}`
  ("AC service call · Today 2:00 PM")
- Red card with an X: **Canceled by {business name}**, then `{canceled time} · Reason: {reason}.`
- A card of three rows, fixed words: Money **No money moves** (B108: no ledger move), Schedule
  **Removed from your day** (`getMySchedule` lists only accepted, on the way, arrived), Customer
  **Hidden after cancel** (8.6: the answer has no customer details)
- **Back to Today** (outline button), goes to the Today tab

Sources: product-spec F1 ("cancel needs a reason and notifies the tech"), F17 ("Tech: change or
cancel on my job"), 8.6 (a tech sees only their own jobs; customer contact only while working);
v0-acceptance (a canceled close creates no money moves); B108 spec
`../2026-12-15-1700-cancel-taken-job/`; B220 spec `../2026-12-15-1805-cancel-taken-job-app/`
(its Out of scope line); issue #327.

## Route (contract written in this PR, `packages/shared/src/contract/jobs.ts`)

| Method | Path                        | Access              | Errors          |
| ------ | --------------------------- | ------------------- | --------------- |
| GET    | `/v1/jobs/{jobId}/canceled` | `job.update_status` | 404 `not_found` |

- id `getCanceledJob`, query `businessId` (uuid), params `jobId` (uuid)
- **Answer** 200 `{ canceledJob: { id, number, businessName, jobType { name, icon }, start,
  canceledAt, reason } }`. `start`: `scheduled_at`, or `created_at` for a now job (same as
  `scheduleJobSchema.start`). `canceledAt`: `closed_at`. `reason`: `cancel_reason` word for
  word, null once B161 erased it
- **404** when the caller is not in the business, the job is not theirs (`tech_id`), it is not
  `canceled`, it is deleted, or they closed it themselves (`closed_by` is the caller: their own
  Customer canceled close, or an owner who held the job). Never 403 for another's job
- No address, phone, name, notes, amount or shares in the answer
- `test-writer` adds it to `jobRoutes`, runs `pnpm contract` and stages `apps/api/openapi.yaml`

## Database (one new migration, no table change)

- `jobs.canceled_view(business uuid, job uuid) returns jsonb`, `stable security definer`,
  `search_path = ''`, like `jobs.work_view` (`20261214152000`): raises 42501 without
  `platform.can(business, 'job.update_status')`; reads the job with `tech_id = auth.uid()`,
  `status = 'canceled'`, `closed_by is distinct from auth.uid()`, `deleted_at is null`; job type
  name and icon; `identity.business_name(business)`. Answers `found {...}` or `not_found`
- Granted only to `jovi_api` (revoke from public, anon, authenticated, service_role). Add it to
  the definer list in `supabase/tests/business_isolation.sql`

## API (`apps/api/src/modules/jobs`)

- Port `CanceledJobRepo.view(userId, businessId, jobId)`, `adapters/db/canceled-job.repo.ts`
  (`db.asCaller`, zod parse of the answer), use case `application/get-canceled-job.ts`,
  `adapters/http/canceled-job.routes.ts` with `mountRoute` and
  `assertCan(..., "job.update_status")`; wired in the module `index.ts`. Never logs the reason
  (ADR 0011)

## App (`apps/mobile/src/features/tech-job`)

- `canceled.ts` (pure, tested): `canceledView(job, zone, now)` gives the header
  `#{number} · {businessName}`, the meta `{job type} · {when}`, the by line and
  `{time} · Reason: {reason}.` (a period only when the reason does not end in `.`, `!` or `?`;
  no reason: the time only). `when` and the canceled time say `Today {time}` / `{time}` on the
  phone's today, else the date and time (`formatDate`); zone is the phone's, as `OfferScreen`
- `hooks/use-canceled-job.ts`: `api.call(getCanceledJob, ...)` in TanStack Query, enabled only
  after `getJobWork` answered `not_found`
- `JobScreen`: on `not_found` it shows loading while the canceled call runs, the view when it
  answers, and the old "no longer yours" message on its 404 or any other failure. A 403
  (`permission_denied`) shows the old message without asking
- `components/CanceledJob.tsx`: the design with `@jovi/ui` tokens, a red card like `StateCard`
  (no new `@jovi/ui` component), `Button` outline **Back to Today** (`router.replace("/today")`),
  title with `accessibilityRole="header"`
- `src/i18n/en.ts`: `techJob.canceled.*` keys
- No change to notifications: `job_changed` already opens `/job/[jobId]`

## Decisions

- The cancel reason is shown to the tech word for word, even though it is free text the owner
  may fill with customer details (security review, PR #427). It is the owner's own words to the
  tech (Edan, #327); it is never logged, and B161 erases it with the customer

## Touches

- Folders: `apps/mobile/src/features/tech-job`, `apps/mobile/src/i18n`,
  `apps/api/src/modules/jobs`, `packages/shared/src/contract` (`getCanceledJob` only),
  `supabase/migrations`, `supabase/tests`
- Tables: none changed (reads `jobs.jobs`, `jobs.job_types`, `identity.businesses`)
