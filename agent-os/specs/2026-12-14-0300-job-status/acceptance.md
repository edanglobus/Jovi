# Acceptance: Job statuses (B14)

Sources: `reference/v0-acceptance.md` F3 ("Statuses move only in legal order (accepted, on the
way, arrived, done, or canceled). An illegal jump is rejected by the server"; "Every change is
recorded with time, user and location (if allowed)"; "A job 'on the way' for more than 60 minutes
is marked stuck"), `reference/product-spec.md` F3 (On the way, Arrived, Done; each change goes to
`job_events` with time and the GPS point of that moment; no continuous tracking), 8.6 (the tech
moves their own job; the owner sees every job). Database lines become pgTAP in
`supabase/tests/job_status.sql`; API lines become vitest in `apps/api/src/modules/jobs/`.

## Database

- [x] Given an accepted job of the tech, when they move it to on the way and then arrived, then each move is saved
- [x] Given a job, when it jumps out of order (accepted to arrived, new to done, on the way back to accepted, done or canceled to anything), then the database rejects it with 23514 and the status function answers illegal
- [x] Given done, canceled or any status but on the way and arrived, when the tech sends it to the status function, then the database rejects it
- [x] Given a job in any open status, when it is canceled, then the move is allowed
- [x] Given a job, when it is created, offered, accepted and moved, then each change has one event row with old and new status, user and time
- [x] Given a move with a GPS point, when it is saved, then its event row has that point; a move without one has none
- [x] Given the job's own status again, when the tech sends it, then the job comes back and no event is added
- [x] Given a job given to another tech, when a tech moves it, then the answer is not found
- [x] Given the owner and a job given to a tech, when the owner moves it, then the move is saved with the owner as its user
- [x] Given a disabled tech, when they move their job, then the database rejects it
- [x] Given a job of another business, when the tech names it under their own business, then the answer is not found
- [x] Given a job on the way for 61 minutes, when it is read, then it is stuck; on the way for 59 minutes, or arrived, it is not
- [x] Given an event row, when anyone updates or deletes it, then the database rejects it
- [x] Given a person's events with a point, when their points are erased, then each of their points is cleared, every event stays and other people's points stay
- [x] Given events, when a tech reads the table, then they see none; the owner sees the business's events, except those of a deleted job
- [x] Given the events table, when its audit is checked, then every column is listed and only the point is personal
- [x] Given the jobs table, when its audit is checked, then the new status time column is listed
- [x] Given the status function, when its grants are checked, then only the API role runs it

## API

- [x] Given a tech with an accepted job, when they post status on_the_way with a location, then they get 200 with the job on the way
- [x] Given an illegal jump, when the tech posts status, then the answer is 409 `illegal_status_change`
- [x] Given a status other than on_the_way or arrived, or a bad location, when posted, then the answer is 400
- [x] Given a caller without `job.update_status`, when they post status, then the answer is 403
- [x] Given the owner on a tech's job, when they post status, then they get 200 (8.6: the owner moves statuses too)
- [x] Given a business the caller is not in, or another tech's job, when they post status, then the answer is 404
- [x] Given any route that answers a job, when it answers, then the job has `stuck`
