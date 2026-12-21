# Shape: web Export to Excel for big exports, download from the notice (B303)

## Scope

Backlog B303 (from B173). Web UI only: the API, database and contract exist from B173
(`queueJobsExport`, `getExport`, `export_ready` notifications with `exportId`, constants
`EXPORT_INSTANT_MAX_JOBS` 2,000, `EXPORT_MAX_BUILDING` 3, `EXPORT_KEEP_DAYS` 7,
`EXPORT_LINK_SECONDS` 300). No new route, table or migration.

Design (approved 2026-12-21, `design/web/new-job-type-share-big-exports-and-past-members-web/`):

- `insights-history-export-building.png` (Figma `253:13033`): over 2,000 jobs the export is
  queued; the button says "Building file…" and is off; an info banner "Building your Excel file ·
  2,480 jobs" stays until the file is ready. Up to 3 at once
- `notifications-panel-export-ready.png` (Figma `254:12789`): the Notifications panel; an
  `export_ready` row "Your export is ready", "<jobs> jobs · ready until <date>", Download asks
  `GET /v1/exports/{id}` for a 5-minute link on click. Failed: Try again. After 7 days: Export
  expired
- The panel opener: `design/web/new-communication-and-system-web/notifications-panel-open.png`
  (Figma `161:8593`): "Bell in the toolbar opens the last 30 days"

## Flow

```
Export to Excel (This month, History) with filters F (as today: exportBody / archiveExportBody)
  -> POST /v1/jobs/search { ...F, limit: 1 }  -> totals[business].jobs = N
  N <= EXPORT_INSTANT_MAX_JOBS: exportJobs as today (B106, B211 states unchanged)
  N >  EXPORT_INSTANT_MAX_JOBS: queueJobsExport { id (crypto.randomUUID, one per ask), ...F }
       202 -> info banner "Building your Excel file · N jobs", button "Building file…" off
       then GET /v1/exports/{id}?businessId every EXPORT_POLL_MS while the tab is visible:
         building -> keep; ready -> banner gone, notifications read again;
         failed / expired -> error banner "Export didn't finish", Try again (new id)
Shell toolbar bell -> Notifications panel: GET /v1/notifications (first page)
  export_ready row -> GET /v1/exports/{exportId}?businessId (state, jobs, expiresAt)
    ready: "Your export is ready" · "<jobs> jobs · ready until <date>" · Download
      Download -> GET /v1/exports/{exportId} again (fresh 300 s link) -> hidden link clicked,
                  POST /v1/notifications/{id}/read
    expired: "Export expired" · "Files are kept 7 days", no button
    404 / 403: "This file is no longer available", no button
  other rows: category title, business / job line, time, unread dot (read only)
```

## Where

- `apps/web/src/features/insights/`: `hooks/use-export.ts` (count, choose instant or queue,
  queued runs, polling), `insights.ts` (banners: building, didn't finish, too many),
  `components/ExportButton.tsx` ("Building file…"), `api.ts` (`queueJobsExport`, `getExport`,
  count read). Queued runs live in the query cache keyed `["insights", "export", businessId]`
  as today's runs, so a business change or remount keeps them (B217 rule)
- `apps/web/src/features/notifications/` (new feature, door `index.ts`): `NotificationsPanel`,
  `hooks/use-notifications.ts`, `notifications.ts` (row words, time text), `api.ts`
- `apps/web/src/features/shell/`: a toolbar row at the top of the content area with the bell
  button (`aria-expanded`), mounts the panel; Escape or a click outside closes it
- `apps/web/src/i18n/en.ts`: words; one `notifications.category.*` key per category (web copy of
  the phone's words; never imported from `apps/mobile`)

## Decisions (autopilot, small and reversible)

- The count comes from one `searchJobs` call with the export's filters and `limit` 1 (B173
  shape: "the client already knows the count from the list totals"); the export is the same
  filtered list, so the count is the file's (v0-acceptance F12)
- `EXPORT_POLL_MS` = 10 s (named constant in the web feature), only while the tab is visible
  (`useVisible`), stops at ready, failed or expired
- The queue id is made once per ask and kept for a retry of the same POST (a network error or
  5xx sends the same id: B173 LE8 answers the same 202); Try again after "didn't finish" makes a
  new id
- The bell sits in a toolbar at the top end of the content area, as design `161:8593`; the
  current-style screens crop it under the panel
- Download marks that notification read; opening the panel does not
- Banner for 429 `too_many_exports` uses the design note "Up to 3 at once"

## Out of scope (follow-up rows; no new product decision taken here)

- "Try again" and "Export again" from a panel row: B173 sends no notice for a failed export, and
  clears the filters when the file is ready, so a row has nothing to export again. The page
  banner keeps Try again while the page is open. Follow-up: API keeps a label or filters
  (needs Edan: personal data rule, B173 LE15; issue #551)
- The period label in the row ("2026 · …"): the saved export has no period; the row shows the
  job count and date only (same follow-up)
- Mark all read (no API route for it), the All / Needs you / Money chips, Notification settings
  and See all links (no web pages), tapping a non-export row to open its job, an unread count on
  the bell, live updates of the panel
- A queued export after a page reload: queued runs are in memory; the file still arrives in
  Notifications
- Compare export (`exportCompare` has no queue route) and settlement exports
- Lowering the instant limit (B304)
