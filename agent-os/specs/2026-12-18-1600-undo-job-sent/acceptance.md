# Acceptance: Undo on the "Job sent" toast (B233)

Source: Edan #219 (2026-12-18), design `owner-companion-new-job` Today / Job sent (Undo on the
toast), B79 and B109 specs. Lines test the database (pgTAP), the API (route tests) and the app
logic (`features/new-job/*.test.ts`).

## Database: dispatch.pull_back_job

- [ ] Given an offered job with open offers to Ann and Dan, when the owner pulls it back, then the job is new with no tech and both offers answer taken
- [ ] Given an offered job where Tia had declined, when the owner pulls it back, then Tia's offer still answers declined
- [ ] Given a pulled-back job, when the owner sends it to everyone again, then Ann and Dan get open offers again
- [ ] Given a pulled-back job, when Ann accepts her old offer, then she is told it was taken and the job stays new
- [ ] Given an offered job, when the owner pulls it back, then a status event offered -> new with the owner as user is written and no notification is made
- [ ] Given a job Ann accepted, when the owner pulls it back, then the job is new with no tech and Ann gets job_changed (as take back)
- [ ] Given a new job with no tech, when the owner pulls it back, then it answers unchanged and nothing is written
- [ ] Given an arrived, done or canceled job, when the owner pulls it back, then it answers illegal and nothing changes
- [ ] Given a job of another business, or no such job, when the owner pulls it back, then it answers not_found
- [ ] Given a tech or office staff without job.assign, when they pull a job back, then it is refused (insufficient_privilege)
- [ ] Given the move offered -> new outside jobs.take_back, when it is tried as the database owner, then it is refused

## API: POST /v1/jobs/{jobId}/pull-back

- [ ] Given an owner and an offered job, when they send pullBackJob, then 200 answers the job new with no tech and techNotified false
- [ ] Given a job a tech took, when it is pulled back, then 200 with techNotified true and the job_changed push is delivered now
- [ ] Given a person without job.assign, when they send pullBackJob, then 403
- [ ] Given a businessId that is not a UUID, when sent, then 400 validation_failed
- [ ] Given no such job, when sent, then 404 not_found
- [ ] Given an arrived, done or canceled job, when sent, then 409 illegal_status_change

## App: Undo on the toast

- [ ] Given offers went out for a job, when Today shows the toast, then it reads "Job sent · Offered to 3 · waiting" with Undo
- [ ] Given the toast, when the owner taps Undo, then `pullBackJob` is sent once for that job and business
- [ ] Given Undo is on its way, when the owner taps Undo again, then nothing more is sent
- [ ] Given `pullBackJob` answers 200, when it lands, then the toast goes away and the board is read again
- [ ] Given `pullBackJob` fails offline, when it lands, then the toast reads "No connection. Try again." without Undo
- [ ] Given `pullBackJob` answers 409, when it lands, then the toast shows the API's error words without Undo
- [ ] Given the 4 s pass while Undo is on its way, when the answer lands, then the toast was still shown until then

## Permissions

- [ ] Given a person in businesses A and B, when they pull back a job of A naming B, where they assign, then 404 and the job is unchanged
- [ ] Given a tech with only job.accept, when they send pullBackJob, then 403 (covered above)

## Out of scope

- A toast and Undo after Assign directly or I'll take it: no approved design (needs Edan)
- Undo on the web New job drawer (B156)
- Telling techs their open offer was pulled back
