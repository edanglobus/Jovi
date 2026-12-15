# Acceptance: Web calendar assign and move (B147, W2)

Sources: backlog B147; product spec F11 (owner day and week view, "overlap warning"), F1 (assign:
"direct assign without accept"), 8.6 ("Create and assign jobs": owner yes, tech no);
`reference/v0-acceptance.md` F2 ("Direct assign gives the job to the tech with no accept
step"), F11 ("Assigning over an existing job shows an overlap warning"); the approved design
`design/web/calendar-week-and-assign/` (Assign tech / Drawer `188:9350`, Tech busy `188:9559`,
Move to another tech / Drawer `188:9768`, Assign tech / Error `188:10395`); the B109 spec
`../2026-12-15-1947-take-back-job/` and issue #333 defaults; the B145 spec
`../2026-12-15-0107-free-techs/`. Examples use the design's frames (Thursday 2025-12-11,
America/New_York). Logic lines are node tests of `assign.ts`; page lines render
`CalendarPanel` (`renderToString`) or the page in happy-dom with a fake `getApi`.

## Open the drawer

- [ ] Given an owner with `job.assign` and a `new` or `offered` job block, when they click it, then the Assign tech drawer opens with the job type as title, the status above it, When ("Today, 5:00–6:00 PM · about 1 hour") and Where (the address), and the free techs of that job are asked once
- [ ] Given an `accepted` or `on_the_way` job block, when the owner clicks it, then the drawer opens titled "Move to another tech" and its tech list is asked the same way
- [ ] Given an `arrived` or `done` job block, when the owner clicks it, then no drawer opens and nothing is asked
- [ ] Given a job block in the Week view, when the owner clicks it, then the same drawer opens for that job
- [ ] Given the drawer is open, when the owner presses Cancel, the close button or Escape, then it closes, the preview goes and nothing is sent

## Tech list

- [ ] Given the free techs answer, when the list shows, then the rows keep the API order (free first, then fewer overlap minutes)
- [ ] Given a free tech with only `freeFrom` 3:10 PM, when the row shows, then it reads the name, "Free from 3:10 PM" and a Free pill; with `freeFrom` and `freeUntil` both null, then "Free all day"
- [ ] Given a free tech with only `freeUntil` 12:15 PM, when the row shows, then it reads "Free until 12:15 PM"; with both 10:30 AM and 1:00 PM, then "Free 10:30 AM–1:00 PM"
- [ ] Given a tech with `overlapMinutes` 30 and a clash 4:30–5:30 PM that is a calendar block, when the row shows, then it reads that block's job type and "4:30–5:30 PM" with an "Overlaps 30 min" pill; a clash not on the calendar reads the time only
- [ ] Given the move drawer, when the list shows, then the tech who holds the job (`current`) reads "Has this job now" with a Now pill and cannot be picked
- [ ] Given the list is loading or fails, when the drawer shows, then the rows show a loading state, or a short reason with Try again that asks the list again
- [ ] Given the assign drawer of an `offered` job, when it shows, then the note under the list reads "Assigning ends the open offer."
- [ ] Given the move drawer of a job held by Dani, when it shows, then the note reads "Dani gets a push. The customer is not messaged."

## Pick and preview

- [ ] Given no tech is picked, when the drawer shows, then the main button reads "Pick a tech" and is off
- [ ] Given the owner picks Dani, when the row is picked, then it is marked, the button reads "Assign to Dani" (move drawer: "Move to Dani")
- [ ] Given the Day view and Dani picked for a 5:00–6:00 PM job, when the grid shows, then a dashed preview block reads the job type and "Dani · 5:00 PM · preview" in Dani's column at 5:00–6:00 PM, and the job's own block stays where it is
- [ ] Given a picked tech who overlaps, when the preview shows, then it reads "overlaps" instead of "preview"
- [ ] Given the Week view, when a tech is picked, then no preview shows (the Week has no tech columns)

## Assign and move

- [ ] Given Dani picked on a `new` or `offered` job, when the owner presses Assign to Dani, then `POST /v1/jobs/{jobId}/assign` is sent once with the business id, Dani's id and `allowOverlap` false
- [ ] Given Mike picked on an `accepted` job held by Dani, when the owner presses Move to Mike, then `POST /v1/jobs/{jobId}/take-back` is sent once with the business id, Mike's id and `allowOverlap` false
- [ ] Given the assign or move answers 200, when it lands, then the drawer closes and the calendar is asked again, so the block shows in the new tech's column
- [ ] Given the button was pressed, when the answer has not come, then the button is off and a second press sends nothing

## Tech busy (409 `tech_busy`, v0-acceptance F11)

- [ ] Given the assign answers 409 `tech_busy` for Mike whose Outlet repair is 4:30–5:30 PM and the job is 5:00–6:00 PM, when it lands, then a dialog reads "Mike is busy then" and says Mike has Outlet repair 4:30–5:30 PM and they overlap by 30 min
- [ ] Given that dialog and Dani, Carlos and Sara free in the list, when it shows, then "Free at 5:00 PM" lists Dani, Carlos and Sara; with no free tech the line does not show
- [ ] Given the dialog, when the owner presses Pick another tech, then it closes, the drawer stays open with no tech picked, and nothing is sent
- [ ] Given the dialog, when the owner presses a free tech's name, then it closes and that tech is picked, and nothing is sent
- [ ] Given the dialog, when the owner presses "Assign to Mike anyway" (move: "Move to Mike anyway"), then the same call is sent again with `allowOverlap` true, and a 200 closes the dialog and the drawer

## Assign error (design Assign tech / Error)

- [ ] Given the assign or move answers another error, when it lands, then the drawer stays open, a "Couldn't assign the job" banner shows a short reason by code, no tech is picked, the button reads "Pick a tech", and the tech list and calendar are asked again
- [ ] Given the answer is 409 `job_not_open` or `illegal_status_change`, when the banner shows, then the reason says the job changed and to check the calendar; given 400 `validation_failed`, then it says that tech can't take jobs now; given 404, then it says the job is no longer there
- [ ] Given the call fails with no answer (network), when it lands, then the same banner shows with Try again, which sends the same call again
- [ ] Given the banner shows, when the owner picks a tech, then the banner goes

## Permissions

- [ ] Given an owner whose shown business does not grant `job.assign`, when they click any job block, then no drawer opens and no free techs, assign or move is asked
- [ ] Given the shown business is A, when the drawer asks free techs, assigns or moves, then every call carries business A's id and the job id from A's calendar
- [ ] Given a free techs, assign or move call that answers 403 or 404, when it lands, then no tech names or job details of the old answer stay on screen beyond the drawer's own job

## Out of scope

- New tech or assigned tech told by push: direct assign and reassign tell no one today (issue
  #333 default); the design's "gets a push right away" and "both get a push" wait for Edan
- Take back after Arrived, and Move to Unassigned (take back with no tech): #333 default and no design
- Job number, customer name, quoted price and "offered to N" in the drawer's header and summary:
  the calendar answer has none of them; needs a small API follow-up (calendar row or free-techs answer)
- Click an empty slot to open New job with tech and time filled: the web New job drawer is not built
- A drawer for arrived, done or canceled jobs; drag to move (V1)
