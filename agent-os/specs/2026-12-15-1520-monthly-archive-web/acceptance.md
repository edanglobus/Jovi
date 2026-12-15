# Acceptance: Monthly archive on web (B189, W5b)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec F12 ("Monthly archive (newest first: revenue, profit, jobs, settlement
open/closed)", "Permissions: owner sees all"), F9 ("compare to last month"), 8.6;
`reference/v0-acceptance.md` "F9, F12" (the API counts revenue by close date in the business time
zone; the page shows its numbers) and "Security and permissions". Design:
`design/web/reports-and-payroll` Monthly archive (words, columns, chips); states from
`design/web/07-reports-and-payroll-owner-and-dispatcher`. Logic in plain `.ts` tested in node;
the page with `renderToString`.

## Months (`archive.ts`)

- [x] Given the page opens, when it asks, then `listHistoryMonths` gets the business id and nothing else
- [x] Given `years` 2026 and 2025, when the chips show, then they read "2026", "2025", "All time" in that order
- [x] Given no `year` in the URL search, or a year not in `years`, or a value that is not a year, when the page reads the search, then the newest year is pressed
- [x] Given `year=2025`, when the table shows, then only the 2025 months show, newest first as answered
- [x] Given `year=all`, when the table shows, then every month answered shows, newest first
- [x] Given the owner presses the 2025 chip, when the URL changes, then `year` is 2025 and the chip shows pressed

## Rows (design Monthly archive)

- [x] Given November 2026 with revenue 1842000, profit 987000 and 142 jobs, when its row shows, then it reads "November 2026", "$18,420", "$9,870", "142"
- [x] Given a month with `settlement` open, when its row shows, then it shows the Open pill; given closed, the Closed pill
- [x] Given November revenue 1842000 and October 1640000, when November's row shows, then vs prev. reads "↑ 12%"; given September 1480000 and August 1500000, September reads "↓ 1%"
- [x] Given January 2026 shown under the 2026 chip and December 2025 in the answer, when January's row shows, then vs prev. compares with December 2025
- [x] Given the oldest month, or a month whose month before has revenue 0, when its row shows, then vs prev. reads "—"; given the same revenue as the month before, it reads "Same"
- [x] Given a month with no jobs, when its row shows, then it reads "$0" and "0", not an empty state
- [x] Given the header, when it shows, then it reads "History" and "Every month since you started. Open a month to see its numbers and closed jobs."

## Open a month

- [x] Given the row of November 2026, when it is clicked, then `/insights?month=2026-11` opens
- [x] Given `/insights?month=2026-11`, when This month asks, then `getMonthInsights` gets month 2026-11 and the title reads "November 2026"
- [x] Given `/insights` with no `month` or a `month` that is not `yyyy-mm`, when This month asks, then it asks with no month (the business's current month)
- [x] Given This month, when the owner picks October 2026 in the month menu, then the URL becomes `/insights?month=2026-10`
- [x] Given `/insights/history`, when the sidebar shows, then Insights is marked, and the route renders the History page

## States (design 07)

- [x] Given the months are loading with nothing held, when the page shows, then the loading state and "Calculating revenue…" show
- [x] Given the list failed, when the page shows, then "Reports couldn't load" shows with Try again, and Try again asks again
- [x] Given months were held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above them
- [x] Given months were held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above them
- [x] Given a very large amount or a long month name, when a row shows, then the value stays on one line cut with "…"

## Permissions (display only; the API decides, 8.6)

- [x] Given a person with `analytics.view_all` in two businesses, when the page opens, then the months of the first business by id are asked
- [x] Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows and nothing is asked
- [x] Given business A's months are shown, when the business in view changes to B, then A's months are not kept while B's load
- [x] Given the list answers 403 or 404, when the page shows, then the held months no longer show and the error state shows
- [x] ~~Given the History page, when it shows, then there is no Export to Excel button~~
      Superseded by B211: `agent-os/specs/2026-12-15-1700-archive-export` (the year's jobs)

## Out of scope

- Entry point to History (Full year chip, needs-edan #262), Avg. ticket column, Export to Excel
  on History, header search box, a month's closed jobs list. See `shape.md`
