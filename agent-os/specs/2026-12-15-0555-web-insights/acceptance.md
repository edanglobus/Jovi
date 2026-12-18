# Acceptance: Insights on web, This month and Excel export (B106, W5)

Sources: product spec F9 ("This month" with month picker and compare to last month; top numbers:
revenue, business profit, jobs, average per job, cancel rate), F12 ("Excel export on every
filtered list, month ...: download on web") and 8.6 ("Monthly analytics: owner full";
"Export to Excel"); `reference/v0-acceptance.md` "F9, F12" (revenue by the business time zone,
canceled only in the cancel rate, the Excel file holds exactly the jobs of the list and its
totals match). Designs: `design/web/reports-and-payroll` This month (numbers, words) and
`design/web/07-reports-and-payroll-owner-and-dispatcher` (states). The API decides every number
(B26, B27); these lines test what the page asks and shows. Logic in plain `.ts` tested in node;
the page with `renderToString`.

## Month (product spec F9)

- [ ] Given the page opens, when it asks the month, then `getMonthInsights` gets the business id and no month, and the title reads the answer's month ("November 2026")
- [ ] Given the answer's month 2026-12, when the month chip opens, then it offers December 2026 and the 11 months before it, newest first
- [ ] Given the owner picks October 2026, when the month is asked, then `getMonthInsights` gets `month` 2026-10, the title reads "October 2026", and the menu still starts at December 2026
- [ ] Given `monthChoices` and `monthBounds` in `@jovi/shared`, when the phone's insights and history use them, then their tests still pass (moved, not copied)

## Tiles (product spec F9 top numbers, compare to last month)

- [ ] Given revenue 1842000, profit 987000, 142 jobs done, average 12972 and cancel rate 420, when the tiles show, then they read Revenue "$18,420", Business profit "$9,870", Jobs "142", Avg. ticket "$130", Cancel rate "4.2%"
- [ ] Given last month's revenue 1644600 and this month's 1842000, when the Revenue tile shows, then its change line reads "↑ 12% vs Oct"
- [ ] Given last month's revenue 0 or a profit of null, when the tile shows, then it has no change line
- [ ] Given 133 jobs last month and 142 now, when the Jobs tile shows, then it reads "↑ 9"; given an average $4 higher, Avg. ticket reads "↑ $4"
- [ ] Given a cancel rate of 340 last month and 420 now, when the tile shows, then it reads "↑ 0.8 pt" marked as bad news; given a drop, it reads "↓" marked as good news
- [ ] Given the same value in both months, when a tile shows, then it reads "Same as Oct"
- [ ] Given average and cancel rate null (no job closed), when the tiles show, then they read "—"

## Export to Excel (v0-acceptance F12, product spec F12)

- [ ] Given month 2026-11 in America/Chicago, when Export to Excel is pressed, then `exportJobs` gets `businessId`, `from` 2026-11-01T05:00:00.000Z, `to` 2026-12-01T06:00:00.000Z and `statuses` done and canceled, the same filters as the phone's month list
- [ ] Given an answer of 142 jobs and a total of 1842000, when it arrives, then a file "Jovi · Nov 2026 · 142 jobs.xlsx" with the xlsx MIME type and the answer's bytes is downloaded, and the banner reads "Downloaded 142 jobs · $18,420.00"
- [ ] Given a download, when it is done, then the object URL is freed and the link is removed from the page
- [ ] Given an export is running, when the page shows, then the button reads "Exporting…" and is off, so a second press asks nothing
- [ ] Given the answer 422 `export_too_large`, when it arrives, then nothing downloads and the banner says too many jobs, naming the 10,000 limit
- [ ] Given another export failure, when it arrives, then nothing downloads and the "Export failed" banner shows with Try again, which asks again with the same filters
- [ ] Given the browser is offline, when the page shows, then Export to Excel is off

## States (design 07 Loading, Empty, Error, Offline, Long content)

- [ ] Given the month is loading with nothing held, when the page shows, then five skeleton tiles and "Calculating revenue…" show
- [ ] Given no job done or canceled in the month, when the page shows, then "No collected revenue in this period" shows with Change date range, which opens the month menu, and Export to Excel stays on
- [ ] Given the month failed to load, when the page shows, then "Reports couldn't load" shows with Try again, and Try again asks again
- [ ] Given numbers were held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held numbers
- [ ] Given numbers were held, when a reload fails with another code while online, then a "Couldn't refresh" banner shows above them
- [ ] Given a very large amount, when a tile shows, then the value stays on one line cut with "…"
- [ ] Given the `/insights` route, when it renders, then it shows the insights page, not "Coming soon"

## Permissions (display only; the API decides, 8.6)

- [ ] Given a person with `analytics.view_all` in two businesses, when the page opens, then it asks the month and exports with the first business by id
- [ ] Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows and nothing is asked
- [ ] Given business A's numbers are shown, when the business in view changes to B, then A's numbers are not kept while B's load
- [ ] Given A's export failed, when the business in view changes to B, then A's banner is gone and B's page cannot send A's export again
- [ ] Given a person with `analytics.view_all` but not both `export.run` and `job.view_all`, when the page shows, then Export to Excel does not show and nothing is exported (the export scopes by job view-all, so its totals match the screen, v0-acceptance F12)
- [ ] Given the month answers 403 or 404, when the page shows, then the held numbers no longer show and the error state shows

## Out of scope

- Monthly archive, compare periods, full year, balances and settlements (B102), highlights,
  6-month revenue, profit by job type, by technician, breakdowns by city or area, payment
  method, lead source and day or hour (F9), the "summary per tech" Excel sheet (F12), new
  reviews, click to open filtered jobs, close-date filter, export on the Jobs page, technician
  payroll (Edan #220: tech share from the ledger, no hours x rate; row B235). See `shape.md`
