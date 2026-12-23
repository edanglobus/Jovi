# Shape: one word per job status, and no "late" before the start (B481, B482)

The words and dots are the table in `agent-os/specs/2026-12-23-0651-calendar-customers/shape.md` ("One
word per status"), approved by Edan on 2026-12-23. Picture: `design/v4/calendar-customers/status-words.png`.
No API route, status value, table or migration changes.

## One shared list

`packages/shared/src/status-words.ts`, exported from `@jovi/shared`:

- `statusTexts`: i18n entries `status.needs_tech`, `status.accepted`, `status.on_the_way`,
  `status.arrived`, `status.done`, `status.canceled`, and `status.on_the_way_for`
  ("On the way for {time}"). Both `en.ts` files spread it once and define none of these keys themselves
- `statusWord(status: JobStatus)`: `needs_tech` for `new` and `offered`, else the status itself. Screens
  call ``t(`status.${statusWord(job.status)}`)``; the Excel export reads `statusTexts`
- `statusDot(status: JobStatus)`: `{ tone, hollow? }`, tone one of the Badge's five. needs_tech warning,
  accepted neutral, on_the_way info and hollow, arrived info, done success, canceled error
- `lateNote(job, now)`: see "Not late before the start" below

`Badge` (web and phone, `@jovi/ui`) gets `hollow`: a ring in the tone's color. `StatusLook` and
`statusLook` in `calendar.ts` go away: blocks and legends use the status word.

## Every place that says a status today

| App   | Place                                               | Says today                                              | After                                                       |
| ----- | --------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| Web   | Jobs table (`jobs/table.ts`)                        | the six words, own list; no ring                        | shared list, ring                                           |
| Web   | Job panel, customer and tech drawers (`headStatus`) | Offered                                                 | Needs a tech; the panel's banner keeps "Offered to 2 techs" |
| Web   | Job panel history (`jobs/detail.ts`)                | Back to Unassigned; Offered; status words               | Needs a tech again; Offered; shared words                   |
| Web   | Jobs view "In progress"                             | also asks for `accepted`                                | On the way and Arrived only                                 |
| Web   | Today, schedule (`dashboard/today.ts`)              | Scheduled, In progress                                  | Accepted, On the way, Arrived                               |
| Web   | Today, Needs you                                    | "no tech yet"                                           | Needs a tech, then "offered to 2 techs"                     |
| Web   | Calendar column, week line, empty text              | Unassigned                                              | Needs a tech                                                |
| Web   | Calendar legend                                     | Scheduled, In progress, Closed, Offered                 | Accepted, Arrived, Done, Needs a tech                       |
| Web   | Calendar assign drawer                              | New, Offered                                            | Needs a tech; "offered to 2" stays a note                   |
| Web   | Turn off a tech (Team)                              | "2 open jobs go back to Unassigned"                     | "2 open jobs will need a tech again"                        |
| Phone | Today board rows                                    | on the way, on site, accepted (small letters)           | shared words                                                |
| Phone | Today board, waiting card                           | "No tech yet · 4 min"                                   | "Needs a tech · 4 min"                                      |
| Phone | Today board, section with taken jobs                | In progress, "Techs working right now" (has `accepted`) | With a tech, "Techs have these jobs now"                    |
| Phone | Today board, Closed today                           | Closed today                                            | stays: done and canceled together                           |
| Phone | Job actions sheet (`board/cancel.ts`)               | as the board rows                                       | shared words                                                |
| Phone | Calendar column and legend                          | Unassigned, Scheduled, In progress, Closed, Offered     | as the web calendar                                         |
| Phone | Owner's job                                         | Unassigned, Unassigned again, Sent to techs, On site    | Needs a tech, Arrived; the banner says who gave it back     |
| Phone | Past job timeline                                   | Back to Unassigned; Closed; Closed · receipt sent       | Needs a tech again; Done; Done · receipt sent               |
| Phone | Customer card                                       | Open                                                    | the job's own word                                          |
| Phone | Tech's job, saved offline, not sent                 | Accepted, On the way, Arrived, own list                 | shared list                                                 |
| Phone | Tech's schedule                                     | Scheduled, Working                                      | Accepted, On the way, Arrived                               |
| Phone | Give job back                                       | "goes back to Unassigned"                               | "will need a tech again"                                    |
| API   | Excel export (`export-jobs.ts`)                     | New, Offered, own list                                  | shared list                                                 |

Checked, no change:

- Invoice and estimate PDFs and pages, receipt and review emails: no job status. The customer's "is on the
  way" email is a sentence with the same word
- Notices ("Job closed", "Job stuck") and the evening push ("3 open · 1 stuck") tell events or counts
- Filters named Open and Closed (web Jobs, phone Search and History) are groups of statuses, as In progress
- Buttons: I'm on my way, I've arrived, Close job. "Customer canceled" is a reason
- "Unassigned" in Insights and in the export's Per tech sheet names the tech of jobs with none, also done
  ones. It is not a status

## Not late before the start (B482)

`lateSince` stays as the API answers it (`jobs.late_since`): 60 minutes on the way makes a job need the
owner, and before the start it counts from when the tech left. The wrong part is the word, so the apps fix it.

`lateNote({ status, start, lateSince }, now)` answers:

- `null` when `lateSince` is null
- `{ kind: "on_the_way", since: lateSince }` when the status is `on_the_way` and `start` is after `now`
- else `{ kind: "late", since }`, the later of `lateSince` and `start`. So a page open while the start
  passes says "1 min late" at once, never the drive's time

| Place                        | Today                     | Before the start                             | After the start |
| ---------------------------- | ------------------------- | -------------------------------------------- | --------------- |
| Web Jobs, When, wide         | Today, 4 h 46 min late    | Today · On the way for 4 h 46 min, not red   | as today        |
| Web Jobs, When, under 900 px | 9:00 PM · 4 h 46 min late | 9:00 PM · On the way for 4 h 46 min, not red | as today        |
| Web Today, Needs you         | Mike is 4 h 46 min late   | Mike · On the way for 4 h 46 min             | as today        |

The board's job has no `start`: use `scheduledAt`, and with none the job started when made (late, as today).
The phone reads no `lateSince` and shows no "late" today, so nothing there is wrong to fix. Phone Jobs
(B505) and the calendars (B504, B506) use `lateNote` when they add the note.

## Autopilot defaults (Edan can change)

- A job on the way over 60 minutes before its start stays in Needs you with its Call button
- The web's In progress view no longer holds accepted jobs, as the approved table says. They are in All
  jobs and under the Open filter
- The history tells what happened, so it keeps "Created" and "Offered"
- Calendar blocks keep their colors; the v4 calendars (B504, B506) redraw them. Legend order: Needs a
  tech, Accepted, On the way, Arrived, Done
- The two filled pills on the phone (tech's schedule, customer card) become the Badge: dot and word

## Web text and size

PR 815 splits the web's `en.ts` at the same time. Here it gets one import and one spread, loses the words
the list replaces, and gets one other new key: the history's "Offered", which was `status.offered`. `StatusPill`, used nowhere, goes; `Pill` stays.
