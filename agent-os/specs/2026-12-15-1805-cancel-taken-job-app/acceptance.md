# Acceptance: Owner cancels a job from Today on the phone (B220)

Sources: backlog B220; B108 spec `../2026-12-15-1700-cancel-taken-job/` (Out of scope "A
screen"); B66 spec `../2026-12-14-1420-owner-cancel-job/`; `reference/product-spec.md` F1
("cancel needs a reason and notifies the tech"), F7 (Today board), 8.6 (Cancel job: owner yes,
tech no); `reference/v0-acceptance.md` (legal status order, cancel in the audit log). Designs:
`design/mobile/owner-companion-today-and-dispatch` (Job actions / Menu) and
`states-today-and-dispatch`, `design/mobile/job-flow` (Cancel job / Reason prompt) and
`states-job-flow`. Lines are vitest in `apps/mobile/src/features/board/` (`cancel.test.ts`).

## Job actions (Today)

- [ ] Given an In progress or a Later today job, when the owner taps it, then Job actions opens with "{job type} · {tech}" and its status
- [ ] Given a Needs you card or a Closed today row, when the owner taps it, then no Job actions opens
- [ ] Given `job.cancel` in that business, when Job actions opens, then it shows Cancel job with "Closes the job. No money moves."
- [ ] Given no `job.cancel` in that business, when Job actions opens, then it has no Cancel job

## Reason

- [ ] Given the owner presses Cancel job, when the reason sheet opens, then Customer canceled is picked and the note is empty
- [ ] Given a picked choice and no note (or only spaces), when the body is built, then the reason is the choice's words
- [ ] Given a picked choice and a note with spaces around it, when the body is built, then the reason is "{choice}: {note}" with the note trimmed
- [ ] Given a note of 250 characters (the most the field takes), when the body is built, then the reason is at most 300 characters
- [ ] Given business A's board, when the owner cancels a job there, then the call has A's `businessId`, the job's id and the reason
- [ ] Given a job taken by another person, when the reason sheet opens, then it says "{tech} is told the job was canceled."
- [ ] Given a job with no tech, or taken by the signed-in owner, when the reason sheet opens, then it says nothing about a tech

## Sending

- [ ] Given the API answers 200 with `techNotified` true, when the cancel ends, then the sheet closes, the board is read again and the line says "Job canceled. {tech} was told."
- [ ] Given the API answers 200 with `techNotified` false, when the cancel ends, then the sheet closes, the board is read again and the line says "Job canceled."
- [ ] Given the job was closed as done meanwhile (409 `illegal_status_change`), when the cancel ends, then the sheet says the job is already done and the board is read again
- [ ] Given the job is gone (404 `not_found`), when the cancel ends, then the sheet closes and the board is read again
- [ ] Given no network (`service_unavailable`), when the cancel ends, then the Offline card shows, nothing is kept to send later and Check connection sends the same body again
- [ ] Given any other failure, when the cancel ends, then the Error card shows "Couldn't complete cancellation" and Try again sends the same body again
- [ ] Given a cancel being sent, when Cancel this job is pressed again, then nothing more is sent
- [ ] Given the reason sheet, when the owner presses Keep the job, then it closes and nothing is sent

## Permissions

- [ ] Given the API refuses (403 `permission_denied`), when the cancel ends, then the sheet says the owner can't cancel jobs in this business and the board is read again
- [ ] Given a cancel's reason and note, when it is sent or fails, then they are not logged and not kept on the phone after the sheet closes

## Out of scope

- Web: the jobs drawer shows a Cancel job button (`design/web/jobs-and-customers`, `71:1934`)
  but no web reason step is designed. Needs a web design, or Edan's ok to reuse the phone
  reason prompt in the drawer (needs-edan #327)
- The tech's canceled job view: no design. Today the tech who opens the notification sees "This
  job is no longer yours or it was closed." (`getJobWork` answers 404 for a closed job). A view
  with the reason needs a design and an API change (needs-edan #327)
- Telling the customer on cancel (the Job actions design says "Maria gets a text"): not in the
  product spec, so not built and not promised on screen. Edan's call
- Call tech and Give to another tech (reassign) in Job actions; Needs you card actions
- Telling techs with an open offer (B219, issue #294)
- Sending a cancel later when offline
