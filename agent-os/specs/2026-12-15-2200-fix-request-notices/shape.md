# Shape: Fix request notices (B197)

## Scope

Follow-up of B69 (`../2026-12-15-1025-ask-amount-fix`, Out of scope: "a notification to the owner
when a tech asks, and to the tech when it is answered"). Product spec 8.6: a tech "asks for a fix"
of a closed job's amount; the ask has to reach the person who can fix it, and the tech has to learn
that it was fixed. F17: in-app center, categories the user can turn off, quiet hours.

Two new categories, same pattern as `job_handed_back` (B115): a database door called inside the
change's transaction, the push as a `NotificationSaved` outbox row that `messaging.pushSaved`
already sends.

| Category        | Audience | When                                                 | Who gets it                                                                         |
| --------------- | -------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `fix_requested` | owner    | `ledger.ask_fix` writes a new open ask               | each `job.change_amount_after_close` holder of the business, except the asking tech |
| `fix_answered`  | tech     | a correction entry answers an open ask (B69 trigger) | the tech whose ask was answered                                                     |

Recipients of `fix_requested` use the same key as B69's `ownerName` ("Send to <owner>"): the
people who can correct the amount (8.6 "Edit amount after close": owner yes).

## Database (one new migration, `20261215230500_fix_request_notices.sql` or later)

- `messaging.is_category` replaced (`create or replace`, copy of `20261215102500_hand_back.sql`)
  with `fix_requested` and `fix_answered` added
- `messaging.notify_fix_requested(business uuid, job uuid, tech uuid) returns integer`: copy of
  `notify_hand_back` with key `job.change_amount_after_close` and category `fix_requested`
- `messaging.notify_fix_answered(business uuid, job uuid, tech uuid) returns integer`: one
  `messaging.record(..., 'fix_answered', job)` for the tech, then `messaging.queue_pushes`
- Both honor the category setting (`messaging.record`) and quiet hours (`queue_pushes`, unchanged).
  Not security definer, granted to no one (checked in the new pgTAP file, like `job_taken.sql`)
- `ledger.ask_fix` replaced (copy whole from `20261215103400_fix_requests.sql`): after a new row
  is saved (`outcome = asked`), `perform messaging.notify_fix_requested(business, job, auth.uid())`.
  `fix_already_asked`, `not_found`, `illegal` notify no one
- `ledger.answer_fix_requests()` replaced: for each ask it actually answers (`update ... returning
tech_id`), `messaging.notify_fix_answered(...)`. A correction writes one entry per party, but
  only the tech's entry matches an ask (`tech_id = new.tech_id`), and an ask answered once is not
  open any more, so one ask gives one notice. `jobs.correct_amount` is not changed

## API

- `apps/api/src/modules/ledger`: `askFix` takes `outbox` (`Pick<OutboxDeliverer, "deliverDue">`)
  and calls `outbox.deliverDue(REQUEST_DELIVER_MAX)` after an `asked` answer, like `handBackJob`;
  `createLedgerModule` gets `outbox`, wired in `apps/api/src/app.ts`. Route answer unchanged
- `correctJobAmount` (jobs module) is **not** changed: the tech's `fix_answered` push goes with
  the outbox timer (about 10 s). PR #338 is open in `apps/api/src/modules/jobs`
- `packages/shared/src/contract/messaging.ts`: `notificationAudience` gains
  `fix_requested: "owner"` and `fix_answered: "tech"` (after `job_handed_back` and after
  `week_closed`). The category enum in `openapi.yaml` grows (`pnpm contract`). No new route

## Phone (`apps/mobile/src/features/notifications`)

- i18n: `notifications.category.fix_requested` "Fix requested", `notifications.category.fix_answered`
  "Fix answered". Settings list them by audience (already generic)
- Tap: `fix_requested` is an owner category, so it opens Today (as every owner category now; no
  owner phone screen for asks, B69). `fix_answered` opens the job's line,
  `/question-line/[jobId]` with `businessId` (the tech job screen serves only active jobs; the line
  shows the new amount and lets the tech ask again)

## Decisions (autopilot, small and reversible)

- Own categories, not `job_changed` / `job_closed`: they mean other things and have their own
  switches
- Both can be turned off and are on by default (F17: the user picks categories; only offers are
  locked)
- The row title follows B141: owner rows show the job type; a tech row of a closed job has no job
  title (`jobs.title_seen_by_caller`), so it shows the category words only
