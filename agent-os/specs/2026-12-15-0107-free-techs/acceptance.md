# Acceptance: Who is free for a job's time (B145)

Source: `reference/v0-acceptance.md` "F7, F11 Board and calendar" ("Assigning over an existing
job shows an overlap warning"), product spec F11 (overlap warning) and F2 (owner picks a tech),
and the approved design `design/web/calendar-week-and-assign` (Assign tech / Drawer, Move to
another tech / Drawer, Tech busy; approved 2026-12-14). Lines test the route and `jobs.free_techs`.

## The list

- [ ] Given a job today 17:00 for 60 min and three active techs with no other job, when the owner asks who is free, then each is listed with `overlapMinutes` 0, no clashes, and the job's `start`, `minutes` and the business `timeZone` are in the answer
- [ ] Given Mike holds an accepted job 16:30 to 17:30, when the owner asks for a job 17:00 for 60 min, then Mike has `overlapMinutes` 30 and one clash with that job's id, start and minutes
- [ ] Given Mike holds two accepted jobs 17:00 to 17:40 and 17:20 to 18:20, when the owner asks for a job 17:00 for 60 min, then both are clashes and `overlapMinutes` is 60, not 100
- [ ] Given Mike's other job ends 17:00, when the owner asks for a job starting 17:00, then Mike is free (touching is not overlap)
- [ ] Given Mike's other job at that time is done, canceled, deleted, new or offered, when the owner asks, then Mike is free
- [ ] Given a tech's clashes, when the owner assigns that tech without `allowOverlap`, then the 409 `tech_busy` `busyJobIds` are the same ids; a tech listed free is assigned without 409
- [ ] Given Dani's jobs end 13:00 and 15:10 and start 19:00 that day, when the owner asks for a job 17:00 for 60 min, then Dani's `freeFrom` is 15:10 and `freeUntil` is 19:00
- [ ] Given Sara has no other job that business day, or only one the day before, when the owner asks, then her `freeFrom` and `freeUntil` are null
- [ ] Given free and overlapping techs, when the owner asks, then free techs come first, then fewer overlap minutes, then by name
- [ ] Given a job held by Dani, when the owner asks, then Dani is listed with `current` true and her own job is not a clash; others have `current` false
- [ ] Given a disabled tech, or a member who cannot take jobs, when the owner asks, then they are not listed (unless they hold this job)
- [ ] Given any tech in the answer, when it is read, then it has only id, name, current, overlap minutes, free times and clash job ids and times: no customer, address, phone, money or job type

## Errors

- [ ] Given a `jobId` or `businessId` that is not a UUID, when the owner asks, then the answer is 400 `validation_failed`
- [ ] Given no such job in the business, or a deleted one, when the owner asks, then the answer is 404 `not_found`

## Permissions

- [ ] Given a person without `job.assign` (a tech), when they ask, then the answer is 403 and the database refuses (42501)
- [ ] Given someone not in the business, when they ask, then the answer is 404 `not_found`
- [ ] Given two businesses, when the owner of A asks about a job of B with A's id, then the answer is 404; and a tech's jobs in B never count as clashes in A
- [ ] Given a person other than jovi_api, when they call `jobs.free_techs` directly, then the database refuses

## Out of scope

- Web drawer, preview, tech busy dialog, assign error (B147); moving a job (B147)
- Per-job length (B143), availability and time off (V1), jobs in other businesses
