# Shape: Calendar slot opens New job, overlap dialog on assign (B137)

## Scope

The last F11 owner pieces on the phone, cut out of B23 (`../2026-12-14-2030-calendar/shape.md`,
"Out of scope"). In the Day view the owner taps an empty slot; a sheet asks "New job at 6:00 PM
with Mike?" with the time and tech as chips and "Review scheduled job". That opens New job with
When = "Pick date & time" at that time (B81) and the job going straight to that tech. Create job
then assigns it (`assignJob`). If the tech is busy (409 `tech_busy`) the overlap dialog shows:
"Mike is busy then", Pick another tech / Assign to Mike anyway; "anyway" sends again with
`allowOverlap: true`.

Design: `design/mobile/owner-companion-calendar/` (New calendar slot / Empty slot, Overlap
warning), `design/mobile/states-calendar/` (New calendar slot states),
`design/mobile/owner-companion-new-job/` (Full form: When, Who gets it "Assign directly").

## Routes

None new or changed. Mobile only. Uses what B12, B13 and B23 shipped:

- `POST /v1/jobs` (`createJob`): `scheduledAt` (UTC)
- `POST /v1/jobs/{jobId}/assign` (`assignJob`, `job.assign`): `businessId`, `techId`,
  `allowOverlap` (default false); 409 `tech_busy` with `details` path `busyJobIds`, 409
  `job_not_open`, 400 `validation_failed` (tech no longer takes jobs), 404 `not_found`
- `GET /v1/calendar` (already held by the calendar screen): techs, jobs with job type, start, minutes
- `GET /v1/job-types` (already held by New job): `durationMinutes` for "this job is about 1 hour"

## Decisions (autopilot, small and reversible)

- **Slot**: Day view only (Week taps open the day, unchanged). A tap on empty grid space picks the
  column (Unassigned or a tech) and the time, rounded down to 30 minutes (`SLOT_MINUTES` in the
  calendar feature), in the business time zone (`businessTimeToUtc`). A tap on a block is not a slot
- **Past slot**: a slot whose start has passed (business now) opens no sheet. New job would refuse
  it anyway ("Pick a time later than now", B81)
- **Unassigned column**: the sheet says "New job at 6:00 PM?" with only the time chip; New job gets
  the time and no tech (sent as New job sends today)
- **Who may**: the sheet shows only with `job.create` in the calendar's business; the tech chip and
  the assign only with `job.assign` there too (permissions check actions, not roles). The API
  still decides on both routes
- **Business**: the slot passes the calendar's `businessId` to New job, so a person in two
  businesses creates the job in the one whose calendar they tapped (ADR 0010)
- **Hand-off**: route params on `/new-job` (`businessId`, `scheduledAt`, `techId`, `techName`); New
  job reads them once into its draft. They replace the draft's When and tech; other draft fields
  stay. The tech is kept in the draft (`assignTo: { id, name } | null`, default null, so older
  drafts still load). Opened later without a slot, a saved tech stays (shown with its X);
  without `job.assign` in that business it is dropped when the draft loads (`draftOnOpen`), so no
  assign is sent
- **Who gets it on New job**: only the designed "Assign directly" row shows, selected, when the
  draft has a tech, with the tech's name on its second line, and an X to clear it (back to how New
  job sends today). The other options (Send to all, Pick techs, I'll take it) are B79
- **Send order**: Create job, then assign with the new job's id. The created id is kept, so a
  retry after a failed assign never creates a second job. The draft clears once the job is
  created (B12 rule)
- **Overlap dialog text**: busy jobs come from `details` (`busyJobIds`), looked up in the held
  calendar read for job type name, start and length; overlap minutes = the shared part of both
  ranges, this job's length from its job type's `durationMinutes`. New job reads that day's
  `getCalendar` once on `tech_busy` (the calendar's own query is the calendar feature's inside). A busy job not in the held read
  shows the short form "Mike has another job then." Text names the tech (no "He"/"She") and the
  job type as a name in brackets ("Mike is booked 4:30–5:30 PM (Outlet repair)"), so no a/an rule
  in code; times in the business zone with `formatTime` (`@jovi/shared`)
- **Assign anyway**: sends `assignJob` again with `allowOverlap: true`; success closes New job
  as a normal create does. **Pick another tech**: closes the dialog and New job and goes back to
  the calendar, where the created job shows under Unassigned (see Out of scope)
- **Assign failed otherwise** (offline, `job_not_open`, `validation_failed`, other): the job is
  created; a note on New job says it was created but not given to the tech, with Try again for
  offline (assign only). No silent failure
- **Sheet states**: the sheet reads nothing new (time and tech come from the held calendar), so it
  has no loading or error of its own. Offline: the sheet still opens; New job's existing offline
  state covers the send. States-calendar "New calendar slot" pages are not used as full screens
- **Text** through `t()`; `@jovi/ui` has no Sheet or Dialog yet, so each is a small component in
  its feature (`SlotSheet`, `OverlapDialog`, one use each) and moves to `@jovi/ui` on a second use
  (reuse rule). Logic in `features/calendar/slot.ts`
  and `features/new-job/assign.ts`, tested without a component runner

## Out of scope

- Where "Pick another tech" leads (a one-tech picker, maybe free techs first from B145): design
  missing, needs Edan. Here it goes back to the calendar with the job under Unassigned
- Who gets it: Send to all, Pick techs, I'll take it, Assign directly without a slot (B79)
- Per-job length (B143), tech accept overlap check (B140), drag to move, tapping a block
- Checking overlap before Create job (the API decides on assign; no client-side guess)

## Touches

`apps/mobile/src/features/calendar`, `apps/mobile/src/features/new-job`, `apps/mobile/src/app`
(`new-job.tsx` params), `apps/mobile/src/i18n`, `packages/ui/src/components` (only if a sheet or
dialog is missing). No tables, no routes, no migrations, no contract change.
