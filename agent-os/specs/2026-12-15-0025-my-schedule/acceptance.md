# Acceptance: Tech "My schedule" (B138)

Source: product spec F11 ("Tech: My schedule list for today and week; push 30 minutes before a
scheduled job"), `reference/v0-acceptance.md` "F7, F11 Board and calendar" ("A tech gets a
reminder 30 minutes before a scheduled job unless they turned the category off"), 8.6 (a tech
sees only their own jobs), ADR 0010 (many businesses), and the approved designs
`design/mobile/today/` and `design/mobile/states-today/`. The app has no component test runner,
so app lines test the feature logic the screen calls (`features/my-schedule/*.test.ts`).

## Schedule read

- [ ] Given a job I took scheduled today at 14:00 business time, when I ask my schedule, then it shows with start 14:00, its job type, address, length, business id and day today
- [ ] Given my jobs accepted, on the way and arrived in the days asked, when I ask my schedule, then all show; done, canceled and deleted jobs do not
- [ ] Given a "now" job I took, when I ask my schedule for the day it was made, then it starts when it was made and `scheduledAt` is null
- [ ] Given no `from`, when I ask my schedule, then it starts at each business's today and runs 7 days by default; a job on day 8 does not show
- [ ] Given a job at 23:30 business time, when I ask for that day, then it is on that day, not the next, even when the phone's or server's day differs
- [ ] Given `days` 0 or 8, or a wrong `from`, when I ask my schedule, then the answer is 400 `validation_failed`
- [ ] Given I work jobs in two businesses, when I ask my schedule, then both businesses are listed with name, time zone and today, even one with no jobs, and jobs of both show ordered by start

## Permissions (8.6, ADR 0010)

- [ ] Given another tech's job in my business, or a job offered to me that I have not taken, when I ask my schedule, then it does not show
- [ ] Given a business I am not in, when I ask my schedule, then neither it nor its jobs show
- [ ] Given I was disabled in a business, or my role lost `job.update_status` there, when I ask my schedule, then that business and its jobs are gone at once
- [ ] Given a person other than jovi_api, when they call `jobs.my_schedule` directly, then the database refuses

## Screen (design Today / My schedule / Agenda and states)

- [ ] Given someone who works jobs in a business, when Today shows, then a "My schedule" row shows and opens My schedule; someone who does not sees no row
- [ ] Given jobs on two days, when My schedule shows, then they group under "Today · <date>", "Tomorrow · <date>" and later dates, each row with time in the business zone, business name, job type, address and status pill (Scheduled or Working)
- [ ] Given an accepted job with a scheduled time, when it shows, then "Reminder at <30 min before>" shows; a "now" job, a Working job, or a business where I turned `job_reminder` off shows none
- [ ] Given two or more businesses, when My schedule shows, then chips "All businesses · N" and one per business show and filter the list; with one business there are no chips
- [ ] Given no jobs in the days, when My schedule shows, then "No jobs scheduled" shows
- [ ] Given loading, a failed read, or the phone offline, when My schedule shows, then the loading, "Agenda couldn't load" with Try again, or "You're offline" state shows; a failed reload keeps the last read, and offline after a read shows "You're offline" above the last read
- [ ] Given two or more businesses and a picked business with no jobs, when My schedule shows, then the chips stay above "No jobs scheduled"
- [ ] Given My schedule is on screen and the app in front, when 15 s pass, then it reads again; in the background or off screen it stops

## Out of scope

- "Choose another day" picker, tapping a row to open the job, B88's active jobs list (see shape.md)
- The 30-minute reminder push itself: it already exists (since B93 the pg_cron sweep `messaging.sweep_job_reminders()`); this screen only shows its time
