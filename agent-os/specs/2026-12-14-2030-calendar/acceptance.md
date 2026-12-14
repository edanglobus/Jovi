# Acceptance: In-app calendar (B23)

Source: `reference/v0-acceptance.md` "F7, F11 Board and calendar" (approved by Edan), product
spec F11 (day view per tech plus Unassigned, week view, status colors, now line, overlap warning,
push 30 minutes before) and F17 (tech category "reminder before a scheduled job"), and the
approved designs `design/mobile/owner-companion-calendar/` and `design/mobile/states-calendar/`
(approved 2026-12-13). The app has no component test runner, so app lines test the feature logic
the screen calls (`features/calendar/*.test.ts`). API lines test the route and the DB function.

## Calendar read (v0-acceptance F11)

- [ ] Given a job accepted by a tech and scheduled today at 10:00 business time, when the owner asks the calendar for today, then it is in that tech's column starting 10:00 with its job type's length
- [ ] Given a job not taken yet (new or offered) scheduled today, when the owner asks the calendar, then it shows under Unassigned (no tech)
- [ ] Given a "now" job (no scheduled time), when the owner asks the calendar for the day it was made, then it starts when it was made
- [ ] Given a job at 23:30 business time, when the owner asks for that day, then it is there, and not in the next day, even when the phone's or server's day differs
- [ ] Given a canceled or deleted job, when the owner asks the calendar, then it does not show; a done job shows
- [ ] Given `days` 7, when the owner asks from a Monday, then jobs of that Monday to Sunday show and none of the next Monday
- [ ] Given `days` 0 or 8, or a wrong `from`, when the owner asks, then the answer is 400 `validation_failed`
- [ ] Given active techs with no jobs, when the owner asks the calendar, then each still has a column, sorted by name; a disabled tech shows only if they hold a job in those days

## Overlap (v0-acceptance "Assigning over an existing job shows an overlap warning")

- [ ] Given Mike holds an accepted job 16:30 to 17:30, when the owner assigns him a job 17:00 for 60 min, then the answer is 409 `tech_busy` with the busy job id in `details` (path `busyJobIds`) and nothing changes
- [ ] Given the same, when the owner assigns again with `allowOverlap` true, then the job is assigned to Mike
- [ ] Given Mike's other job ends at 17:00, when the owner assigns him a job starting 17:00, then it is assigned (touching is not overlap)
- [ ] Given Mike's overlapping job is done, canceled or deleted, when the owner assigns him the job, then it is assigned

## Reminder (v0-acceptance "reminder 30 minutes before")

- [ ] Given an accepted job scheduled 30 minutes from now or less, when the sweep runs, then its tech gets one `job_reminder` notification and one push
- [ ] Given the sweep runs again, or two sweeps run at once, when the reminder was already made, then no second one is made
- [ ] Given the tech turned `job_reminder` off in that business, when the sweep runs, then no reminder is made
- [ ] Given a job scheduled more than 30 minutes ahead, already started, not taken, canceled or deleted, or a "now" job, when the sweep runs, then no reminder is made
- [ ] Given the push fails or the sweep throws, when the timer runs, then it logs and reports, and the timer keeps going

## Who sees it

- [ ] Given a person without `job.view_all` (a tech), when they ask the calendar, then the answer is 403 and the database refuses (42501)
- [ ] Given someone not in the business, when they ask the calendar, then the answer is 404 `not_found`
- [ ] Given two businesses, when the owner of one asks the calendar, then no job or tech of the other shows
- [ ] Given a person other than jovi_api, when they call the reminder sweep or the busy check directly, then the database refuses

## Screen (design Calendar / Day by technician, Week, states)

- [ ] Given a person with `job.view_all`, when Today shows, then a List / Calendar switch shows; List is the board, Calendar the calendar
- [ ] Given the Day view, when jobs load, then columns are Unassigned then each tech, blocks are placed by business-time start and length, and colored Offered, Scheduled, On the way, In progress or Closed by status
- [ ] Given today is shown, when the screen draws, then a red line marks now in the business time zone; on another day there is none
- [ ] Given the arrows, when the owner taps them, then the day (or week) moves back or ahead by one
- [ ] Given the Week view, when it shows, then Monday to Sunday of the week show and tapping a day opens its Day view
- [ ] Given the calendar is loading, failed, or the phone is offline, when it shows, then loading, retry or offline state shows; a failed reload keeps the last read unless access is gone (403 or 404)
- [ ] Given no jobs in the view, when the calendar shows, then "No jobs in this view" shows with the tech columns still drawn
- [ ] Given the calendar is on screen and the app in front, when 15 s pass, then it reads again; in the background or off screen it stops

## Out of scope

- Tap an empty slot to start New job with time and tech, and the overlap dialog in the app
  (`features/new-job`, owned by open PR #122): follow-up row (see shape.md)
- Tech "My schedule" (no approved design), drag, availability, time off, sync, web calendar (B104)
