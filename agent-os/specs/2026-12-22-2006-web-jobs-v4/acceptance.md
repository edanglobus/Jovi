# Acceptance: web Jobs to v4 (B345)

Each line becomes one test with the same words. "Asks" means the body of `searchJobsTable`. Times
are in the business time zone. Tests: `features/jobs` (node and dom), `packages/ui/src/web`.

## Header, views and search

- [ ] Given the page, then the title is "Jobs" and the line under it "What needs you first, then day by day."
- [ ] Given the page opens, then it asks `searchJobsTable` with `businessId` and `limit` 25, no status, no date and no `needsYou`, and All jobs is picked
- [ ] Given the views, then they are All jobs, Needs you, In progress and Canceled, with no Unpaid
- [ ] Given `needsYouJobs` is 3, then the view reads "Needs you 3"; given 0 or no answer yet, then "Needs you"
- [ ] Given Needs you, In progress or Canceled is picked, then it asks `needsYou: true`, `statuses` accepted, on the way and arrived, or `statuses` canceled
- [ ] Given a Status choice in the Filters drawer, then no view is picked and `needsYou` is not asked; given a view is picked, then the Status choice goes
- [ ] Given the owner types in the search box, then it asks as before: `q` from 2 characters, 250 ms after the last key, in the POST body and never in the URL

## Filter row

- [ ] Given 8 matching jobs of 128, then it reads "Showing 8 of 128 jobs"
- [ ] Given a date, a status, two techs and a payment, then each has its own chip, and its x (named "Remove Dani") drops only that one and asks page one again
- [ ] Given a chip, then "Clear all" shows; when pressed, then chips, view, search text and drill go and the plain list is asked
- [ ] Given no chip, then "Clear all" does not show, also with a view or a search text
- [ ] Given Filters is pressed, then the Filter jobs drawer opens with Date, Status, Technician and Payment, and Reset and "Show 23 jobs" work as before
- [ ] Given Last 7 days is picked on Dec 22, then it asks from the midnight that starts Dec 16 to the midnight that ends Dec 22, also across a clock change
- [ ] Given /jobs?month=2026-11&payment=cash from Insights, then the chip "Cash · November 2026" shows and the ask has the drill's filters; when its x is pressed, then the page is /jobs without them

## Totals and groups

- [ ] Given totals, then the strip shows Jobs, Total, Paid (success) and Still to do, with no Unpaid; under 900 px one line "8 jobs · $930 paid"
- [ ] Given the design's jobs, then the bands are Needs you, Rest of today and Yesterday, in the API's order, each with its count and money ("3 jobs · $565.00")
- [ ] Given no Needs you band, then today's band reads "Today"
- [ ] Given other days, then the band reads "Tomorrow", "Sat, Dec 19", or "Sat, Dec 20, 2025" for another year
- [ ] Given a group cut by the page, when the next page loads, then its rows join the same band, shown once, with the API's numbers for the whole group

## Rows

- [ ] Given a row, then it shows the customer over "Car key · 88 Elm St"; given no customer name, then "Car key · #1042" over the address, and nothing under it when the address is null too
- [ ] Given a late job, then its line is red "Today, 40 min late" from `lateSince`; at 65 minutes "1 h 5 min late", at 24 hours "1 day late"; on another day it starts with that day
- [ ] Given a job with no tech later today, then its line is "Today, in 50 min"; once its start has passed, "Today"
- [ ] Given the page stays open a minute, then the minutes move on without a new ask
- [ ] Given a time that is another day in UTC or in the browser's zone, then the row shows the business's day and time
- [ ] Given each status, then the word and dot are as the table in `shape.md`, and an urgent job adds "Urgent"
- [ ] Given a tech, then the avatar and name show; a removed one reads "Removed person"; an open job with no tech "No tech yet"; a canceled one with no tech "—"
- [ ] Given an open job with a quoted price, then "$150.00" over "Quote"; with none "—"; a done job its amount over "Paid", also $0.00; a canceled job "No charge"
- [ ] Given a long name or address, then it stays on one line cut with "…"

## Row buttons

- [ ] Given a `no_tech` job and `job.assign`, then the row has Assign tech, named "Assign tech to Kevin Brooks"; when pressed, then the job drawer opens on the Choose a tech list for that job and nothing is sent
- [ ] Given that list, when a tech is picked and assigned, then `assignJob` is sent once, the busy check works as before and the jobs are read again
- [ ] Given that list, when Back is pressed, then the job shows in the drawer
- [ ] Given a `late` or `not_closed` job with `techPhone`, then the row has "Call Carlos", a `tel:` link to it, and a click on it does not open the job; given no `techPhone`, then no button
- [ ] Given a job with `needsYou` null, then the row has no button; no row has Mark paid

## Open a job

- [ ] Given a click on a row, or Enter on its open button, then today's job drawer opens for it and the row is marked
- [ ] Given the drawer is open, when Escape or x is pressed, then it closes and the focus is back on the row's open button
- [ ] Given the drawer is open, when another row is clicked, then that job shows
- [ ] Given the drawer's own lines (detail, timeline, resend, choose, cancel, edit, share, correction, close photo), then their tests pass, changed only in how a row is found and which route the list asks

## Show older jobs

- [ ] Given `nextCursor`, when Show older jobs is pressed, then it asks once with that cursor, the rows join under the held ones, the open job stays open, and the note reads "40 of 40 jobs"
- [ ] Given a date filter, then the note reads "8 of 8 jobs from the last 7 days" (this week, this month, last month)
- [ ] Given Last 7 days with no `nextCursor`, when Show older jobs is pressed, then the date chip goes, the other filters stay, and it asks page one with a `limit` of the rows held plus 25, 100 at most
- [ ] Given no `nextCursor` and no Last 7 days, then the button does not show
- [ ] Given older jobs are loading, or a new filter's first answer is, then a press does nothing
- [ ] Given older jobs fail to load, then the held rows stay under a banner, and Try again asks for the same page; given 403 or 404, then no held job shows
- [ ] Given a filter, view or search change after older jobs were loaded, then it asks page one with no cursor and `limit` 25, and the drawer closes

## States and layout

- [ ] Given loading, error, offline, a failed reload, or a time zone not known or failed, then the page shows what it showed before, in the same words
- [ ] Given no match, then "No jobs match these filters" shows in the table's place, with Clear filters when a filter, search text or drill is on; with Last 7 days, Show older jobs stays under it
- [ ] Given 899 px, then each group is a card with the customer, amount, "3:00 PM · in 50 min" (red "1:30 PM · 40 min late"; the day when it is not today), status and the same row button
- [ ] Given 390 px, 900 px and 1440 px (real browser), then the views, search, Filters and chips can all be reached and nothing is cut off

## Permissions

- [ ] Given no `job.assign`, then no row has Assign tech
- [ ] Given `customerName` and `address` null (no `customer.view`), then the row shows the job type and number only
- [ ] Given two businesses with `job.view_all`, then only the first is asked, as before; given none, then "No access to jobs" and nothing is asked
- [ ] Given business A's jobs with older ones loaded, when the business changes to B, then no job, chip, count or cursor of A shows or is asked for B, and the drawer closes
- [ ] Given a late answer for A's older jobs after the change to B, then it does not show

## Shared parts (`packages/ui`)

- [ ] Given `FilterChips`, then the note, chips and clear button show in that order; each x is a button with its `removeLabel` and a hit area of 24 px or more; with no `clear` there is no button
- [ ] Given a row action with `href`, then it is a link with `label`, named `name`, in the table and the cards, and a click on it does not open the row
- [ ] Given `DataTableText` with a long `top` or `bottom`, then each is one line cut with "…" and the whole text is in the page for screen readers

## Old lines this replaces (`2026-12-15-0030-web-jobs-table`)

The test writer changes only these: the table columns and count line, the views Needs dispatch and Paid,
the Status and Technician chips, paging back and ahead (also B158's "pages ahead and back"). Every other old test stays

## Out of scope

- Unpaid view, total, chip color and Mark paid (B373)
- The job panel beside the list, and hiding the button column while it is open (B374). Drawers keep their old look
- Export and a 7 day start (`needs-edan`, see `shape.md`)
- Live refresh of the list: it reads again on focus and after a change, as today
- Closing a tech's job from the web, filters in the URL, the business switch in the sidebar (issue 641)
