# Shape: web export, a list that grew past 2,000 goes to the queue (B312)

## Scope

Backlog B312, from B304 "Out of scope" row 1. Web UI only: no API, contract, table, migration
or new design. The building banner and button are B303's (design `253:13033`).

Since B304, `exportJobs` answers 422 `export_too_large` above `EXPORT_INSTANT_MAX_JOBS` (2,000).
The web counts first (B303 WQ1) and queues above 2,000, so the instant 422 only comes when the
list grew past 2,000 between the count and the export (rare). Today that shows "Too many jobs to
export · One file holds up to 10,000 jobs.", which is wrong: the list fits a queued file. Product
spec F12 builds big exports in the background, and the approved design queues "over 2,000 jobs".

## Flow

```
Export to Excel (This month, History) with filters F, one business (as B303)
  count N <= 2,000 -> exportJobs F
    200: file as today
    422 export_too_large (the list grew past 2,000): queueJobsExport { id: the run's queueId, ...F }
      202 -> the B303 building banner "Building your Excel file · <jobs> jobs" and poll
      422 -> "Too many jobs to export · One file holds up to 10,000 jobs." (queue limit, WQ11)
      429 / other errors -> the B303 banners (too many at once / Export failed, Try again)
  count N > 2,000 -> queue as today (B303)
Compare (exportCompare, no queue): 422 -> the 10,000 banner, unchanged (its limit is EXPORT_MAX_JOBS)
```

## Where

- `apps/web/src/features/insights/hooks/use-export.ts`: `runExport` catches the instant
  `export_too_large` for a counted job list (`isJobList`) and queues the same body with the run's
  `queueId`; nothing downloads
- `apps/web/src/features/insights/insights.ts`: `exportBanner` comment says the 10,000 banner is
  for the queue and compare only (`EXPORT_MAX_JOBS`); words in `en.ts` unchanged

## Decisions (autopilot, small and reversible)

- Re-route, not a new banner: the person asked for a file and the queue can build it, so the
  page goes straight to the building state (same as a count above 2,000). A banner naming 2,000
  would only ask them to press again
- The re-route uses the run's own `queueId`, so Try again after a network error on the queue
  POST sends the same id (B173 LE8, B303 WQ10)
- The "too many jobs" banner keeps naming `EXPORT_MAX_JOBS` (10,000): after the re-route it only
  shows for the queue's 422 and Compare's 422, and both refuse above 10,000

## Out of scope

- The phone's export (B302): its own row if it shows the same race
- A banner text that names 2,000: no screen shows the instant 422 for a job list after this
  change. A tech exporting their own jobs has no web export (B106 needs `export.run` and
  `job.view_all`), and the web always sends one `businessId`
- Queueing Compare, settlement or tech pay exports; changing either limit (B304 Out of scope)
