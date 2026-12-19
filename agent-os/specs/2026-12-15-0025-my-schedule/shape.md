# Shape: Tech "My schedule" (B138)

## Scope

F11 for the tech: a "My schedule" agenda of my own taken jobs for today and the week, across my
businesses, with time, job type, address, status and the 30-min reminder time. Design:
`design/mobile/today/` (Today / My schedule / Agenda) and `design/mobile/states-today/` (Empty,
Loading, Error, Offline, Long content), approved 2026-12-13.

No route answers this: `GET /v1/calendar` needs `job.view_all` and one business, and
`POST /v1/jobs/search` gives no business name, time zone or business day. So one narrow read
route. B88 (a tech's active jobs list) is a separate row and may reuse it later.

## Route

| Method | Path              | Access                          | Errors                  |
| ------ | ----------------- | ------------------------------- | ----------------------- |
| GET    | `/v1/my-schedule` | `signed_in` + `noBusinessCheck` | 400 `validation_failed` |

Contract: `getMySchedule` and `scheduleJobSchema` in `packages/shared/src/contract/jobs.ts`
(written in the spec commit, exported from `@jovi/shared`). `test-writer` adds it to
`jobRoutes`, runs `pnpm contract` and stages `apps/api/openapi.yaml` with the red tests.

- Query: `from` (`yyyy-mm-dd`, optional: left out = each business's own today), `days` 1 to 7
  (`MAX_CALENDAR_DAYS`, default 7)
- Answer 200: `{ businesses: [{ id, name, timeZone, today }], jobs: ScheduleJob[] }`.
  `ScheduleJob` = `{ id, businessId, status, urgent, jobType { name, icon }, address, start,
  scheduledAt, minutes, day }`. No customer name, phone or money (the design shows none)
- Read through `jobs.my_schedule(from_day date, days integer)`, a definer function granted to
  `jovi_api` only, called as the caller (the `jobs.calendar` and `jobs.search` pattern)
- Businesses: `platform.my_business_ids_with('job.update_status')` (live, active memberships;
  the same rule `jobs.search` uses for "own jobs"), names through `identity.business_name`,
  zone through `identity.business_time_zone`, sorted by name then id
- Jobs: `tech_id` = caller, not deleted, status accepted / on_the_way / arrived
  (`activeJobStatuses`), `jobs.job_start(scheduled_at, created_at)` inside
  `[from 00:00, from + days 00:00)` of that job's business zone; `minutes` = job type
  `duration_minutes`; `day` = the start's date in that zone. Order start, then id
- Uses the existing `jobs_business_tech_start` index. **No table change** (jobs.jobs read only;
  PR 160 adds a trigger there). One new migration with the function only

## Decisions (autopilot, small and reversible)

- **Where**: a pushed screen `app/my-schedule.tsx` (states design shows back to "Today"), opened
  from a "My schedule" row on the Today tab, shown to anyone who holds `job.update_status` in a
  business. Offers and the board on Today stay as they are
- **Which jobs**: taken and not closed. Done, canceled and offered-not-taken jobs do not show
  (design shows only Working and Scheduled). Status pill: accepted = Scheduled; on_the_way and
  arrived = Working, colors from `@jovi/ui` tokens
- **Days**: grouped by `day`, each group headed "Today · Thu, Dec 11", "Tomorrow · ...", else
  the weekday and date, comparing with the job's business `today`. Times shown in the job's
  business zone
- **Business**: each row shows its business name under the time. Chips "All businesses · N"
  plus one per business filter the list in the app, only when the tech has 2 or more
  businesses. Subtitle "N businesses · a reminder 30 min before each scheduled job"
  (`JOB_REMINDER_MINUTES`)
- **Reminder line**: "Reminder at <start − 30 min>" on accepted jobs with a `scheduledAt`, hidden
  when the tech turned `job_reminder` off in that business (existing
  `GET /v1/notification-settings`, read only; no messaging change). "Now" jobs and Working jobs
  have none (the sweep sends none)
- **Live**: read again every 15 s while on screen and the app is in front (calendar hook
  pattern, `CALENDAR_REFRESH_MS`); offline keeps the last read with the offline state
- **Empty**: "No jobs scheduled" card. **Error**: "Agenda couldn't load" with Try again.
  **Offline**: "You're offline" with Check connection (reads again)
- **Long content**: long job type and address wrap, never cut

## Out of scope (follow-up rows for the run)

- "Choose another day" day picker on the empty state (the route already takes `from`): proposed
  row "My schedule: choose another day (F11; from B138)"
- Tapping a row to open the job (`features/tech-job`, open PR #166 owns it); B88's active jobs list
- Overdue taken jobs from before today, done jobs of today, owner calendar changes
