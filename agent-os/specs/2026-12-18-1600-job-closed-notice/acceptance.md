# Acceptance: Job closed notice, amount for money rights only (B218)

Sources: `reference/product-spec.md` F17 ("Owner: job closed (with amount)", quiet hours only
urgent, in-app center), 6 Flows (owner "close (notified with amount)"), 8.6 matrix (money =
"Balances and settlements"); `reference/v0-acceptance.md` F17 and Security; Edan's answer on
#294 (2026-12-18). Database lines become pgTAP in `supabase/tests/job_closed_notice.sql`, API
lines vitest, app lines `inbox.test.ts`.

## Database

- [x] Given a tech who closes their job done, when the close answers closed, then each `job.view_all` holder of the business gets one `job_closed` for that job, and the tech gets none
- [x] Given an owner who closes a job done themselves, when it closes, then the owner gets no `job_closed` and the other `job.view_all` holder gets one
- [x] Given a job closed as customer canceled, when it closes, then no `job_closed` is written
- [x] Given a close refused as illegal, when it answers, then no `job_closed` is written
- [x] Given an owner who turned `job_closed` off in that business, when a tech closes a job done, then the close succeeds and the owner gets no notification
- [x] Given a `job_closed` that should push, when it is saved, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction
- [x] Given an owner inside quiet hours and a non-urgent job, when it closes, then the center row is written and no outbox row
- [x] Given an owner with money rights, when they read their center, then the `job_closed` row has the job's number and its amount in cents
- [x] Given a person who sees all jobs but has no money rights, when they read their center, then the `job_closed` row has the job's number and no amount
- [x] Given the job's amount changed after the close, when the owner reads the center, then the row shows the new amount
- [x] Given a deleted job, when a person with money rights reads the center, then its `job_closed` row has no number and no amount
- [x] Given a row of another category, when the center is read, then it has no number and no amount
- [x] Given `messaging.notify_job_closed` and `jobs.closed_notice_seen_by_caller`, when their grants are checked, then no role can run them

## API

- [x] Given `job_closed` rows from the database, when the list is asked, then each item answers `jobNumber` and `amountCents` as the database gave them, and matches the contract
- [x] Given a done close answered closed, when the use case runs, then it asks the outbox to deliver once (5 rows); a repeat, a customer-canceled close and a refused close do not

## App

- [x] Given a `job_closed` row with a number and an amount, when the inbox builds rows, then the title is "Job #1042 closed · $185.00"
- [x] Given a `job_closed` row with a number and no amount, when the inbox builds rows, then the title is "Job #1042 closed"
- [x] Given a `job_closed` row with no number, when the inbox builds rows, then the title is "Job closed"

## Permissions

- [x] Given owners of business A and B, when a tech of A closes a job done, then only A's `job.view_all` holders get `job_closed`
- [x] Given owners of business A and B, when a tech of A closes a job done, then B's owner reads none in their center
- [x] Given a tech of the business, when they read their center after a close, then they have no `job_closed` row
- [x] Given a person whose money right was taken away after the close, when they read the center, then the row has no amount

## Out of scope

- Customer-canceled close notice, push text (B73), owner cancel "Job no longer available": see `shape.md`
