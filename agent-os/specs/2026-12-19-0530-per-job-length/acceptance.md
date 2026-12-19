# Acceptance: Per-job length (B143)

Sources: `reference/product-spec.md` F11 ("Reads `jobs.scheduled_start`, `estimated_duration`
(default from `job_types`)"; overlap warning; push 30 minutes before) and F1 Behavior ("edit
after accept notifies the tech"); `reference/v0-acceptance.md` F7, F11 ("a scheduled job shows
in the tech's column at the right time and length"; "Assigning over an existing job shows an
overlap warning"; reminder 30 minutes before); issue #133; design N.1 (phone, `209:8351`).
Database lines become pgTAP in `supabase/tests/per_job_length.sql`; API lines vitest in
`apps/api/src/modules/jobs/` and `packages/shared/src/contract/jobs.test.ts`; phone lines vitest
in `apps/mobile/src/features/new-job/`.

## Length on the job (database and API)

- [ ] Given job type Rekey (60 min), when the owner creates a job without `durationMinutes`, then the job is saved and answered with `durationMinutes` 60
- [ ] Given job type Rekey (60 min), when the owner creates a job with `durationMinutes` 90, then the job is saved and answered with 90
- [ ] Given `durationMinutes` 4, 1441 or 90.5, when createJob or editJob is called, then the answer is 400 `validation_failed` with path `durationMinutes` and nothing is saved
- [ ] Given jobs made before this change, when the migration runs, then each job's length is its job type's length
- [ ] Given a job of 90 minutes, when the owner changes its job type's length to 30 (editJobType), then the job keeps 90 and its calendar block stays 90 minutes
- [ ] Given a job of type Rekey (60 min), when the owner edits only its `durationMinutes` to 120, then the answer is `edited` with `durationMinutes` 120
- [ ] Given a job of 120 minutes, when the owner changes its job type to Lockout (30 min) without `durationMinutes`, then the job's length becomes 30
- [ ] Given the same job type change with `durationMinutes` 45, when it runs, then the length is 45
- [ ] Given a job of 60 minutes, when the owner edits `durationMinutes` to 60, then nothing changes and no notification is written
- [ ] Given a body with only `businessId` and `allowOverlap`, when editJob is called, then it is still 400 (length is a field, `allowOverlap` is not)

## Calendar, My schedule, free techs

- [ ] Given Mike's accepted job at 16:00 with length 90 on a 60-minute job type, when the owner reads the calendar, then its block has `minutes` 90
- [ ] Given that job, when Mike reads My schedule, then it has `minutes` 90
- [ ] Given that job, when the owner reads free techs for another job at 17:00 (60 min), then Mike is listed as busy with that job (16:00 to 17:30)

## Overlap

- [ ] Given Mike holds accepted job X at 16:00 with length 90 (job type 60), when the owner assigns him job Y at 17:00, then the answer is `tech_busy` with X in `busyJobIds`
- [ ] Given the same X with length 30, when the owner assigns Y at 16:30, then it is not an overlap (ends touch)
- [ ] Given Mike holds accepted jobs X at 16:00 (60 min) and Y at 17:00, when the owner edits X's `durationMinutes` to 90 without `allowOverlap`, then the answer is 409 `tech_busy` with Y in `busyJobIds` and X keeps 60
- [ ] Given the same edit with `allowOverlap` true, when it runs, then X is 90 minutes, the answer is `edited`, and Mike gets one `job_changed` notification
- [ ] Given a job not taken yet (new or offered), when the owner changes its length, then no overlap check runs and the edit saves

## Reminder

- [ ] Given Mike's accepted job at 16:00 was already reminded, when the owner changes only its length, then the sweep makes no second reminder
- [ ] Given Mike's accepted job at 16:00 not reminded yet, when the owner changes its length, then the sweep reminds 30 minutes before 16:00, once

## Phone New job (design N.1)

- [ ] Given the owner picks job type Water heater repair (90 min), when the details show, then the Length chips show 1 h, 1 h 30 min, 2 h, 3 h, Other with 1 h 30 min selected and the helper text "Starts from the job type. The calendar, overlap check and reminder use it."
- [ ] Given the owner tapped 2 h, when they pick another job type, then the length goes back to that job type's length
- [ ] Given a job type of 45 minutes, when the details show, then Other is selected and shows "45 min"
- [ ] Given the owner taps Other and types 150, when they create the job, then createJob is sent with `durationMinutes` 150
- [ ] Given the owner taps Other and types 0 or 2000, when they tap Next, then the field shows a problem and nothing is sent
- [ ] Given the owner did not touch Length, when they create the job, then createJob is sent with the job type's length
- [ ] Given a draft saved before this change, when it is opened, then it loads with the job type's length
- [ ] Given the owner picked 2 h and assigns a busy tech, when the overlap dialog shows, then its length and overlap words use 2 h

## Permissions

- [ ] Given a caller without `job.create`, when they send createJob or editJob with `durationMinutes`, then they get 403 and nothing is saved
- [ ] Given an owner of business A, when they edit the length of a job of business B, then they get 404 and the job keeps its length
- [ ] Given a tech of business A, when they read My schedule, then lengths of other techs' jobs are never shown (only their own jobs, as today)

## Out of scope

- Web New job drawer Length chips (1 h, 1 h 30 min, 2 h, Other): new row
- An owner job edit screen (phone or web) that changes length; no client calls `editJob` yet
- Showing the length on job detail, the board or the offer push
- The job type row restyle in N.1 ("Job type · usually 1 h 30 min"), Business row (B80)
- Accept over a busy time stays allowed (B140); it only takes the tech lock
- Reminder timing by length (the reminder is by start time only); availability and time off (V1)
