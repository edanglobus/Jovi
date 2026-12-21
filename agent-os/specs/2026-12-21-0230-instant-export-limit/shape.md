# Shape: instant export limit down to 2,000 jobs (B304)

## Scope

Backlog B304, the last step B173 planned (spec `2026-12-20-1910-large-export-queue`, "Size
threshold" and Out of scope row 3): once phone (B302) and web (B303) send lists above
`EXPORT_INSTANT_MAX_JOBS` (2,000) to `queueJobsExport`, the instant `exportJobs` stops building
files that big inside one request. Product spec F12: the export is built as a background job;
v0-acceptance F12: the file holds exactly the filtered list (unchanged, the queue builds the
same sheets).

API and contract only. No new route, table, migration or screen.

## Flow

```
POST /v1/exports/jobs (exportJobs, unchanged access and body)
  readList(searchJobs, user, F, EXPORT_INSTANT_MAX_JOBS)   first page totals
    count > 2,000: 422 export_too_large, no more pages, no audit row, no file
    else: the file as today (B27 sheets, audit door first)
queue worker buildJobsExport: jobsExportFile with EXPORT_MAX_JOBS (10,000, unchanged; LE18)
queueJobsExport: 422 above EXPORT_MAX_JOBS (unchanged; LE10)
exportCompare: EXPORT_MAX_JOBS for both months together (unchanged; no queue route, CE9)
```

## Where

- `apps/api/src/modules/analytics/application/export-jobs.ts`: `jobsExportFile` takes the
  limit (`max`), `exportJobs` passes `EXPORT_INSTANT_MAX_JOBS`
- `apps/api/src/modules/analytics/application/build-jobs-export.ts`: passes `EXPORT_MAX_JOBS`
- `packages/shared/src/contract/analytics.ts`: `exportJobs` 422 text names
  `EXPORT_INSTANT_MAX_JOBS` and the queue (spec commit, `openapi.yaml` regenerated); comments of
  `EXPORT_MAX_JOBS` (now the queued and compare limit) and `EXPORT_INSTANT_MAX_JOBS`

## Contract change (no new route)

`exportJobs` 422 `export_too_large`: "More than EXPORT_INSTANT_MAX_JOBS jobs match; queue it
(queueJobsExport) or narrow the filters". Method, path, access, body and answer unchanged.

## Decisions (autopilot, small and reversible; all from the B173 plan)

- One limit for everyone on `exportJobs`, as `EXPORT_MAX_JOBS` was: a tech exporting their own
  jobs (no `export.run`, so no queue) and a person exporting several businesses at once (the
  queue takes one business) get 422 above 2,000. Both screens send one `businessId` today;
  2,000 own jobs in one month is far past a pilot tech's month
- The count is the first page's totals, so a refused export reads one page only
- Old phone and web builds without the queue get 422 above 2,000 (B173 kept 10,000 only until
  B302 and B303 shipped)

## Out of scope

- Screens: phone and web already choose by `EXPORT_INSTANT_MAX_JOBS` (B302 PQ1, B303 WQ2). The
  web "too large" banner still says "up to 10,000 jobs"; it now only shows for the queue's 422
  or a list that grew past 2,000 between count and export (rare). Re-routing that race to the
  queue is a small follow-up UI row, no product decision
- Raising or lowering `EXPORT_MAX_JOBS` (needs a load number, B180)
- Queueing compare, settlement or tech pay exports; queued exports across businesses
