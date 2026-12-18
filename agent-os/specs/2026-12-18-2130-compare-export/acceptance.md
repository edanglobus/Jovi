# Acceptance: Compare periods export and Full year chip (B239)

Sources: Edan's answer on issue 262 (2026-12-18: Full year chip opens the archive's year view;
one .xlsx with a summary sheet and one jobs sheet per month; small design bits follow the
existing style); product spec F9, F12, 8.6; `reference/v0-acceptance.md` F9/F12 (business time
zone, canceled not in revenue, the file matches the screen); design
`design/web/reports-and-payroll` Compare periods. The API decides every number; the web only shows.

## Export file (API, `exportCompare`)

- [ ] CE1. Given months 2026-11 and 2025-11 with jobs, when the compare export is asked, then the file has three sheets in order: "Summary", "Jobs Nov 2026", "Jobs Nov 2025"
- [ ] CE2. Given both months' numbers, when the Summary sheet is built, then it has columns Month, Revenue, Business profit, Jobs, Avg. ticket, Cancel rate (%) and rows "Nov 2026", "Nov 2025", "Difference", each month's values equal to `getMonthInsights` for that month (money in dollars with the money format, 420 basis points as 4.2)
- [ ] CE3. Given revenue $18,420 vs $12,950, jobs 142 vs 104 and cancel rate 4.2% vs 5.9%, when the Summary is built, then the Difference row reads 5470, 38 and -1.7 (A minus B in each column's unit)
- [ ] CE4. Given a month with no done or closed job (average and cancel rate null), when the Summary is built, then those cells are empty and so are their Difference cells
- [ ] CE5. Given done and canceled jobs in each month and an open job, when the export is built, then each jobs sheet holds exactly that month's done and canceled jobs in the jobs export's columns and order, and the open job is in neither
- [ ] CE6. Given a job closed at 23:30 on the 31st in the business time zone, when that month is exported, then the job is in that month's sheet, not the next
- [ ] CE7. Given the export is answered, then `jobs` is the number of rows in both jobs sheets, `totals` is one line for the business with those jobs and their done amount, and `month` and `with` echo the body
- [ ] CE8. Given an export, when it is answered, then one `export.run` audit row is written with only the job count, no names or amounts
- [ ] CE9. Given the two months hold more than `EXPORT_MAX_JOBS` jobs together, when the export is asked, then the answer is 422 `export_too_large` and no file and no audit row
- [ ] CE10. Given `month` equal to `with`, or a month that is not `yyyy-mm`, when the export is asked, then the answer is 400 `validation_failed`

## Web (`/insights/compare`)

- [ ] CE11. Given the owner may export (`export.run` and `job.view_all`), when Compare shows, then "Export to Excel" shows in the page header; without either, it does not show
- [ ] CE12. Given months 2026-11 and 2025-11, when Export to Excel is pressed, then `exportCompare` gets the business id, month 2026-11 and with 2025-11, the bytes download as "Jovi · Nov 2026 vs Nov 2025 · 246 jobs.xlsx", and the banner reads "Downloaded 246 jobs · $31,370.00"
- [ ] CE13. Given an export is running, when the page shows, then the button reads "Exporting…" and is off, and a second press starts no second run
- [ ] CE14. Given the export failed, when the page shows, then the "Export failed" banner shows with Try again, which asks again with the same months; given 422, then the "Too many jobs" banner shows without Try again
- [ ] CE15. Given the browser is offline, the page is loading, or both months are the same, when the page shows, then Export to Excel is off
- [ ] CE16. Given a finished export of 2026-11 vs 2025-11, when the owner picks another month, then its banner is gone
- [ ] CE17. Given month A is 2026-11, when the chips show, then a "Full year" chip shows after "Same month last year", is never pressed, and links to "/insights/history?year=2026"
- [ ] CE18. Given month A is 2025-03 and B is 2026-03, when Full year is pressed, then the archive opens at year 2025

## Permissions

- [ ] CE19. Given a tech (no `analytics.view_all` or no `job.view_all`), when they ask `exportCompare`, then they get 403 `permission_denied` and no file
- [ ] CE20. Given a person without `export.run`, when they ask `exportCompare`, then they get 403 `permission_denied`
- [ ] CE21. Given an owner of business A, when they ask `exportCompare` for business B, then they get 404 and nothing of B
- [ ] CE22. Given businesses A and B with jobs in the same months, when A's compare export is built, then no sheet holds B's jobs or numbers
- [ ] CE23. Given an owner whose `analytics.view_all` was removed after the token was issued (the month read answers scope own), when they ask `exportCompare`, then they get 403 and no file
- [ ] CE24. Given A's export banner shows, when the business in view changes to B, then A's banner is gone

## Out of scope

- A two-year view inside Compare, PDF, custom ranges, more than two months, a Per tech sheet,
  a live `export.run` check in the database, background export to Storage. See `shape.md`
