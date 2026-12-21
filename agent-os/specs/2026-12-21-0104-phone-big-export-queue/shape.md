# Shape: phone Export to Excel for big exports, open the file from the notice (B302)

## Scope

Backlog B302 (from B173 Out of scope row 1). Phone UI only: the API, database and contract exist
from B173 (`queueJobsExport`, `getExport`, `export_ready` notifications with `exportId`,
constants `EXPORT_INSTANT_MAX_JOBS` 2,000, `EXPORT_MAX_BUILDING` 3, `EXPORT_KEEP_DAYS` 7,
`EXPORT_LINK_SECONDS` 300). No new route, table or migration. Web twin: B303 (PR #549, spec
`2026-12-21-0026-web-big-export-queue`); its decisions are reused where they fit.

Design (approved 2026-12-21, `design/mobile/new-close-photo-big-exports-invite-and-job-edits/`,
Figma section `251:8831`):

- `history-and-export-export-to-excel-building.png` (`251:9023`): over 2,000 jobs the file is
  built in the background. A sheet: XLSX tile, file name "Jovi · <period> · 2,480 jobs.xlsx",
  "Building your file…", the body text, OK closes it. No share sheet yet. Up to 3 at once
- `notifications-inbox-export-ready.png` (`251:9098`): an `export_ready` row "Your export is
  ready", "<jobs> jobs · tap to open"; a tap makes the link and opens the file in the share
  sheet. After 7 days: "Export expired". (The design's "export again" and the failed row wait
  on issue #551, as on the web)

The design draws the sheet on a year screen; the phone exports from Month detail only (B27),
so the sheet opens there with the month as the period.

## Flow

```
Month detail Export to Excel with filters F (exportRequest(ctx, F), as today)
  N = totalJobs(history.first.totals)   (the list's own totals: same filters, B173 "the client
                                          already knows the count from the list totals")
  N <= EXPORT_INSTANT_MAX_JOBS: exportJobs + share sheet as today (B27 states unchanged)
  N >  EXPORT_INSTANT_MAX_JOBS: queueJobsExport { id (expo-crypto randomUUID, one per press), ...F }
       202 -> Building sheet; OK closes it, back to Month detail
       network error / 5xx -> export failed state, Try again sends the same id (B173 safe retry)
       422 export_too_large -> failed state (as exportJobs's 422 today)
       429 too_many_exports -> failed state with "Up to 3 files build at once" words
       403 permission_denied -> exportJobs as today (the API decides who may queue)
Inbox (notifications feature), each export_ready row with exportId:
  GET /v1/exports/{exportId}?businessId=<row's business>  (state, jobs, createdAt)
    ready:   "Your export is ready" · "2,480 jobs · tap to open"
    expired: "Export expired" · "Files are kept 7 days"; a tap only marks it read
    404/403: "This file is no longer available"; a tap only marks it read
    read failed / loading: "Your export is ready" · business name (as today's row)
  tap a ready row -> mark read; getExport again (fresh 300 s link)
    link -> shell downloadFile(url, "Jovi · <created date> · <jobs> jobs.xlsx") -> share sheet
    no link -> row reads expired / no longer available; 503 or offline -> "We couldn't get the file"
```

## Where

- `apps/mobile/src/features/history/`: `history.ts` (choose instant or queue, building sheet
  words, queue error words), `hooks/use-export.ts` (count, queue, kept id), new
  `components/BuildingSheet.tsx`, `screens/MonthDetailScreen.tsx`
- `apps/mobile/src/features/notifications/`: `inbox.ts` (export row words, tap action for
  `export_ready`), new `hooks/use-export-file.ts` (getExport per row and on tap),
  `screens/InboxScreen.tsx`
- `apps/mobile/src/features/shell/share-device.ts`: `downloadFile(url, name)` next to
  `writeFile` (expo-file-system `File.downloadFileAsync` into the cache); the other features
  reach it only through `shell/index.ts`
- `apps/mobile/src/i18n/en.ts`: words

## Decisions (autopilot, small and reversible)

- The count is the list's totals with the same filters (no extra call; v0-acceptance F12: the
  file holds the filtered list)
- No polling on the phone: the design's sheet says "We'll send you a notice", OK closes it, and
  the file arrives in Notifications (and as a push, B173)
- The queue id is made once per press and kept for Try again after a network error or 5xx
  (same 202, nothing queued twice); a new press makes a new id (as B303)
- A 403 from the queue falls back to the instant export (a person without `export.run` today
  still gets `exportJobs`' answer, unchanged)
- File name of an opened export: "Jovi · <created date> · <jobs> jobs.xlsx" (the saved export
  keeps no period; same follow-up as the period label below)
- The signed link is never logged, stored or put in a route param; it goes straight to the
  download
- A tap on a ready row marks it read before the download (as other rows)

## Out of scope (follow-up rows; no new product decision taken here)

- "Export again" on an expired row and a "didn't finish" row for a failed export: B173 sends no
  notice for a failed export and clears the filters when ready, so a row has nothing to export
  again. Waits on needs-edan issue #551 (same scope as B303)
- The period label in the row ("2026 · …") and in an opened file's name: the saved export keeps
  no period (same issue #551)
- A year-level export (no year screen on the phone), Compare and settlement exports
- Opening the file from a tap on the push itself (the phone has no push-tap routing yet); the
  inbox row opens it
- A list of past exports, polling the building export, a building state after an app restart
- Lowering the instant limit (B304)
