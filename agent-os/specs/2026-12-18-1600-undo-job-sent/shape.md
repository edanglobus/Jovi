# Shape: Undo on the "Job sent" toast (B233)

## Scope

The "Job sent · Offered to 3 · waiting" toast on Today (B79) gets its designed **Undo**. Undo
pulls the job back: the open offers are pulled back (or, if a tech already took it in those
seconds, the assignment is taken back) and the job returns to Unassigned. No cancel, no reason.

Sources: Edan's answer on #219 (2026-12-18): "Add Undo on the 'Job sent' toast. Undo pulls the
offers or assignment back and the job returns to Unassigned, with no cancel and no reason
needed." Design (approved 2026-12-13): `design/mobile/owner-companion-new-job/`
`new-job-today-job-sent.png` (toast with check, text and **Undo** on the right). B79 spec
`../2026-12-15-0549-who-gets-it/` (toast after offers, 4 s). Take back B109
`../2026-12-15-1947-take-back-job/` (assignment back to Unassigned, old tech told).

## Route (contract first)

`POST /v1/jobs/{jobId}/pull-back` (`pullBackJob`, tag dispatch, access `job.assign`)

- Body `{ businessId }`
- 200 `{ job, techNotified }`: the job, now `new` with no tech. `techNotified` true when a tech
  who had already taken it got `job_changed` (as take back)
- 400 `validation_failed`: businessId or jobId not a UUID
- 403 `permission_denied`: no `job.assign` in the business (assertCan)
- 404 `not_found`: caller not in the business, or no such job
- 409 `illegal_status_change`: the job is arrived, done or canceled

Retry safe: a job already new with no tech answers 200 as it is (`techNotified` false).

## Database

New migration, function `dispatch.pull_back_job(business, job)` (definer, `job.assign`,
granted to `jovi_api` only). Lock order as every dispatch change: job row (`dispatch_view`) ->
job (`jobs.take_back`) -> offers.

- `offered`: the job goes back to `new` through the `jobs.take_back` door (tech null, from
  `offered`); every open offer answers `taken` (not `canceled`): the tech's offer shows as gone,
  and a later send offers the job to them again (send_offers reopens `taken`). No one is told:
  no tech holds the job
- `accepted` / `on_the_way`: same as `dispatch.take_back_job` to Unassigned (old tech told)
- `new` with no tech: unchanged
- else: illegal

`jobs.check_status_move` and `jobs.take_back` are replaced: `offered -> new` becomes legal
inside `jobs.take_back` only (the same `jobs.taking_back` flag), and `jobs.take_back` matches
the tech with `is not distinct from` so a job with no tech can be pulled back. Existing callers
always pass the holder, so they are unchanged.

## App

- The toast keeps the job and business it was shown for. **Undo** (designed, right side) calls
  `pullBackJob` once. While it is on its way the toast stays and Undo can't be tapped again
- 200: the toast goes away and the board is read again (the job shows under Unassigned)
- Failure: the toast shows the API's words through `errorMessage` (offline: "No connection. Try
  again."), with no Undo, for the usual 4 s. No new screen
- Undo text through `t()`; logic in `sent-toast.ts` / plain TS, tested with vitest

## Decisions (autopilot, small and reversible)

- Offers pulled back answer `taken`, so a resend reaches the same techs
- Techs whose open offer was pulled back are not notified (their offer just shows as gone)
- If a tech accepted in the seconds before Undo, Undo takes the job back from them as take back
  does (they get `job_changed`). This is the "or assignment" part of Edan's answer
- No toast after Assign directly or I'll take it (B79 unchanged): no approved design shows one

## Out of scope

- A "Job sent" toast (and Undo) after Assign directly or I'll take it: no design (needs Edan)
- Undo on the web New job drawer (B156)
- Telling techs their open offer was pulled back
