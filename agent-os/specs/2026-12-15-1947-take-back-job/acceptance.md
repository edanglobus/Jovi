# Acceptance: Owner takes back or reassigns a taken job (B109)

Sources: backlog B109 (old tech released and notified, job to Unassigned or straight to another
tech, key `job.assign`); `reference/product-spec.md` F1 (assign: direct assign without accept,
"I'll take it"; "edit after accept notifies the tech"), F11 (Unassigned column, overlap warning),
F17 (tech: "change or cancel on my job"; quiet hours only urgent), 8.6 ("Create and assign
jobs": owner yes, tech no; tech sees own jobs only); `reference/v0-acceptance.md` F2 ("Direct
assign gives the job to the tech with no accept step"), F3 (legal order, every change recorded
with time and user), F11 (a job not taken shows under Unassigned; overlap warning); B115 spec
`../2026-12-15-1025-hand-back/` (the move back to `new`), B108 spec
`../2026-12-15-1700-cancel-taken-job/` (telling the tech). Database lines become pgTAP in
`supabase/tests/take_back_job.sql`; API lines vitest in `apps/api/src/modules/dispatch/`.

## Database

- [ ] Given an accepted and an on the way job, when the owner takes each back with no tech, then each is `new` with no tech and no `accepted_at`, and shows under Unassigned on the board
- [ ] Given a taken job, when the owner takes it back, then it has one status event from the old status to `new` by the owner
- [ ] Given an accepted job, when the owner reassigns it to another tech, then it is `accepted` with the new tech, with one event to `new` and one from `new` to `accepted`, both by the owner
- [ ] Given an accepted job, when the owner reassigns it to themselves, then it is `accepted` with the owner as its tech
- [ ] Given a job taken by offer, when the owner takes it back, then the old tech's offer answers `taken`, their accept answers taken, and the other offers stay as they were
- [ ] Given a job the owner took back to Unassigned, when the owner sends it to everyone, then the old tech gets an open offer again
- [ ] Given a taken job, when the owner takes it back, then the old tech can no longer read its work, address or customer
- [ ] Given a taken job, when the owner takes it back or reassigns it, then the old tech gets one `job_changed` notification for the job and no one else gets one
- [ ] Given a `job_changed` that should push, when the take-back saves it, then one `NotificationSaved` outbox row is written in the same transaction
- [ ] Given an old tech inside quiet hours and a non-urgent job, when the owner takes it back, then the center row is written and no outbox row; for an urgent job, the outbox row is written
- [ ] Given an old tech who turned `job_changed` off, when the owner takes their job back, then it succeeds, no notification is written and the answer says the tech was not notified
- [ ] Given an owner who holds the job themselves, when they take it back, then no notification is written
- [ ] Given a new tech with another taken job at an overlapping time, when the owner reassigns without allowing overlap, then the answer is tech busy with that job's id and nothing changed; allowing overlap reassigns it
- [ ] Given a new tech who is disabled or cannot accept, when the owner reassigns to them, then the answer is a bad tech and nothing changed
- [ ] Given a job already held by the asked tech, or already `new` when no tech is asked, when the take-back is sent, then the job comes back unchanged with no event and no notification
- [ ] Given an offered, arrived, done or canceled job, or a `new` job with a tech asked, when the owner takes it back, then the answer is illegal and nothing changed
- [ ] Given an arrived or done job, when the owner asks for the tech who already holds it, then the answer is illegal, not unchanged, and nothing changed
- [ ] Given a take-back, when it is saved, then no ledger line is written and the job has no amount
- [ ] Given a reassign, when the audit log is read, then it has the job's tech and status before and after
- [ ] Given `dispatch.take_back_job`, when its grants are checked, then only `jovi_api` can run it

## API

- [ ] Given an accepted job, when `POST /v1/jobs/{jobId}/take-back` is sent with no `techId`, then the answer is 200 with the `new` job and `techNotified` true, and the old tech got one push with the job id and category `job_changed`
- [ ] Given an accepted job, when it is sent with another tech's `techId`, then the answer is 200 with the job `accepted` by that tech
- [ ] Given a take-back answered with the tech notified, when the use case runs, then it asks the outbox to deliver once; unchanged, illegal, busy, bad tech and not found do not
- [ ] Given the push adapter fails, when the owner takes a job back, then it still answers 200 and the failure is logged
- [ ] Given a `techId` that is not an active member who can accept, when it is sent, then the answer is 400 `validation_failed` with path `techId`
- [ ] Given an overlapping new tech and no `allowOverlap`, when it is sent, then the answer is 409 `tech_busy` with `busyJobIds`
- [ ] Given an offered, arrived, done or canceled job, when it is sent, then the answer is 409 `illegal_status_change`; given no such job, 404 `not_found`

## Permissions

- [ ] Given the tech who holds the job, when they take it back, then it is refused (42501 in the database, 403 `permission_denied` in the API) and the job is unchanged
- [ ] Given the owner of business B, when they take back a taken job of business A, then the answer is not found and A's job and tech get nothing
- [ ] Given the owner of business A, when they reassign to a tech of business B only, then the answer is a bad tech (400)

## Out of scope

- Taking back an arrived job (the tech is at the customer): Edan allowed it at any status (#333), row B234; until then 409
- Telling the new tech they got the job: direct assign tells no one today (B72 shape); needs Edan
- A reason for the take-back, and telling the customer: no source asks for them
- A screen: owner take-back and reassign on phone and web (B147 uses this route)
