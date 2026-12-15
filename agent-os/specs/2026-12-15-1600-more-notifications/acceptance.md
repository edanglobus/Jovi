# Acceptance: Owner hears when a job is taken (B72)

Sources: `reference/product-spec.md` F17 ("Owner: job taken"; quiet hours only urgent;
in-app notification center), 6 Flows (owner: "new job ... send, notified on accept"),
`reference/v0-acceptance.md` F17 ("Turning a category off stops it at once"; "Every notification
sent also shows in the notification center; tapping it opens the job") and Security ("A user of
business A never gets a row of business B"); backlog B72 (from B21). Database lines become pgTAP
in `supabase/tests/job_taken.sql`; API lines vitest in
`apps/api/src/modules/dispatch/adapters/http/dispatch.routes.db.test.ts` and
`application/offers.test.ts`.

## Database

- [ ] Given a job offered to two techs, when one accepts, then the owner gets one `job_taken` notification for that job, and neither tech gets one
- [ ] Given two people with `job.assign` in the business, when a tech accepts, then each gets one `job_taken` notification
- [ ] Given a tech who also holds `job.assign`, when they accept an offer, then they get no `job_taken` for their own accept and the owner gets one
- [ ] Given an accepted job, when the same tech accepts again, then no second `job_taken` is written
- [ ] Given an offer another tech already won, when a tech accepts, then the answer is taken and no `job_taken` is written
- [ ] Given an owner who turned `job_taken` off in that business, when a tech accepts, then the accept succeeds and the owner gets no notification; turned on again, the next accept notifies
- [ ] Given a `job_taken` that should push, when it is saved, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction
- [ ] Given an owner inside quiet hours and a non-urgent job, when a tech accepts, then the center row is written and no outbox row; for an urgent job, the outbox row is written
- [ ] Given a job the owner assigned straight to a tech, when it is assigned, then no `job_taken` is written
- [ ] Given a job handed back and accepted by another tech, when they accept, then the owner gets a new `job_taken`
- [ ] Given `messaging.notify_job_taken`, when its grants are checked, then no role can run it

## API

- [ ] Given a tech who accepts an offer, when the route answers 200, then the owner got one push with the job id and category `job_taken`, and the answer is the same as before
- [ ] Given the push adapter fails, when a tech accepts, then the accept still answers 200 and the failure is logged
- [ ] Given an accept answered accepted, when the use case runs, then it asks the outbox to deliver once; taken and not found do not

## Permissions

- [ ] Given owners of business A and B, when a tech of A accepts, then only A's `job.assign` holders get `job_taken` and B's owner reads none in their center
- [ ] Given a tech of the business, when they read their center after another tech's accept, then they have no `job_taken` row

## Out of scope

- Job closed with amount, cancel on my job, week closed, stuck job, evening summary: see `shape.md`
