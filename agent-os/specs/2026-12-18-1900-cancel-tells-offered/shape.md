# Shape: Owner cancel tells techs with an open offer (B219)

## Source

- Issue #294, Edan 2026-12-18: "On owner cancel, techs with an open offer get 'Job no longer
  available' only if the job was not taken yet (quiet hours apply)"
- B108 (`../2026-12-15-1700-cancel-taken-job/`) Out of scope: "Telling techs with an open offer
  that the job was canceled (B66 jobs): needs Edan, issue #294"
- Product spec F17 (tech categories, quiet hours only urgent, in-app center), F1 (cancel)
- Pattern: B218 (`../2026-12-18-1600-job-closed-notice/`): a `messaging.notify_*` door called
  inside the jobs function, `messaging.queue_pushes`, the API delivers the outbox in the request

## Scope

When the owner cancels a job that is still `new` or `offered` (no tech took it), each tech who
has an open offer on it (offer not answered, still an accepter in the business, not the person
canceling) gets one `offer_canceled` notification for the job: a center row "Job no longer
available" and a push unless their setting is off or quiet hours hold it (an urgent job still
pushes, the F17 rule every notice uses). A taken job (accepted, on the way, arrived) keeps B108:
only its tech hears (`job_changed`); the other techs' offers already answer `taken`.

## Database (one new migration `20261218190100_cancel_tells_offered.sql`, no table change)

- `messaging.is_category` replaced: adds `offer_canceled` (same list as `notificationCategories`)
- `messaging.notify_offer_canceled(business uuid, job uuid, techs uuid[]) returns integer`,
  invoker, granted to no one: `messaging.record(..., 'offer_canceled', job)` for each tech
  (honors the setting), then `messaging.queue_pushes` (quiet hours). Answers rows written
- `jobs.cancel_job` replaced (copy of `20261215180000`, whole): for a `new` or `offered` job,
  reads `dispatch.open_offer_tech_ids(business, job)` before `dispatch.cancel_offers`, drops the
  caller, and calls `notify_offer_canceled` after. Answer adds `offers_notified` (integer, 0 on a
  taken job, a repeat, `illegal`/`not_found` have no field)

## API

- Contract: `notificationAudience` gains `offer_canceled: "tech"` (a new tech category, so a new
  switch in the settings list). `cancelJob` summary text names it; answer unchanged.
  `pnpm contract` updates `openapi.yaml`
- `jobs` `job-cancel.repo.ts` parses `offers_notified`; `CancelOutcome.canceled` gains
  `offersNotified`; `cancelJob` delivers the outbox once when `techNotified` or
  `offersNotified > 0` (same as B108). The route's answer is unchanged

## App

- `en.ts`: `notifications.category.offer_canceled` = "Job no longer available" (row title and
  setting switch). The row shows no job title: `jobs.title_seen_by_caller` hides a canceled job
  from a tech who never took it
- `inbox.ts` `tapAction`: `offer_canceled` opens the offer screen, which says "This offer is no
  longer open"

## Decisions (autopilot, small and reversible)

- **Own category** `offer_canceled` rather than `job_changed`: the row must read "Job no longer
  available" and rows carry no stored words (B141); `job_changed` is "Job changed or canceled"
  on a job the tech holds and opens the job screen, which a tech who never took it can't see
- **Who hears**: `dispatch.open_offer_tech_ids` (open offer, still an accepter), not the person
  canceling. Declined and taken offers don't hear
- **Quiet hours**: the shared `messaging.sent_answer` rule (urgent pushes), like every notice

## Out of scope

- Push text on the lock screen (B73): pushes carry ids only
- Whether `offer_canceled` should follow the `job_changed` switch instead of its own (question
  for Edan in the PR)
- Pull back (B233) tells no one by Edan's rule; unchanged

## Touches

- Folders: `apps/api/src/modules/jobs`, `packages/shared/src/contract` (messaging categories,
  `cancelJob` summary), `apps/mobile/src/features/notifications`, `apps/mobile/src/i18n/en.ts`,
  `supabase/migrations`, `supabase/tests`
- Tables: `jobs.jobs` (function only), `dispatch.job_offers` (read), `messaging.notifications`
  (category check), `platform.outbox` (rows only)
