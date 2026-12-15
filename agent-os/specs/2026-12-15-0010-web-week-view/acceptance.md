# Acceptance: Web calendar Week view (B146, W2)

Source: product spec F11 ("week view; blocks colored by status; now line"), `reference/v0-acceptance.md`
"F7, F11 Board and calendar" (right time and length, business time zone), and the approved
design `design/web/calendar-week-and-assign/` (Week / Default `188:9141`, Week / Empty
`188:9977`, Day / Error `188:10186`). Logic in plain `.ts` tested in node; the page with
`renderToString`.
Week dates follow the design's 2025 frames (Monday 2025-12-08, Thursday 2025-12-11); in 2026
those days fall on other weekdays. The Today line keeps 2026 (2026-12-17 is a Thursday).

## Week view and switch

- [x] Given the Day view of 2025-12-11, when the owner presses Week, then the calendar from 2025-12-08 with `days` 7 is asked
- [x] Given the Week view, when the owner presses Day, then the calendar of the held day with `days` 1 is asked
- [x] Given the page opens, when it shows, then the Day view shows with Day pressed in the switch
- [x] Given a week calendar from 2025-12-08, when the toolbar shows, then it reads "Dec 8 – 14"; given 2025-12-29, then "Dec 29 – Jan 4"
- [x] Given the Week view of 2025-12-08, when the owner presses the back or ahead arrow, then the week from 2025-12-01 or 2025-12-15 is asked
- [x] Given the business day is 2026-12-17 in America/Chicago, when the owner presses Today in the Week view, then the week from 2026-12-14 is asked

## Week grid (F11, v0-acceptance F7, F11)

- [x] Given a week calendar from 2025-12-08, when the grid shows, then seven day heads read MON 8 to SUN 14 in that order
- [x] Given business today is 2025-12-11, when the week of 2025-12-08 shows, then the THU 11 head is marked today and no other
- [x] Given a job accepted by Mike starting 2025-12-08 09:30 business time for 60 minutes, when the grid shows, then its block is in the MON column from 9:30 to 10:30 and reads the job type and "Mike · 9:30"
- [x] Given a job not taken yet at 15:00, when its block shows, then it reads "Unassigned · 3:00" with the Offered look
- [x] Given a job starting 2025-12-11 23:30 in America/Chicago (05:30 UTC next day), when the week shows, then it is in the THU column, not FRI
- [x] Given two jobs on one day that overlap in time, when the grid shows, then they sit side by side; jobs on different days never share lanes
- [x] Given no job of the week before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given one job on Wednesday 6:30 to 7:30 AM, then they start at 6 AM
- [x] Given an urgent job, when its week block shows, then it is marked urgent

## Now line

- [x] Given the shown week holds today in the business time zone, when the page draws at 14:40 there, then a now line shows in today's column only, with 2:40 on the rail; in another week there is none

## All techs filter

- [x] Given a week with jobs of Mike, Dani and one not taken, when the filter is All techs, then all three show
- [x] Given the owner picks Dani in the filter, when the grid shows, then only Dani's jobs show
- [x] Given Dani is picked, when the owner moves to the next week, then the filter still shows Dani
- [x] Given Mike is picked, when the owner moves to a week whose techs do not list Mike, then the filter goes back to All techs
- [x] Given the Day view, when the toolbar shows, then there is no tech filter

## Open a day

- [x] Given the Week view of 2025-12-08, when the owner clicks the WED 10 head, then the Day view shows and the calendar of 2025-12-10 with `days` 1 is asked

## States (design Week / Empty, Day / Error)

- [x] Given a week with no job, when the page shows, then the grid and toolbar stay and "No jobs this week" shows with "Jobs you create or schedule for Dec 22 – 28 show up here." and Go to this week
- [x] Given the Dani filter and a week with jobs of Mike only, when the page shows, then "No jobs this week" shows
- [x] Given the empty week card, when the owner presses Go to this week, then the week of business today is asked
- [x] Given the calendar failed to load (Day or Week), when the page shows, then the toolbar stays and "Couldn't load the calendar" shows with "Check your connection and try again. Your jobs are safe." and Try again, and Try again asks again
- [x] Given the load error, when the owner presses an arrow, then the next day (or week) is asked
- [x] Given a week was held, when the browser is offline or a reload fails, then the offline or "Couldn't refresh" banner shows above the held week (as the Day view)
- [x] Given the Week view is loading with nothing held, when the page shows, then the loading state shows

## Live

- [x] Given the Week view on screen and the tab visible, when 15 s pass, then the same week is asked again

## Permissions (display only; the API decides)

- [x] Given a person with `job.view_all` in two businesses, when the Week view opens, then it asks the calendar of the first business by id
- [x] Given the week calendar answers 403 or 404 after a week was held, when the page shows, then the held week no longer shows and the error state shows
- [x] Given the week calendar answers 403 or 404, when the toolbar shows, then the tech filter is hidden (no held tech names)
- [x] Given a person with no business giving `job.view_all`, when the page shows, then "No access to the calendar" shows and nothing is asked

## Out of scope

- New job button and job click (B101); assign, move, tech busy, assign error (B147); who is free (B145)
- View and day in the URL or kept between visits (needs a product call)
- Filter in the Day view, drag (V1), Realtime
