# Shape: In-app calendar: tech columns, Unassigned, overlap warning, 30-min reminder (B23)

## Scope

F11 on the owner's phone, plus the two API rules it needs. The owner's Today tab gets a
List / Calendar switch (List = the B20 board). Calendar has a Day view with one column per tech
plus Unassigned, and a Week view. Blocks are the jobs themselves (no events table), colored by
status, with a red "now" line. Assigning a tech over another of their jobs is refused with
`tech_busy` until the owner says "anyway". A tech gets a reminder 30 minutes before a scheduled
job unless they turned `job_reminder` off. Design: `design/mobile/owner-companion-calendar/`
(Day by technician, Week) and `design/mobile/states-calendar/` (Calendar Empty, Loading, Error,
Offline, Long content).

## Routes

| Method | Path                      | Access         | Errors                                                            |
| ------ | ------------------------- | -------------- | ----------------------------------------------------------------- |
| GET    | `/v1/calendar`            | `job.view_all` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |
| POST   | `/v1/jobs/{jobId}/assign` | `job.assign`   | existing ones, plus 409 `tech_busy` (changed route, B12)          |

- `getCalendar` query: `businessId`, `from` (`yyyy-mm-dd`, business day), `days` 1 to 7
  (`MAX_CALENDAR_DAYS`, default 1). Answer 200:
  `{ timeZone, from, days, techs: [{ id, name }], jobs: CalendarJob[] }`.
  `CalendarJob` = `{ id, status, urgent, techId, jobType: { name, icon }, address, start, minutes }`.
  `techId` null = the Unassigned column. No phone, customer or money (the calendar does not need them)
- `assignJob` body gets `allowOverlap` (default false). 409 `tech_busy`: `details` lists each
  overlapping job (path `busyJobIds`, message = job id), like `open_job_exists` on create
- Read through `jobs.calendar(business, from_day, days)`, a definer function granted to
  `jovi_api`, refusing (42501) a caller without `job.view_all`, checked live. Day bounds from the
  business `time_zone` (`identity.business_time_zone`), as `jobs.board` does
- Tech columns: `identity.permission_holder_ids(business, 'job.accept')` (active members who can
  take jobs) plus any tech holding a job in the range (a disabled tech's jobs still show), names
  through `identity.member_name`, sorted by name then id
- Overlap: a jobs door `jobs.tech_busy_job_ids(business, tech, job)` called by
  `dispatch.assign_job` (a module reads only its own tables). `assign_job` gets a new signature
  in a new migration (drop and create; merged migrations stay untouched)

## Decisions (autopilot, small and reversible)

- **Start and length**: start = `scheduled_at`, or `created_at` for a "now" job; length = the job
  type's `duration_minutes` (product spec F11 "default from job_types"; no per-job length column
  yet). One SQL helper `jobs.job_start` so the calendar, overlap and reminder agree
- **Which jobs**: not deleted, not canceled, start inside `[from 00:00, from + days 00:00)` in the
  business time zone. Done jobs stay (Closed color)
- **Status colors** (legend in design): new and offered = Offered (dashed, Unassigned column);
  accepted = Scheduled; on_the_way = On the way; arrived = In progress; done = Closed. Colors from
  `@jovi/ui` tokens, not hex in the screen
- **Overlap** = the tech has another job, not deleted, accepted / on the way / arrived, whose
  `[start, start + minutes)` meets the assigned job's range. Done jobs do not block. Touching ends
  (one ends 10:00, next starts 10:00) is not an overlap
- **Reminder sweep**: `messaging.remind_scheduled_jobs(lead_minutes, max_rows)`, the B22 pattern:
  accepted jobs with `scheduled_at` in `(now, now + 30 min]`, not deleted, record `job_reminder`
  for `tech_id` through `messaging.record` (the category switch counts), then push after commit.
  Once per job and tech: unique index `(job_id, user_id) where category = 'job_reminder'`. The
  messaging module's existing 60 s timer runs both sweeps (no `server.ts` change).
  `JOB_REMINDER_MINUTES = 30` in `@jovi/shared`. A job accepted less than 30 min before its time
  still gets one reminder at once; a job whose time has passed gets none; "now" jobs get none
  Only a tech who still takes jobs (`identity.accepter_ids`) is reminded; a disabled tech is not.
  A moved job keeps its one reminder: no reschedule flow exists yet. That flow (with the
  tap-to-move follow-up) clears the job's `job_reminder` row or keys it on the time
- **Overlap race**: `assign_job` takes an advisory lock on business + tech before the check, so
  two assigns to one tech at once run one after the other. The two-connection test is B63's
- **Week**: Monday first (design shows M to S), 7 days from `from`; tap a day opens its Day view.
  Week blocks have no text, side by side when they overlap in a day
- **Day view**: hours 8a to 8p shown first, scroll for the rest; a job outside still shows when
  scrolled. Many techs scroll sideways, long names cut with "…"
- **Live**: read again every 15 s while the calendar is on screen and the app is in front
  (`CALENDAR_REFRESH_MS`), same hook pattern as the board (B20)
- **Lost access** (403, 404): the held calendar goes and asking stops, as on the board
- **Second line** of a block is the address; the area name waits for B62
- **Tapping a block** opens nothing yet (no owner job screen, as on the board)

## Out of scope (follow-up rows for the run)

- **Tap an empty slot** -> "New job at 6:00 PM with Mike?" sheet -> New job with time and tech
  filled, and the **overlap warning dialog** in the app ("Mike is busy then", Pick another tech /
  Assign anyway). Both live in `features/new-job`, which open PR #122 owns, and New job has no
  time or tech fields yet. Proposed row: "B23b Calendar slot opens New job with time and tech;
  overlap dialog on assign" (needs B23, B122's item). The API rule ships here
- Tech "My schedule" list (product spec F11): no approved design in `design/` (Design missing)
- Drag to move, availability, time off (V1), Google Calendar sync (V2), web calendar (B104)
- Per-job length, actual times from `job_events` on done blocks, area names (B62)
