# Acceptance: Editing a taken job's time moves its reminder and checks overlap (B204)

Sources: `reference/v0-acceptance.md` F11 ("A tech gets a reminder 30 minutes before a scheduled
job unless they turned the category off"; "Assigning over an existing job shows an overlap
warning"), `reference/product-spec.md` F1 Behavior ("edit after accept notifies the tech") and
F11 (overlap warning), B85 Out of scope, B23's "a moved job keeps its one reminder until a
reschedule flow exists". Overlap follows assign and reassign: 409 `tech_busy` until the owner
sends `allowOverlap` ("Save anyway"). Database lines become pgTAP in
`supabase/tests/edit_time_reminder.sql`; API lines become vitest in
`apps/api/src/modules/jobs/` and `packages/shared/src/contract/jobs.test.ts`.

## Reminder (database)

- [ ] Given an accepted job whose reminder was already sent, when the owner moves its time later and the sweep runs 30 minutes or less before the new time, then the tech gets one new `job_reminder` notification for the new time
- [ ] Given that moved job, when the sweep runs again, or two sweeps run at once, then no second reminder for the new time is made
- [ ] Given an accepted job whose reminder was not sent yet, when the owner moves its time, then the sweep reminds 30 minutes before the new time, once, and not before the old time
- [ ] Given a job that was reminded at a time, moved away and moved back to that time, when the sweep runs, then no second reminder for that same time is made
- [ ] Given the tech turned `job_reminder` off in that business, when the moved job's sweep runs, then no reminder is made
- [ ] Given reminders sent before this change, when the migration runs, then each keeps the job's time, so no job gets a second reminder for a time it was already reminded of
- [ ] Given a reminder row, when it is saved, then it holds the job time it reminds of; any other category holds none (check constraint)

## Overlap (database)

- [ ] Given Mike holds accepted job X at 16:00 (60 min) and accepted job Y at 18:00, when the owner moves Y to 16:30 without `allow_overlap`, then the answer is `tech_busy` with X in `busy_job_ids`, Y keeps its time and no notification is written
- [ ] Given the same edit with `allow_overlap` true, when it runs, then Y is moved, the tech gets one `job_changed` notification, and the answer is `edited`
- [ ] Given Mike's job Y on the way or arrived, when the owner moves it over X without `allow_overlap`, then the answer is `tech_busy`
- [ ] Given a taken job, when the owner changes its job type to one whose length reaches into the tech's next job, then the answer is `tech_busy` (the time window changed)
- [ ] Given a taken job that already overlaps, when the owner edits only its address, notes, urgent or price, then no overlap check runs and the edit saves
- [ ] Given Y is moved so its end touches X's start, when it runs, then it is not an overlap (same rule as assign)
- [ ] Given X is done, canceled or deleted, when Y is moved over it, then it is not an overlap
- [ ] Given a new or offered job (no tech), when its time moves, then no overlap check runs
- [ ] Given the owner holds a job ("I'll take it"), when they move it over another job they hold, then the answer is `tech_busy` (same as assign to self)
- [ ] Given a taken job's time or job type changes, when the edit runs, then it holds the tech's time lock (`dispatch.lock_tech_time`, same key as assign and accept) until commit; an edit that changes neither takes no tech lock
- [ ] Given an edit answered `tech_busy`, when it ends, then nothing changed: no `updated_at` change, no audit row

## API

- [ ] Given an accepted job and a new `scheduledAt` that overlaps another job of its tech, when `PATCH /v1/jobs/{jobId}` is sent without `allowOverlap`, then the answer is 409 `tech_busy` with each clashing job in `details` (path `busyJobIds`, message = job id)
- [ ] Given the same edit with `allowOverlap: true`, when it is sent, then the answer is 200 with the new time and `techNotified` true
- [ ] Given a body with only `businessId` and `allowOverlap`, when it is sent, then the answer is 400 `validation_failed` (`allowOverlap` is not a field to change)
- [ ] Given the `editJob` contract, when it is read, then it lists 400 `validation_failed`, 404 `not_found`, 409 `illegal_status_change` and 409 `tech_busy`, and `allowOverlap` defaults to false

## Permissions

- Unchanged from B85: `job.create` and `job.view_all` (owner; techs hold neither); a tech never
  edits a job; a job of another business is 404. `busy_job_ids` lists only jobs of the same
  business and tech
- [ ] Given a person other than the jobs and dispatch functions, when they call the new overlap helper or `dispatch.lock_tech_time` directly (`jovi_api`, `authenticated`, `anon`), then the database refuses
- [ ] Given a tech, when they read their notifications, then a reminder row shows as before (the new time column is not in the answer)

## Out of scope

- The owner's edit screen and its "Save anyway" dialog (no app calls `editJob` yet; needs a design)
- Telling offered techs that the time changed; checking overlap for offered techs
- Per-job length (B143): the window uses the job type's length, as the calendar does today
- Moving the job's on-the-way or customer messages (none are timed by `scheduled_at`)
- Telling the tech the old reminder no longer holds (the `job_changed` notification does that)
