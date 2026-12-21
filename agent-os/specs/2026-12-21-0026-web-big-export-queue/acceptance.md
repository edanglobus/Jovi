# Acceptance: web Export to Excel for big exports (B303)

Each line becomes one test with the same words. Tests are written before code. IDs `WQ<n>`.

## Choose instant or queued

- [x] WQ1. Given This month with filters F, when the owner presses Export to Excel, then one
      `searchJobs` call with F and `limit` 1 reads the count first
- [x] WQ2. Given the count is 2,000 (`EXPORT_INSTANT_MAX_JOBS`) or less, when the export runs,
      then `exportJobs` is called as before and nothing is queued (B106 states unchanged)
- [x] WQ3. Given the count is 2,480, when the export runs, then `queueJobsExport` is called once
      with a new uuid id and the same filters F, and `exportJobs` is not called
- [x] WQ4. Given History with year 2026 and 2,480 matching jobs, when the owner presses Export
      to Excel, then `queueJobsExport` gets the year's filters (`archiveExportBody`)
- [x] WQ5. Given the count read fails, when the export runs, then the "export failed" banner
      shows with Try again and nothing is queued

## Building state

- [x] WQ6. Given a queued export (202 `building`), when the page shows, then the button reads
      "Building file…" and is off, and an info banner reads "Building your Excel file · 2,480
      jobs" with "Big exports are built in the background. We'll tell you in Notifications when
      it's ready, usually in a few minutes. You can keep working."
- [x] WQ7. Given a queued export, when the tab is visible, then `getExport` is asked every
      `EXPORT_POLL_MS` with its id and businessId, and not while the tab is hidden
- [x] WQ8. Given `getExport` answers `ready`, when the poll reads it, then the banner goes, the
      button is back on, polling stops and the notifications list is read again
- [x] WQ9. Given `getExport` answers `failed` (or `expired`), when the poll reads it, then an
      error banner "Export didn't finish" shows with Try again, and Try again queues the same
      filters with a new id
- [x] WQ10. Given the queue POST fails with a network error, when the owner presses Try again,
      then the same id is sent again
- [x] WQ11. Given the queue answers 422 `export_too_large`, when shown, then the "too large"
      banner shows as for the instant export, with no Try again
- [x] WQ12. Given the queue answers 429 `too_many_exports`, when shown, then an error banner
      says up to 3 files build at once and to try again when one is ready
- [x] WQ13. Given a queued 2026 export on History, when the owner picks the 2025 chip, then the
      2026 banner is not shown and the 2025 export button is on; back on 2026 the building
      banner shows again
- [x] WQ14. Given a queued export in business A, when the page changes to business B or
      remounts, then B shows no banner of A, and back on A the building banner shows
- [x] WQ15. Given the browser is offline, when the page shows, then Export to Excel is off and
      polling waits until online

## Notifications panel

- [x] WQ16. Given the shell, when the owner presses the bell in the toolbar, then the
      Notifications panel opens (`aria-expanded` true) and lists the first page of
      `listNotifications`; Escape or a click outside closes it
- [x] WQ17. Given an `export_ready` row whose export is `ready` with 2,480 jobs and `expiresAt`
      Dec 28, when the panel shows, then the row reads "Your export is ready", "2,480 jobs ·
      ready until Dec 28", its time ("Now", "2 h", "Dec 12"), an unread dot when `readAt` is
      null, and a Download button
- [x] WQ18. Given a ready row, when the owner presses Download, then `getExport` is asked again,
      the browser downloads `link.url` through a hidden link, and `readNotification` is sent
      for that row
- [x] WQ19. Given Download's `getExport` answers 503 `storage_unavailable`, when shown, then the
      row says it couldn't get the file and Download stays on to try again
- [x] WQ20. Given an `export_ready` row whose export is `expired`, when the panel shows, then it
      reads "Export expired" and "Files are kept 7 days" with no Download
- [x] WQ21. Given `getExport` answers 404 or 403 for a row, when the panel shows, then the row
      reads "This file is no longer available" with no Download
- [x] WQ22. Given a row of another category, when the panel shows, then it reads that
      category's title, its business or job line and its time, with no button
- [x] WQ23. Given no notifications, when the panel opens, then it shows "No notifications yet";
      given the list read fails, then an error with Try again
- [x] WQ27. Given Download's `getExport` answers with no link (the file expired or went since the
      row was read), when shown, then the row reads "Export expired" (state `expired`) or "This
      file is no longer available" (any other state) with no Download, and nothing downloads
- [x] WQ28. Given a download started and `readNotification` fails, then the failure is logged
      with a fixed message and the notification id only (no link), and the row stays unread
- [x] WQ29. Given the row's export read and Download both fail, then "We couldn't get the file"
      shows once

## Permissions

- [x] WQ24. Given an owner without `export.run` in the business, when This month or History
      shows, then there is no Export to Excel button and no count or queue call (B106 rule)
- [x] WQ25. Given a queued export of business A, when its `getExport` is asked, then the
      businessId sent is A's (never the page's later business)
- [x] WQ26. Given the panel, when an `export_ready` row's export is read, then the row's own
      businessId is sent; a 404 (another person's or business's export) shows "no longer
      available" and never a link

## Out of scope

See `shape.md` "Out of scope": Try again / Export again from a panel row and the period label
(API keeps no filters or label; needs Edan), Mark all read, chips, settings and See all links,
opening a job from a row, a bell count, reload persistence, Compare and settlement exports,
B304. Failed and expired notification rows with Try again / Export again: needs-edan issue #551.
