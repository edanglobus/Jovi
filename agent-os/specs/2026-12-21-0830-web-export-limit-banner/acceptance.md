# Acceptance: web export, a list that grew past 2,000 goes to the queue (B312)

Each line becomes one test with the same words. Tests are written before code. IDs `XL<n>`.

## The count race goes to the queue

- [ ] XL1. Given This month with filters F, a count of 2,000 and `exportJobs` answering 422
      `export_too_large`, when the owner presses Export to Excel, then `queueJobsExport` is
      called once with a uuid id and the same filters F, and nothing downloads
- [ ] XL2. Given that re-routed export answers 202 `building` with 2,480 jobs, when the page
      shows, then the button reads "Building file…" and is off, the info banner reads "Building
      your Excel file · 2,480 jobs", and no "Too many jobs to export" banner shows
- [ ] XL3. Given History with year 2026, a count of 2,000 and `exportJobs` answering 422
      `export_too_large`, when the owner presses Export to Excel, then `queueJobsExport` gets the
      year's filters (`archiveExportBody`)
- [ ] XL4. Given the re-routed queue POST fails with a network error, when the owner presses
      Try again, then the same id is sent again
- [ ] XL5. Given the re-routed queue answers 422 `export_too_large`, when shown, then the banner
      reads "Too many jobs to export" and "One file holds up to 10,000 jobs." with no Try again
- [ ] XL6. Given the re-routed queue answers 429 `too_many_exports`, when shown, then the banner
      says up to 3 files build at once and to try again when one is ready
- [ ] XL7. Given `exportJobs` answers another error (500), when shown, then the "Export failed"
      banner shows with Try again and nothing is queued (B106 unchanged)

## Limits named right

- [ ] XL8. Given Compare and `exportCompare` answering 422 `export_too_large`, when shown, then
      the banner names the 10,000 limit and nothing is queued (Compare has no queue)

## Permissions

- [ ] XL9. Given a re-routed export of business A, when the queue is called and its state is
      asked, then the businessId sent is A's (never the page's later business)
- [ ] XL10. Given an owner without `export.run`, when This month shows, then there is no Export
      to Excel button and no export, count or queue call (B106 rule unchanged)

## Out of scope

See `shape.md` "Out of scope": the phone, a banner that names 2,000 (no web screen reaches it),
queueing Compare, settlement or tech pay exports, changing either limit.
