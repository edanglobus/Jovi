# Shape: Owner cancels a job a tech already took (B108)

## Scope

B66 (`../2026-12-14-1420-owner-cancel-job/`) lets the office cancel a `new` or `offered` job; a
taken job answered `illegal`. This item opens the same route and the same database function to
`accepted`, `on_the_way` and `arrived` jobs (product spec F1: "cancel needs a reason and notifies
the tech"; 8.6 "Cancel job": owner yes, tech no; v0-acceptance: legal status order, "creates no
money moves" for a canceled close, every cancel in the audit log). `jobs.is_legal_move` already
allows each of these to `canceled`: no status rule changes.

## Route (contract changed in this PR, `packages/shared/src/contract/jobs.ts`, only `cancelJob`)

| Method | Path                      | Access                       | Errors                                                                     |
| ------ | ------------------------- | ---------------------------- | -------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/cancel` | `job.cancel`, `job.view_all` | 400 `validation_failed`, 403, 404 `not_found`, 409 `illegal_status_change` |

- **Body** unchanged: `businessId`, `reason` (trimmed, 1 to 300 characters)
- **Answer** 200 `{ job, techNotified }` (was `{ job }`; `techNotified` same meaning as `editJob`)
- **409** now only for a `done` job. A job already `canceled` (by this route or closed as
  customer canceled) answers 200 with the job unchanged, `techNotified: false`
- Summary and error text updated; `apps/api/openapi.yaml` regenerated (`pnpm contract`)

## Database (one new migration, `20261215180000_cancel_taken_job.sql`)

- `create or replace jobs.cancel_job(business, job, reason)`: copy of `20261214142000`, with:
  - allowed from `new`, `offered`, `accepted`, `on_the_way`, `arrived`; `done` is `illegal`
  - any `canceled` job answers `canceled {job, tech_notified: false}`, no write (was: only one
    with no tech; B66's "closed as customer canceled is illegal" line changes to this)
  - `tech_id` stays (the job stays in the tech's history; the notification opens it)
  - no money columns, no ledger call: `amount_cents` and shares stay null, no `ledger` move
  - calls `dispatch.cancel_offers(job)` (below) instead of `cancel_open_offers`
  - a taken job whose tech is not the caller: `messaging.notify_job_changed(business, job, tech)`
    (B85 door, category `job_changed`, app words "Job changed or canceled"; honors the setting,
    queues the push in the outbox, quiet hours hold it unless the job is urgent)
  - answers `canceled {job, tech_notified}` | `illegal` | `not_found`
- `dispatch.cancel_offers(job)` (granted to no one): open and `accepted` offers answer
  `canceled`; `taken`, `declined`, `handed_back` stay. Replaces `cancel_open_offers` (drop it, no
  other caller). Lock order stays job first, offers after. `accept_offer` already answers
  `not_found` on a canceled offer
- Grants: re-run the revokes (`create or replace` keeps grants); still only `jovi_api` runs
  `jobs.cancel_job`. Security definer list in `supabase/tests/business_isolation.sql`: unchanged
  name, check it still passes

## API (`apps/api/src/modules/jobs`)

- `CancelOutcome.canceled` gains `techNotified`; `job-cancel.repo.ts` reads `tech_notified`
- `cancelJob` use case gets `outbox` and calls `outbox.deliverDue(REQUEST_DELIVER_MAX)` when
  `techNotified`, like `editJob`. Wire it in `apps/api/src/modules/jobs/index.ts`
- `job-cancel.routes.ts`: 409 message now "This job is done"

## Touches

- Folders: `apps/api/src/modules/jobs`, `packages/shared/src/contract` (`cancelJob` only),
  `supabase/migrations`, `supabase/tests`
- Tables: `jobs.jobs`, `dispatch.job_offers`, `messaging.notifications`, `platform.outbox`
  (rows only, no table change)
