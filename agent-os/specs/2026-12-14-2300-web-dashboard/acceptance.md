# Acceptance: Web dashboard (B100, W1)

Source: product spec F7 ("Owner home ... Card: status, tech, time elapsed, amount. Daily revenue
and how much cash techs hold. Same screen on the owner web"), `reference/v0-acceptance.md`
"F7, F11 Board and calendar" and "F3 Statuses" (board within 5 seconds) and "F5" (balance from
ledger rows), the approved design `design/web/01-dashboard-owner-and-dispatcher/` (Default,
Empty, Loading, Error, Offline) and ADR 0016. Page logic is plain `.ts` in
`features/dashboard`, tested in node; the page is checked with `renderToString`.

## Stat cards

- [ ] Given a board with revenue 128064 cents, when the dashboard shows, then "Revenue today" reads "$1,280.64"
- [ ] Given a board with 1 job new, 1 offered, 2 taken, 1 later today and 3 closed (2 done, 1 canceled), when the dashboard shows, then "Jobs today" reads 8 with "2 done · 2 moving · 2 waiting"
- [ ] Given two not taken jobs made 4 and 12 minutes ago, when the dashboard shows, then "Unassigned" reads 2 with "Oldest 12 min"
- [ ] Given no not taken job, when the dashboard shows, then "Unassigned" reads 0 with no oldest line
- [ ] Given balances of -41650, -18000, +6300 and 0 cents and `balance.view_all` in the token, when the dashboard shows, then "Cash techs hold" reads "$596.50" with "From 2 techs"
- [ ] Given no balance below zero, when the dashboard shows, then "Cash techs hold" reads "$0.00" with no "From" line
- [ ] Given a token without `balance.view_all` in the business, when the dashboard shows, then there is no "Cash techs hold" card and `/v1/balances` is not asked

## Lists

- [ ] Given not taken jobs in Open now, when the dashboard shows, then "Needs attention" lists them oldest first with the job type and "Offered to N techs · M min"
- [ ] Given a not taken job with no open offer, when its row shows, then it reads "No tech yet · M min"
- [ ] Given an urgent job, when its row shows, then it is marked urgent
- [ ] Given no not taken job, when "Needs attention" shows, then it reads "Nothing needs you right now"
- [ ] Given taken, later today and closed jobs, when "Team jobs today" shows, then it lists them in that order with job type, technician, status pill and the amount for done jobs only
- [ ] Given a job no tech took, when its table row shows, then the technician reads "No tech yet"
- [ ] Given minutes since a time, when a row shows, then it reads "4 min" under an hour and "1 h 5 min" after, and never below 0

## Business day (v0-acceptance F7)

- [ ] Given a board with day 2026-12-15 and time zone America/Chicago, when the browser's own day is 2026-12-16, then the header reads "Tue, Dec 15, 2026"

## Live (v0-acceptance F3: within 5 seconds)

- [ ] Given the dashboard is on screen and the tab is visible, when time passes, then the board is asked again within 5 seconds
- [ ] Given the tab is hidden or the person leaves the dashboard, when time passes, then the board stops asking

## States (design 01 Empty, Loading, Error, Offline)

- [ ] Given the board is loading with nothing held, when the dashboard shows, then the loading state shows
- [ ] Given the board failed to load, when the dashboard shows, then "Dashboard couldn't load" shows with Try again, and Try again asks again
- [ ] Given the browser is offline or the API answers `service_unavailable`, when a board was read before, then the offline banner shows above the held board
- [ ] Given no job today and no tech holding cash, when the dashboard shows, then "No activity today" shows in place of the cards and lists
- [ ] Given `balance.view_all` and balances still loading, when the board is empty, then the loading state shows (never "No activity today" before balances answer)
- [ ] Given balances that fail to load, when the dashboard shows, then the "Cash techs hold" card reads "Couldn't load" (not hidden) and the page is not empty
- [ ] Given a board was held, when a reload fails with any code but 403/404 while online, then a "Couldn't refresh" banner with Try again shows above the held board
- [ ] Given the dashboard stays on screen with unchanged data, when a minute passes, then "M min" counts move on

## Permissions (display only; the API decides)

The API side of the balances gate lives in the DB: `/v1/balances` returns only the caller's own
row unless they have `balance.view_all`.

- [ ] Given a person with `job.view_all` in two businesses, when the dashboard opens, then it asks the board of the first business by id
- [ ] Given the board answers 403 or 404 after a board was held, when the dashboard shows, then the held board no longer shows and the error state shows
- [ ] Given a person with no business giving `job.view_all` (AuthGate sends them to the phone app page first, so only a race reaches it), when the dashboard shows, then "No access to the dashboard" shows, not "Dashboard couldn't load", and no board is asked
- [ ] Given the `/` route, when it renders, then it shows the dashboard page, not "Coming soon"

## Out of scope

- Revenue MTD, Jobs done, Avg ticket, prior period, Revenue chart, date range and technician filters (analytics, B106)
- Missed calls, calls in Needs attention (no calls route)
- On duty / who is free, cash per tech by name (member list route, B79 and B89)
- Job number and customer on rows (board route leaves them out; change in `jobs.ts`: new backlog row)
- Search, Ask Jovi, New job button, job drawer (B101), Open dispatch board (B104), business picker (B80, B41)
- Supabase Realtime: the page polls every 4 s (B122, `2026-12-14-2359-web-live-board`, adds it)
- Business city after the date in the header (board route has no city)
- The Amount column comes from F7 ("Card: status, tech, time elapsed, amount"), not the design's table
