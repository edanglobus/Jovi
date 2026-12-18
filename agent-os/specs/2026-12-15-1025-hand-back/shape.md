# Shape: Tech hands back an accepted job (B115)

## Scope

The tech who holds a job (accepted or on the way) can give it back before arriving, with a
reason. The job goes back to Unassigned (`new`, no tech), the office is notified, and the owner
can send or assign it again. Key `job.accept`, and only the holder (product spec 8.6: "Accept,
statuses, close: own only").

Approved designs (`design/mobile/job-flow`, `design/mobile/states-job-flow`, 2026-12-13):

- **Job Flow / Cancel job / Reason prompt** (`20:541`): bottom sheet over the job screen. Title,
  one line on who sees it, quick reason choices (radio rows), "Add a note (optional)", a red
  action, then "Keep the job" (primary). "Quick choices first. Typing is optional."
- **Cancel job / Empty** (`130:24832`): "No reason selected. Choose a reason before canceling. The
  job is still assigned to you." + "Keep the job"
- **Loading** (`130:24861`), **Error** (`130:24895`, "Couldn't complete … No change was
  confirmed …" + "Try again"), **Offline** (`130:24924`, "You're offline … Reconnect before …
  taking action" + "Check connection"), **Long content** (`130:24953`, the reason wraps in full)

The job screen (`Job status / On the way`, `15:229`) has no drawn entry point; the hand-back
link is a ghost button under the main step, the same slot as the built "Customer canceled".

## Route

| Method | Path                         | Id            | Access       | Errors                                                                                         |
| ------ | ---------------------------- | ------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/hand-back` | `handBackJob` | `job.accept` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change` |

- Body `{ businessId, reason }`, reason trimmed, 1 to 300 characters (`MAX_HAND_BACK_REASON`).
  Answer 204. `idempotent: true`: the app sends one `Idempotency-Key` per hand-back, a retry
  gets 204 again
- 404 `not_found`: not in the business, no such job, or the caller does not hold it (another
  tech's job never says it exists). 409 `illegal_status_change`: arrived, done or canceled
- Contract written in `packages/shared/src/contract/dispatch.ts` and exported, **not** in
  `dispatchRoutes` yet (drift test); `test-writer` adds it and runs `pnpm contract`

## Database (one new migration)

- `dispatch.hand_back(business uuid, job uuid, reason text) returns jsonb`, security definer,
  granted to `jovi_api` only. Needs `job.accept` (42501 without). Locks the job row, then the
  offers (same order as cancel). Answers `{outcome}`: `handed_back` | `illegal` | `not_found`
- Jobs door `jobs.take_back(job uuid, tech uuid, from_statuses text[])` (granted to no one, twin
  of `jobs.give_to`): `status = 'new'`, `tech_id = null`, `accepted_at = null`, only while the
  tech holds it in those statuses. The status trigger writes the `job_events` row
  (`accepted|on_the_way -> new`, user = the tech). `move_status` still refuses any move to `new`
- New table `dispatch.hand_backs` (append-only, like `job_events`): `id`, `business_id`, `job_id`,
  `tech_id`, `reason`, `from_status`, `created_at`. RLS on, read with `job.view_all` (and the
  tech their own rows), no direct writes; audit trigger; refuse update/delete/truncate
- The holder's offer row (if the job came by offer) answers `handed_back` (new offer state; the
  answer check and `offerStates` gain it). Other offers of the job stay as they are.
  `dispatch.accept_offer` answers `not_found` on a `handed_back` offer, as on `declined`
- **Send again**: `dispatch.send_offers` reopens offers answered `taken` (answer null, new
  `sent_at`, `sent_by`) instead of `do nothing`; `declined` and `handed_back` stay closed, so the
  tech who gave it back is not offered it again by "send to all" or by name (direct assign still
  works). `messaging.notify_offers` pushes again for a reopened offer: the one-offer unique index
  is replaced by "no `job_offer` notification since this offer's `sent_at`"
- **Owner notice**: new owner category `job_handed_back` ("Job handed back", F17 settings show it
  on its own, can be turned off). `messaging.notify_hand_back(business, job, tech)` (granted to no
  one, called inside `dispatch.hand_back`) records one row for each `job.assign` holder except the
  tech, and queues `NotificationSaved` outbox rows (`messaging.queue_pushes`) for the ones that
  push, in the same transaction. `messaging.is_category` and `notificationAudience` gain it
- Security definer list in `supabase/tests/business_isolation.sql` gains `dispatch.hand_back`

## App (`apps/mobile/src/features/tech-job`)

- `work.ts` `jobButtons` gains `handBack: true` for `accepted` and `on_the_way` (not arrived, not
  while a close or a move waits offline). JobScreen shows ghost button "Give job back" →
  `handBackRoute(businessId, jobId)` (`/hand-back/[jobId]`, new route file in `src/app`)
- `HandBackScreen` = the Reason prompt layout; logic in `hand-back.ts` (pure: choices, can send,
  reason text, outcome) and `hooks/use-hand-back.ts` (typed client `handBackJob`, one
  `Idempotency-Key` per screen visit, kept across Try again)
- Quick choices from `HAND_BACK_REASONS` (config list of i18n keys, one place to change):
  "Can't make it in time", "Vehicle or tool problem", "Something else". "Something else" needs a
  note; the others send the choice's text, plus ": note" when a note is typed. Text through `t()`
- States from the design: Empty (send pressed with no choice: "No reason selected" card, send
  stays off), Loading (sending), Error (5xx: "Couldn't give the job back. No change was
  confirmed." + Try again, same key), Offline (no connection: card + Check connection; hand-back
  is never queued offline, it needs the server's yes), Long content (a long note wraps in full)
- 204 → back to the tech's home with note "Job given back. The office can send it again." 404 or
  409 → read the job again (it moved or is no longer yours)

## Decisions (autopilot, small and reversible)

- **Before arriving** = `accepted` or `on_the_way`. At `arrived` the tech closes as "Customer
  canceled" instead (F4)
- **Unassigned** = status `new` with no tech; board and calendar already show it there, no change
- **Words**: the design says "Cancel job" / "Why was the job canceled?". A hand-back does not
  cancel the job, so the screen says "Give job back" / "Why are you giving this job back?" /
  "{business} sees your reason. The job goes back to Unassigned." Keeps "Keep the job" and the
  states' layout. Words live in `en.ts`, so Edan can change them in one place
- **Reason storage**: own append-only table, not a column on `jobs`, so many hand-backs of one job
  keep their history (a job can be given back, sent again, taken and given back again)
- **Own category** rather than reusing `job_not_taken`: that category's sweep skips a job once
  alerted, so reusing it would silence the later "not taken in X minutes" alert
- No money, no ledger line, no GPS point (not a field status)

## Out of scope

- Showing the reason on an owner screen (job card, timeline): no approved owner design yet. The
  reason is stored, audited, and readable with `job.view_all` for that later item
- Hand-back after arriving, the owner taking a job back (B109), owner cancel after accept (B108)
- Customer email or text on a hand-back (the customer still expects someone)
- A limit on how often a tech may give jobs back

## Touches

`packages/shared/src/contract/dispatch.ts`, `packages/shared/src/contract/messaging.ts`
(`notificationAudience`), `apps/api/src/modules/dispatch`, `apps/api/src/modules/messaging`
(category list only), `supabase/migrations` (new), `supabase/tests/hand_back.sql` (new),
`apps/mobile/src/features/tech-job`, `apps/mobile/src/app/hand-back` (new route),
`apps/mobile/src/i18n`, `agent-os/product/glossary.md`. Tables: `dispatch.hand_backs` (new),
`dispatch.job_offers` (answer check), `jobs.jobs` (status, tech_id via `jobs.take_back`),
`messaging.notifications` (category check, offer unique index). Functions:
`dispatch.hand_back`, `jobs.take_back`, `messaging.notify_hand_back` (new);
`dispatch.send_offers`, `dispatch.accept_offer`, `messaging.notify_offers`,
`messaging.is_category` (replaced)
