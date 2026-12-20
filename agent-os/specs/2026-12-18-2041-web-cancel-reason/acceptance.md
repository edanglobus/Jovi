# Acceptance: Web cancel reason step (B227)

Each line becomes one test with the same words. Tests are written before code.

Sources: Edan's #327 answer (reuse the phone reason prompt as a web dialog, no cancel email to the
customer); the approved frame `jobs-cancel-job-reason.png` (`212:10356`); product-spec F1 ("cancel
needs a reason and notifies the tech"), 8.6 (Cancel job: owner yes, tech no); v0-acceptance (a
canceled close moves no money); B108 route `cancelJob` and B220 answer meanings. Tests:
`apps/web/src/features/jobs/cancel.test.ts` (logic), `pages/jobs-page.dom.test.tsx` (drawer and
dialog).

## Button

- [ ] Given a new, offered, accepted, on the way or arrived job and `job.cancel`, when the drawer shows, then its footer has Cancel job
- [ ] Given a done or canceled job, when the drawer shows, then its footer has no Cancel job
- [ ] Given no `job.cancel` in that business, when the drawer shows, then its footer has no Cancel job
- [ ] Given a new or offered job with `job.assign` and `job.cancel`, when the drawer shows, then the footer has Cancel job then Choose a tech

## Dialog

- [ ] Given Cancel job is pressed, when the dialog opens, then it reads "Cancel this job?", Customer canceled is picked and the Other text is empty
- [ ] Given the dialog, when it shows, then the choices are Customer canceled, Customer found someone else, Made by mistake and Other, and the buttons are Keep job then Cancel job
- [ ] Given a job taken by Dani (accepted, on the way or arrived) and a signed-in owner who is not Dani, when the dialog opens, then it reads "Dani is on this job and gets a notice with the reason. No money moves. The customer gets no message."
- [ ] Given a new or offered job, or a job held by the signed-in owner, when the dialog opens, then it reads "No money moves. The customer gets no message." and names no tech
- [ ] Given Other is picked, when the dialog shows, then a text field "Type a short reason" shows and takes at most 300 characters
- [ ] Given Other is picked and its text is empty or only spaces, when the dialog shows, then Cancel job is off

## Reason sent

- [ ] Given Customer canceled, Customer found someone else or Made by mistake is picked, when the call is built, then the reason is that choice's words
- [ ] Given Other with text that has spaces around it, when the call is built, then the reason is the trimmed text
- [ ] Given business A's jobs page, when the owner cancels a job, then `cancelJob` is sent with A's `businessId`, the job's id and the reason, and nothing else

## Answers

- [ ] Given the API answers 200 with `techNotified` true, when the cancel ends, then the dialog closes, the jobs list and detail read again and the drawer banner says "Job canceled. Dani was told."
- [ ] Given the API answers 200 with `techNotified` false, when the cancel ends, then the dialog closes, the jobs read again and the banner says "Job canceled."
- [ ] Given 409 `illegal_status_change`, when the cancel ends, then the dialog says "This job is already done, so it can't be canceled." and the jobs read again
- [ ] Given 404 `not_found`, when the cancel ends, then the dialog closes, the jobs read again and the drawer says "This job is no longer available."
- [ ] Given no answer or any other failure, when the cancel ends, then the dialog says "Couldn't cancel the job" with Try again, and Try again sends the same call
- [ ] Given a cancel being sent, when Cancel job is pressed again, then no second call is sent and the button is off
- [ ] Given the dialog, when Keep job or Escape is pressed, then it closes and nothing is sent

## Permissions

- [ ] Given the API refuses (403 `permission_denied`), when the cancel ends, then the dialog says "You can't cancel jobs in this business." and the jobs read again
- [ ] Given the web, when Cancel job is shown or hidden, then it follows `job.cancel` for display only; the API checks `job.cancel` and `job.view_all` on every call (B108 route tests: tech refused, business B gets not found)
- [ ] Given a cancel's reason, when it is sent or fails, then it is not logged and the dialog opens empty again next time

## Out of scope

- Telling the customer on cancel: Edan's #327 answer is no cancel email. No customer words beyond "The customer gets no message."
- The tech's canceled job view with the reason (B244)
- Any API, contract or database change: `cancelJob` is reused as is
- Saying in the dialog that techs with an open offer are told (B219 tells them; the frame doesn't say it)
- Cancel from the jobs table row, the calendar or the dispatch page; the phone prompt (B220, unchanged)
- Keeping a cancel to send later when offline
