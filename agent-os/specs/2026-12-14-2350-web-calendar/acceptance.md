# Acceptance: Web calendar (B104, W2)

Source: product spec F11 (owner day view with a column per tech plus Unassigned, blocks colored
by status, "now" line), `reference/v0-acceptance.md` "F7, F11 Board and calendar" (a scheduled
job in the tech's column at the right time and length; a job not taken under Unassigned; days by
the business time zone), the approved design `design/web/dispatch-board/` (Day by technician)
with the state frames of `design/web/02-dispatch-board-owner-and-dispatcher/`, and ADR 0016.
Logic in plain `.ts` tested in node; the page with `renderToString`.

## Shared calendar time (moved from the phone)

- [ ] Given a job starting 2026-12-11 23:30 in America/Chicago, when it is placed on 2026-12-11, then it starts at minute 1410 of that day, not on the next day
- [ ] Given the phone's calendar file after the move, when its tests run, then they pass unchanged
- [ ] Given two jobs of one column that overlap in time, when lanes are worked out, then each gets its own lane and both share the width; touching jobs (one ends 10:00, next starts 10:00) share one lane

## Day grid (v0-acceptance F11)

- [ ] Given a calendar with techs Carlos and Dani and no jobs, when the page shows, then the columns read Unassigned, Carlos, Dani in that order
- [ ] Given a job accepted by Dani at 10:00 business time for 60 minutes, when the page shows, then its block is in Dani's column from 10 AM to 11 AM with the job type name and address
- [ ] Given a job not taken yet (new or offered), when the page shows, then it is in the Unassigned column with the Offered look
- [ ] Given jobs accepted, on the way, arrived and done, when their blocks show, then they have the Scheduled, On the way, In progress and Closed looks, and the legend lists the five looks
- [ ] Given no job before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given a job 6:30 to 7:30 AM, then the hours start at 6 AM
- [ ] Given an urgent job, when its block shows, then it is marked urgent

## Day and now (business time zone)

- [ ] Given the shown day is today in the business time zone, when the page draws at 14:40 there, then a now line shows at 2:40 PM with the time; on another day there is none
- [ ] Given a calendar for 2026-12-10, when the toolbar shows, then it reads "Thursday, Dec 10" whatever the browser's time zone
- [ ] Given the back or ahead arrow, when the owner presses it, then the calendar for the day before or after is asked
- [ ] Given the business day is 2026-12-15 in America/Chicago and the browser's day is 2026-12-16, when the owner presses Today, then 2026-12-15 is asked

## Live

- [ ] Given the calendar is on screen and the tab visible, when 15 s pass, then it is asked again
- [ ] Given the tab is hidden, the owner left the page, or the last answer was 403 or 404, when time passes, then it is not asked again

## States (design 02 Loading, Error, Empty, Offline)

- [ ] Given the calendar is loading with nothing held, when the page shows, then the loading state shows
- [ ] Given the calendar failed to load, when the page shows, then "Calendar couldn't load" shows with Try again, and Try again asks again (B146 changed it to the design 188:10186: toolbar stays, "Couldn't load the calendar" and its body)
- [ ] Given a day was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held day
- [ ] Given a day was held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above the held day
- [ ] Given no job on the asked day, when the page shows, then "No jobs scheduled for Thursday" shows with its body and no Create job button

## Permissions (display only; the API decides)

- [ ] Given a person with `job.view_all` in two businesses, when the page opens, then it asks the calendar of the first business by id with `days` 1
- [ ] Given the calendar answers 403 or 404 after a day was held, when the page shows, then the held day no longer shows and the error state shows
- [ ] Given a person with no business giving `job.view_all`, when the page shows, then "No access to the calendar" shows and nothing is asked
- [ ] Given the `/calendar` route, when it renders, then it shows the calendar page, not "Coming soon"

## Out of scope

- Overlap warning dialog on web and any assign action: no web frame (needs-edan; API rule ships in B23). Proposed row W2b
- Week view on web (no web Week frame), slot click to create, block click to open, New job button (B101)
- Drag, filters, map, unassigned queue list; amount and area on blocks (route change); Realtime
