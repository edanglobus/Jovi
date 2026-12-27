# Acceptance: Owner job edit (B273)

Sources: `reference/product-spec.md` F1 Behavior ("free edit before accept; edit after accept
notifies the tech"), F11 (`estimated_duration` "default from `job_types`", overlap warning);
`reference/v0-acceptance.md` F1 ("a required custom field blocks sending"), F7 and F11 ("at the
right time and length", "an overlap warning"); approved designs E.1 (phone, `223:21800`) and
`jobs-edit-job-drawer.png` (web, `222:11608`, Edan 2026-12-20); B143 spec
`2026-12-19-0530-per-job-length` (length rules). Tests: pgTAP `supabase/tests/job_detail.sql`
(or a new `job_detail_edit_fields.sql`), vitest in `apps/api/src/modules/jobs/` and
`packages/shared/src/contract/jobs.test.ts`, phone `apps/mobile/src/features/owner-job/edit-job.test.ts`,
web `apps/web/src/features/jobs/edit.test.ts` and `job-drawer-edit.dom.test.tsx`.

## Job detail (database and API)

- [ ] Given a Rekey job (type 60 min) with length 90, when the owner reads getJobDetail, then the answer has its `jobTypeId`, `durationMinutes` 90 and `jobType.durationMinutes` 60
- [ ] Given a job whose job type was edited later (a new type row, B112), when the owner reads it, then `jobTypeId` and `jobType.durationMinutes` are the job's own type row's

## Phone Edit job (design E.1)

- [ ] Given job #1047 held by Dani Levi, type AC service call (90 min), at 4:30 PM today, when the edit screen opens, then it shows "#1047 · Dani Levi", "Edit job", the card "AC service call" with "Job type · usually 1 h 30 min", Date "Today, Dec 20", Start time "4:30 PM" and Length 1 h 30 min picked with the helper text
- [ ] Given a job no one holds, when the edit screen opens, then the header shows only "#1047"
- [ ] Given a job of length 45, when the edit screen opens, then Other is picked and reads "Other · 45 min"
- [ ] Given the owner changes nothing, when they tap Save changes, then nothing is sent and the screen goes back
- [ ] Given the owner picks 5:00 PM, when they tap Save changes, then editJob is sent with `businessId` and only `scheduledAt` (5:00 PM in the business zone, as UTC)
- [ ] Given the owner taps 2 h, when they tap Save changes, then editJob is sent with only `durationMinutes` 120
- [ ] Given the owner taps Other and types 0 or 2000, when they tap Save changes, then nothing is sent and Length shows a problem
- [ ] Given the owner taps Cancel, when the screen closes, then nothing is sent
- [ ] Given the save answers `edited`, when it comes back, then the screen goes back to Owner job and it shows the new time
- [ ] Given the save answers 409 `tech_busy` with Outlet repair 4:30–5:30 PM in `busyJobIds`, when it comes back, then the New job overlap words show ("Dani Levi is busy then", the busy job, this job's length and the overlap) with "Change time" and "Save anyway"
- [ ] Given the owner picks 10:00 AM tomorrow and the save answers 409 `tech_busy`, when it comes back, then the overlap words read the calendar of the picked day
- [ ] Given that dialog, when the owner taps Save anyway, then editJob is sent again with the same fields and `allowOverlap` true
- [ ] Given that dialog, when the owner taps Change time, then the dialog closes, nothing is sent and the screen keeps the owner's changes
- [ ] Given the save answers 400 with path `scheduledAt`, when it comes back, then its message shows under Start time
- [ ] Given the save answers 409 `illegal_status_change` or 404, when it comes back, then "This job can't be edited anymore." shows
- [ ] Given no connection, when the owner taps Save changes, then "Couldn't save the changes. Try again." shows and the changes stay

## Web Edit job drawer (design `jobs-edit-job-drawer.png`)

- [ ] Given an open job (new, offered, accepted, on the way, arrived) and an owner with `job.create`, when the job drawer shows, then its footer has Edit job
- [ ] Given a done or canceled job, when the job drawer shows, then there is no Edit job
- [ ] Given accepted job #1047 held by Dani, type AC service call, at 4:30 PM today with length 90, when the owner clicks Edit job, then the drawer shows "Edit job · #1047", the Job card "#1047 · Dani" (only a job sent to techs says that they see the changes), Job type AC service call, Date "Today, Dec 20", Start time "4:30 PM", Length 1 h 30 min picked, the line "Dani gets a push with the new time. If Dani is busy then, you see the same overlap check as New job.", and Cancel and Save changes
- [ ] Given a job no one holds, when Edit job opens, then there is no push line
- [ ] Given the owner picks job type Lockout (30 min), when the Job card shows, then Length goes to that type's length (Other · 30 min)
- [ ] Given the owner picks Lockout and does not touch Length, when they click Save changes, then editJob is sent with `jobTypeId` (Lockout), `customFields` {} and no `durationMinutes`
- [ ] Given the owner picks Lockout then clicks 2 h, when they click Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `durationMinutes` 120
- [ ] Given the owner changes the start time to 5:00 PM, when they click Save changes, then editJob is sent with only `scheduledAt` (5:00 PM in the business zone, as UTC)
- [ ] Given the owner changes nothing, when they click Save changes, then nothing is sent and the drawer shows the job again
- [ ] Given the owner clicks Cancel, when the drawer shows the job again, then nothing was sent
- [ ] Given the save answers `edited`, when it comes back, then the drawer shows the job with the new time and the jobs table shows it too
- [ ] Given the save answers 409 `tech_busy`, when it comes back, then a dialog shows the calendar's Tech busy words ("Dani is busy then", the busy job and overlap, or "Dani has another job then.") with "Change time" and "Save anyway"
- [ ] Given that dialog, when the owner clicks Save anyway, then editJob is sent again with `allowOverlap` true
- [ ] Given that dialog, when the owner clicks Change time, then the dialog closes, nothing is sent and the drawer keeps the owner's changes
- [ ] Given a job type with a required custom field, when the save answers 400 with path `customFields.<key>`, then its message shows under Job type and the drawer stays in Edit job
- [ ] Given the save answers 400 with path `durationMinutes`, when it comes back, then its message shows under Length

## Permissions

- [ ] Given a signed-in user without `job.create` in the job's business, when the job drawer shows, then there is no Edit job (display only; the API checks every call)
- [ ] Given an owner of business A, when the edit sends a job of business B, then the API answers 404 and the job is unchanged (B85, unchanged; the screen shows "This job can't be edited anymore.")
- [ ] Given a tech, when they call getJobDetail, then they get 403 (no `job.view_all`), so they never see the new fields

## Out of scope

- The phone's entry to Edit job: the Owner job screen (S.4) has no designed Edit button. The screen and its route are built; the button waits for a design (Edan)
- Changing the job type on the phone: the E.1 card has a chevron but no designed job type choice; the card shows the type only (Edan)
- Address, notes, urgent, price, lead source and custom fields on edit (in `editJob`, not in either design)
- Changing who holds the job (reassign) and offered techs' push about a changed offer (B85 Out of scope)
- Moving the New job form rules (phone and web) down to `@jovi/shared` (B156 follow-up)
