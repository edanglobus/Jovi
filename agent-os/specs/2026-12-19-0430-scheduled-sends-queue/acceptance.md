# Acceptance: scheduled sends move onto the work queue (B201)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B201; product spec 8 ("job queue for scheduled sends: review request, stuck
alerts"), F3 and v0-acceptance ("on the way for more than 60 minutes is marked stuck"), F6
(review request 2-24 h after close), F17 (owner category "stuck job"); B127 and B172 specs;
ADR 0018. pgTAP lines go in `supabase/tests/scheduled_sends_queue.sql`.

## Review request on the queue (pgTAP)

- [ ] Given an arrived job, when it is closed done, then one review_requests row is written with queued_at set, and one waiting platform.queue row of the job's business with kind 'messaging.review_request', payload {jobId}, run_at the close time plus 2 hours and no requester
- [ ] Given a job, when it is closed as customer canceled, then no review_requests row and no queue row is written
- [ ] Given a job whose review request is already planned, when messaging.plan_review_request runs again, then no second queue row is written
- [ ] Given a review_requests row never queued and closed 3 hours ago, when the migration runs, then it gets one queue item due now and queued_at is set
- [ ] Given a review_requests row never queued and closed 1 hour ago, when the migration runs, then it gets one queue item due at the close time plus 2 hours
- [ ] Given a review_requests row never queued and closed more than 24 hours ago, when the migration runs, then no queue item is written and the row stays as it was
- [ ] Given a waiting ReviewRequestDue outbox row, when the migration runs, then it becomes one 'messaging.review_request' queue item due now and the outbox row is gone
- [ ] Given the migrations ran, when cron.job is read, then there is no 'queue-review-requests' job, messaging.sweep_review_requests does not exist, and messaging.review_requests has no review_requests_due index

## Review request handler (API, with fakes)

- [ ] Given a 'messaging.review_request' item for a done job of "Lock Pros" with Place ID "ChIJabc-123_x", when the worker runs it, then one email goes with subject "How did Lock Pros do?", the review link, the B125 footer and idempotencyKey "review-request-<jobId>-<address digest>", and the item is done
- [ ] Given a skip (no_email, suppressed, no_place_id, no_address, not_found, too_late), when the worker runs the item, then nothing is sent and the item is done
- [ ] Given the email provider answers unavailable, when the worker runs the item, then the handler throws so the queue retries
- [ ] Given the database fails while reading the facts, when the worker runs the item, then the handler throws so the queue retries
- [ ] Given the email provider answers rejected or not_allowed, when the worker runs the item, then the handler does not throw, and the error is logged and reported
- [ ] Given any send or skip, when the log lines are read, then they have jobId and the reason, and never the address, a name, the Place ID, the subject or the text
- [ ] Given a real close 2 hours and 1 minute back, when the queue worker runs, then the review request email reaches the email fake (DB test)

## Stuck job alert (pgTAP)

- [ ] Given a taken job, when it moves on the way, then one waiting queue row of the job's business with kind 'messaging.stuck_job_alert', payload {jobId}, run_at 60 minutes after the status change and no requester is written
- [ ] Given a job on the way for 61 minutes, when messaging.alert_stuck_job runs, then each job.assign holder gets one job_stuck notification for the job, and one NotificationSaved outbox row is written for each that pushes now
- [ ] Given a job on the way for 59 minutes, when messaging.alert_stuck_job runs, then it answers skipped not_stuck and nothing is written
- [ ] Given a job that moved on from on the way (arrived, done, canceled) or was deleted, when messaging.alert_stuck_job runs, then it answers skipped not_stuck and nothing is written
- [ ] Given a holder who turned the job_stuck category off, when messaging.alert_stuck_job runs, then that holder gets no notification and the others do
- [ ] Given a holder in quiet hours, when messaging.alert_stuck_job runs, then the center row is saved and no NotificationSaved outbox row is written for it
- [ ] Given messaging.alert_stuck_job already ran for a job, when it runs again, then no second notification and no second outbox row is written
- [ ] Given a job moved on the way before this migration, when the migration runs, then no stuck item is written for it
- [ ] Given a job on the way whose stuck item waits, when it goes back to taken and on the way again, then exactly one waiting item is left, with run_at 60 minutes after the second move

## Stuck job alert handler (API, with fakes)

- [ ] Given a 'messaging.stuck_job_alert' item, when the worker runs it, then messaging.alert_stuck_job is called with the item's business and jobId and the item is done
- [ ] Given the database fails, when the worker runs the item, then the handler throws so the queue retries
- [ ] Given any alert or skip, when the log lines are read, then they have jobId, the outcome and the count, and never a name or a person's id

## Wiring

- [ ] Given the app is built, when the queue worker's handlers are listed, then 'messaging.review_request' and 'messaging.stuck_job_alert' each have one handler
- [ ] Given the outbox listeners, when they are listed, then nothing subscribes to ReviewRequestDue

## Permissions

- [ ] Given a 'messaging.stuck_job_alert' item of business A naming a job of business B, when messaging.alert_stuck_job runs, then it answers skipped not_stuck and no one is notified
- [ ] Given a tech of the business without job.assign, when a job is stuck, then the tech gets no job_stuck notification
- [ ] Given a 'messaging.review_request' item of business A naming a job of business B, when the worker runs it, then nothing is sent (not_found)
- [ ] Given roles authenticated, anon and jovi_api, when they call platform.enqueue with kind 'messaging.review_request' or 'messaging.stuck_job_alert', then it is refused with 42501 (no queue_kinds row)
- [ ] Given roles authenticated, anon, service_role and jovi_api, when they call messaging.plan_review_request, messaging.plan_stuck_alert, jobs.plan_stuck_alert or jobs.stuck_since, then they are refused
- [ ] Given roles authenticated, anon and service_role, when they call messaging.alert_stuck_job, then they are refused; only jovi_api may call it

## Replaced B127 lines

These B127 lines (`supabase/tests/review_request_email.sql`, `review-request.test.ts`,
`review-request.repo.db.test.ts`) test the sweep this spec removes. They are replaced by the
lines above, not weakened: the sweep window lines (2 h 1 min, 1 h 59 min, older than 24 h, safe
to repeat, 200 a run), the `queue-review-requests` cron line, the "close plans a row not yet
queued" line, and the sweep in the roles line. Every ReviewRequestDue delivery line becomes the
same line for the queue item.

## Out of scope

- **Evening summary** (F17 owner category): the product docs name it but not its time of day
  (business time zone? which hour?), who gets it, or what it holds (jobs done, money in, open or
  stuck jobs). Product question for Edan (`needs-edan`); build it on the queue once answered
- WhatsApp after 60 s (V1), week closed notice (needs a ledger door), offer alert and job
  reminder sweeps (stay on pg_cron, B93)
- A second stuck alert when a job goes on the way again; a push text for job_stuck (B73)
- Stuck alerts for jobs already on the way before the migration; review requests for rows
  closed more than 24 hours ago (they were never sendable)
- Quiet hours rules beyond `messaging.record`; a screen to re-run parked items
