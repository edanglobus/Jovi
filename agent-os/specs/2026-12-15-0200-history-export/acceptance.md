# Acceptance: History list and Excel export of the filtered list (B27)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/v0-acceptance.md` "F9, F12" ("The Excel file holds exactly the jobs in the
filtered list, and its totals match the screen") and "Security and permissions";
`reference/product-spec.md` F12, F10 and 8.6 (matrix row "Export to Excel", audit log); ADR 0010.

## Export file (API)

- [ ] Given an owner with jobs, when they export with filters, then the Jobs sheet holds exactly the jobs `searchJobs` lists for the same filters, every page, in the same order
- [ ] Given done jobs of $50.00 and $300.25 and a canceled job, when exported, then `jobs`, `totals` and the Summary sheet equal `searchJobs` totals for the same filters (3 jobs, 35025 cents)
- [ ] Given a done job, when exported, then its row shows date in the business time zone, job type, customer, address, technician, status, payment method and the amount in dollars with 2 decimals
- [ ] Given done jobs of two techs, when exported, then each tech has one line with their jobs and done amount, and they add up to the business total. Per tech lines moved from the Summary sheet to the Per tech sheet (B193, `2026-12-15-1130-export-tech-summary`)
- [ ] Given filters that match no job, when exported, then the file has the header row only and totals are empty
- [ ] Given more than `EXPORT_MAX_JOBS` matching jobs, when exported, then 422 `export_too_large` and no file is built
- [ ] Given an export, when it is done, then one `export.run` audit entry per business in the file is recorded with the caller, and no personal value

## Export errors (API)

- [ ] Given `minAmountCents` above `maxAmountCents`, when exporting, then 400 `validation_failed` with path `maxAmountCents`
- [ ] Given `from` not before `to`, when exporting, then 400 `validation_failed` with path `to`
- [ ] Given no token, when exporting, then 401 `not_signed_in`

## Permissions (API)

- [ ] Given a tech, when they export with no filters, then the file holds only jobs they hold, never another tech's
- [ ] Given a tech's own job closed 24 hours ago or more, when exported, then its customer and address cells are empty
- [ ] Given a user of business A, when they export with or without filters, then the file never holds a job or total of business B
- [ ] Given a user of business A, when they export with `businessId` of business B, then 404 `not_found`
- [ ] Given a person active in two businesses, when they export with no `businessId`, then the file has a Business column and the Summary has one total per business, never added together (per tech lines are on the Per tech sheet since B193)

## Month detail (phone)

- [ ] Given month 2026-11 and business time zone America/Chicago, when the screen loads, then it asks `searchJobs` with `from` 2026-11-01T05:00Z (daylight time) and `to` 2026-12-01T06:00Z (standard time) and statuses done and canceled
- [ ] Given the list answer, when shown, then the header reads "<N> jobs · newest first" from `totals`, and each row shows job type, customer, tech, day and amount
- [ ] Given more pages, when the person scrolls to the end, then the next page loads with `nextCursor`
- [ ] Given the Closed chip, when it is turned off, then the list asks every status
- [ ] Given the filter sheet with Done and Cash picked, when it opens and changes, then "Show N jobs" shows the count for those filters, and Show applies them to the list
- [ ] Given picked filters, when Reset is pressed, then the sheet goes back to the screen's default filters
- [ ] Given no job in the month with the filters, when the screen loads, then it shows the Empty state "No records for this month" with Back to history
- [ ] Given the list fails or the phone is offline, when the screen loads, then it shows the Error or Offline state from the design

## Export (phone)

- [ ] Given the list with filters, when the export button is pressed, then `exportJobs` gets exactly the screen's filters (month, statuses, payment)
- [ ] Given the export answer, when it arrives, then the file "Jovi · Nov 2026 · 142 jobs.xlsx" is written to the cache and the system share sheet opens with the xlsx MIME type
- [ ] Given an empty list, when the screen shows, then the export button is off
- [ ] Given the export fails or the phone is offline, when exporting, then the Export Error (Try again) or Offline state shows and no share sheet opens

## Permissions (phone)

- [ ] Given a tech, when the month screen loads, then the tiles show Revenue and My earnings (no Profit), as B26

## Out of scope

- Months and Settle-ups list, settlement line (B71), past job screen, compare periods, technician
  and amount and custom date filters and search box, close-date filter, ledger moves sheet,
  Storage and background export, job number, PDF. See `shape.md`
