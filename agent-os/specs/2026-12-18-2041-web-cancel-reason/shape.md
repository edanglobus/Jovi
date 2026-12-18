# Shape: Web cancel reason step (B227)

Owner web (ADR 0016). B220 built the phone cancel (Job actions, then the reason prompt) and left
the web out until Edan answered issue #327. Edan (2026-12-18): 1) reuse the phone reason prompt
as a web dialog, 2) the tech's canceled job view comes later (B244), 3) no cancel email to the
customer. B255 left the drawer's **Cancel job** button to this item. The approved web frame is
`design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-cancel-job-reason.png`
(`212:10356`, approved 2026-12-18).

Sources: product-spec F1 ("cancel needs a reason and notifies the tech"), 8.6 (Cancel job: owner
yes, tech no); v0-acceptance (legal status order, a canceled close moves no money); Edan's #327
answer; the B108, B219 and B220 specs.

## API: no change

Reuses `cancelJob` (`POST /v1/jobs/{jobId}/cancel`, access `job.cancel`, body
`{ businessId, reason }`, reason trimmed 1 to 300, answer `{ job, techNotified }`, errors 400,
403, 404, 409 `illegal_status_change`). The API decides what may be canceled and who is told; the
web only shows the button by `job.cancel` for display. No contract, route, table or migration.

## Web

- `features/jobs/cancel.ts` (plain logic): when the button shows, the dialog start, the reason
  text, the "is on this job" line, the call input, and what each answer means
- `features/jobs/hooks/use-cancel.ts`: one call at a time, reads `["jobs"]` again after an answer
- `features/jobs/components/CancelDialog.tsx`: draws the design with the shared `Dialog`
- `JobDrawer.tsx` footer: Cancel job beside Choose a tech (design); `jobs-page.tsx` passes the view
- `features/auth` door: export the signed-in user id, so the dialog does not tell the owner they
  get a notice for a job they hold themselves (B108: no notification then)
- `i18n/en.ts`: `jobs.cancel.*` words

## Decisions (small, reversible; recorded here)

- **Reasons follow the web frame**, not the phone list: Customer canceled (picked first),
  Customer found someone else, Made by mistake, Other. The frame's note says "same reasons as the
  phone prompt" but its picture shows these; the picture is the approved web screen. Words live
  in `en.ts`, so a change is one line
- **Other** opens a short text field (at most 300 characters, the API's limit). The reason sent is
  the trimmed text. Cancel job is off while Other is picked and the text is blank (F1: a cancel
  needs a reason)
- The three fixed choices send their words as the reason; the web frame has no note field
- The line under the title: "{tech} is on this job and gets a notice with the reason. No money
  moves. The customer gets no message." only when the job is taken (accepted, on the way,
  arrived) by someone other than the signed-in person; else "No money moves. The customer gets no
  message." Techs with an open offer are told by B219, but the frame says nothing of them, so
  neither do we
- After a cancel the dialog closes, the drawer stays on the job (now Canceled) and a banner reads
  "Job canceled. {tech} was told." or "Job canceled."
- Failure words reuse the phone's meaning (no web error frame): already done, can't cancel in
  this business, no longer available, "Couldn't cancel the job" with Try again
- Buttons: Keep job first (the safe choice, design), then Cancel job in the danger tint
