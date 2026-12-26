# Shape: Today shows every waiting job, and "Do it now" (B761 to B764)

Edan, 2026-12-26: "i want that 'Today' section will also show the pending jobs, all the jobs that also wait for me",
"future jobs will have the ability to do them now in a button click", and jobs he made showed under Jobs but not on Today.

Two PRs: first every waiting job shows (B761 to B763), then Do it now (B764).

## Why they were missing

Not a date or time zone bug: Today left them out on purpose. `getBoard` lists what needs the owner, one job per tech now,
and what starts later today. So two kinds of taken jobs were nowhere:

- a job planned for **tomorrow or later** (only the person's own next one showed, on Next job)
- a **second job that is due now** of a tech who is on another one, for its first 15 minutes (after that it is late)

A tech's Today had the first gap too.

## The change

| On Today            | Owner (phone, web)                                                  | Tech (phone)                                     |
| ------------------- | ------------------------------------------------------------------- | ------------------------------------------------ |
| Rest of today       | was "Later today": also the due jobs that have no row anywhere else | was "Later today", same rows                     |
| **Coming up** (new) | taken jobs that start after today, the next 10, "3 more" past those | their own of the week, without the next job      |
| **Do it now** (new) | a button on Coming up and on what is later today                    | the same, and on Next job when it is another day |

The web's schedule already lists every job of today, so there only Coming up and the button on it are new. A job with no
tech stays under Needs you, whatever its day. No job after today: no Coming up card.

## Do it now

The planned time becomes now. A short dialog asks first, as the customer's agreed time goes and a tech may be told:
"Do this job now?", "It is planned for Tue, Dec 29, 3:00 PM. Carlos will be told.", **Do it now** / Keep the time.

- New route `doJobNow`, not `editJob`: a tech may do it on their own job, and only this, never any other time
- Who: the job's tech (`job.update_status`), or who may edit jobs (`job.create` and `job.view_all`)
- Only a job that is `accepted`. The status does not move: On my way is still the person's own press, and only that emails the customer
- `POST /v1/jobs/{jobId}/now` answers only `techNotified`: the app reads its lists again after every answer but `tech_busy`
- Its start already passed: answers the same, changes and tells nothing (a second press)
- Another job of that tech at this time: 409 `tech_busy`; the dialog turns to "Carlos has another job now", with Do it anyway
- The tech gets the same `job_changed` notice as after an edit, unless the tech pressed it. The customer gets nothing
- The app sends the tech it saw (`techId`): another tech now is 409 `job_tech_changed`, so nobody is told by mistake.
  The page holds the dialog, with the job as it was when pressed: a list read again under it never changes the question
- No network: the dialog says so and stays. Nothing is kept to send later: "now" would be wrong by then

## API

`getBoard` gains `comingUp`: `{ jobs: BoardJob[] (10), count }`. The app reads an older API's answer as empty.
Migration `20261227220000_coming_up.sql`, functions only: `jobs.coming_up` (granted to no one) and `jobs.board` with it.
The second PR adds `jobs.do_job_now(business, job, seen_tech, allow_overlap)` for `jovi_api` in its own migration.

## Decisions (Claude, small and reversible)

- Coming up is one list by time with the day in the line, not a card per day: the calendar does that
- "Rest of today" replaces "Later today", as a due job is not later
- A dialog, not Undo: a tech may not set times, so could not undo; and the other tech would get two notices
- Do it now is not offered on a job with no tech: Assign is what it needs first
- The owner is not told when a tech does a job now: Today shows it at once, and the audit log keeps it

## Touches

`supabase/{migrations,tests}`, `packages/shared/src/contract/jobs.ts`, `apps/api/src/modules/jobs`,
`apps/mobile/src/features/{do-now,board,tech-job}`, `apps/web/src/features/dashboard`, both `i18n/en.ts`, `design/v4/today-waiting`.
