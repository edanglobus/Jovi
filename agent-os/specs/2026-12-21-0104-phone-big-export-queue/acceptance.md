# Acceptance: phone Export to Excel for big exports (B302)

Each line becomes one test with the same words. Tests are written before code. IDs `PQ<n>`.

## Choose instant or queued (Month detail)

- [ ] PQ1. Given Month detail with filters F and list totals of 2,000 jobs
      (`EXPORT_INSTANT_MAX_JOBS`) or less, when the owner presses Export to Excel, then
      `exportJobs` is called with F as before and nothing is queued (B27 states unchanged)
- [ ] PQ2. Given list totals of 2,480 jobs, when the owner presses Export to Excel, then
      `queueJobsExport` is called once with a new uuid id and exactly the body `exportJobs`
      would get (`exportRequest(ctx, F)`, with `businessId`), and `exportJobs` is not called
- [ ] PQ3. Given the totals span two lines (two businesses' rows), when the count is read, then
      it is their sum (`totalJobs`)

## Building sheet

- [ ] PQ4. Given the queue answers 202, when shown, then a sheet shows the XLSX tile, "Jovi ·
      Nov 2026 · 2,480 jobs.xlsx", "Building your file…" and "Big exports are built in the
      background. We'll send you a notice when the file is ready, usually in a few minutes. You
      can leave this screen." with an OK button, and no share sheet opens
- [ ] PQ5. Given the building sheet, when the owner presses OK, then the sheet closes and Month
      detail shows with its filters kept and Export to Excel on
- [ ] PQ6. Given the queue fails with a network error or a 5xx, when shown, then the export
      failed state shows with Try again, and Try again sends the same id and filters again
- [ ] PQ7. Given the export failed state after a queue error, when the owner goes back and
      presses Export to Excel again, then a new id is sent
- [ ] PQ8. Given the queue answers 422 `export_too_large`, when shown, then the export failed
      state shows, as for the instant export
- [ ] PQ9. Given the queue answers 429 `too_many_exports`, when shown, then the failed state
      says "Up to 3 files build at once. Try again when one is ready."
- [ ] PQ10. Given the queue answers 403 `permission_denied`, when the export runs, then
      `exportJobs` is called with the same filters and its file opens in the share sheet as
      today
- [ ] PQ11. Given the phone is offline, when the owner presses Export to Excel with 2,480 jobs,
      then the offline state shows and nothing is queued

## Export ready in Notifications

- [ ] PQ12. Given an `export_ready` row whose export is `ready` with 2,480 jobs, when the inbox
      shows, then the row reads "Your export is ready" and "2,480 jobs · tap to open", with its
      time and unread dot as other rows
- [ ] PQ13. Given an `export_ready` row, when its export is read, then `getExport` gets the
      row's `exportId` and the row's own `businessId`
- [ ] PQ14. Given a ready row, when the owner taps it, then it is marked read, `getExport` is
      asked again, the file at `link.url` is downloaded to the cache as "Jovi · Dec 21, 2026 ·
      2,480 jobs.xlsx" and the share sheet opens with the Excel mime type
- [ ] PQ15. Given an `export_ready` row whose export is `expired`, when the inbox shows, then
      it reads "Export expired" and "Files are kept 7 days", and a tap marks it read and opens
      nothing
- [ ] PQ16. Given `getExport` answers 404 or 403 for a row, when the inbox shows, then the row
      reads "This file is no longer available", and a tap opens nothing
- [ ] PQ17. Given the tap's `getExport` answers with no link, when shown, then the row reads
      "Export expired" (state `expired`) or "This file is no longer available" (any other
      state), and nothing downloads
- [ ] PQ18. Given the tap's `getExport` answers 503 `storage_unavailable`, the download fails or
      the phone is offline, when shown, then "We couldn't get the file. Try again." shows once
      and a new tap tries again
- [ ] PQ19. Given the row's export read has not answered or failed, when the inbox shows, then
      the row reads "Your export is ready" and the business name, and a tap still tries to open
      the file
- [ ] PQ20. Given a download fails, when it is logged, then the log has a fixed message and the
      export id only, never the link
- [ ] PQ21. Given rows of other categories, when the inbox shows, then they read and tap as
      before (B74 unchanged)

## Permissions

- [ ] PQ22. Given a person in business A and an `export_ready` row of business B, when its
      export is read, then the businessId sent is B's (the row's), never the active business
- [ ] PQ23. Given a person without `export.run` with 2,480 jobs in the month, when they export,
      then the queue's 403 falls back to `exportJobs` and they get today's answer (the API
      decides what the file holds)
- [ ] PQ24. Given another person's or business's export id, when `getExport` answers 404, then
      no link is used and the row reads "This file is no longer available"

## Out of scope

See `shape.md` "Out of scope": Export again and failed rows (needs-edan issue #551, as B303),
the period label, year, Compare and settlement exports, opening from the push itself, a list of
past exports, polling, B304.
