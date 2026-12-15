# Acceptance: Export to Excel from the web monthly archive (B211)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec F12 ("monthly and yearly archive with Excel export", "what you see is what
you get", "download on web", "Permissions: owner sees all"), 8.6; `reference/v0-acceptance.md`
"F9, F12" and "Security and permissions". Design: `design/web/reports-and-payroll` Monthly
archive (Export to Excel, top right); states from This month (B106). Logic in plain `.ts` tested
in node; the page with `renderToString` and the DOM tests. Reuses `exportJobs` (B27): no API change.

## The ask (`archive.ts`)

- [x] Given business time zone America/New_York and the 2026 chip pressed, when the owner exports, then `exportJobs` gets the business id, from `2026-01-01T05:00:00.000Z`, to `2027-01-01T05:00:00.000Z` and statuses done and canceled, and nothing else
- [x] Given the All time chip pressed, when the owner exports, then `exportJobs` gets the business id and statuses done and canceled, with no from or to
- [x] Given the 2025 chip pressed after 2026, when the owner exports, then the ask holds 2025's bounds, not 2026's
- [x] Given the export answers 1204 jobs for 2026, when the file downloads, then it is named "Jovi · 2026 · 1,204 jobs.xlsx" with the answered MIME type and bytes; given All time and 1 job, "Jovi · All time · 1 job.xlsx"

## Button and banners (`pages/archive-page.tsx`, B106 states)

- [x] Given `export.run` and `job.view_all` in the business, when the History page shows, then the header shows "Export to Excel"
- [x] Given the months are still loading, or the browser is offline, when the page shows, then Export to Excel is off
- [x] Given an export is running, when the button shows, then it reads "Exporting…" and is off, and a second press asks nothing
- [x] Given the export answers 1204 jobs and totals 15240000 for the business, when it is done, then the banner reads "Downloaded 1,204 jobs · $152,400" and "The file is in your downloads."
- [x] Given the export answers 422 `export_too_large`, when it is done, then the banner reads "Too many jobs to export" and "One file holds up to 10,000 jobs." with no Try again
- [x] Given the export fails with another error, when it is done, then the banner reads "Export failed" with Try again, and Try again asks the same year again
- [x] Given a banner after exporting 2026, when the owner presses another chip, then the banner goes

## Permissions (display only; the API decides, 8.6)

- [x] Given a person without `export.run` or without `job.view_all` in the business, when the History page shows, then there is no Export to Excel button
- [x] Given a person with no business giving `analytics.view_all`, when the page shows, then there is no Export to Excel button and nothing is asked
- [x] Given an export banner for business A, when the business in view changes to B, then A's banner goes and Try again never asks with A's id
- [x] Given This month, when the owner exports, then it still asks the month's bounds and names the file as before (shared export hook)

## Out of scope

- A Months sheet in the file, export on Compare periods, a close-date filter, background export
  to Storage, the header search box. See `shape.md`
