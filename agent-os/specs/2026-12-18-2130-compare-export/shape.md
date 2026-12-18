# Shape: Compare periods export and Full year chip (B239)

## Scope

The web Compare periods page (`/insights/compare`, B190) gets the design's **Export to Excel**
button and a **Full year** chip. Edan, issue 262 (2026-12-18): "yes. The year chips on the
archive page are the year view (a 'Full year' chip on Compare opens it), and Compare export is
one .xlsx with a summary sheet and one sheet of jobs per month." Edan, same day: small missing
design bits follow the existing style, and the choice is written here.

Sources: product spec F12 ("compare two periods, year view", "Excel export (V0) on every
filtered list, month and settlement: what you see is what you get", export built server-side
with ExcelJS), F9 (the five numbers), 8.6 (export owner yes, tech own only; monthly analytics
owner full; export is an audited action); v0-acceptance F9/F12 (business time zone, canceled not
in revenue, the file matches the screen); design `design/web/reports-and-payroll` Compare periods
(Export to Excel top right, chips row).

## Design (existing style)

- **Export to Excel**: the page header's action, top right, as the design shows and as This
  month and History already do (`ExportButton`, `ExportResult` banner under the header). Shows
  only with `export.run` and `job.view_all` in the business (`canExportJobs`, the same rule as
  the other two pages). Off offline, while loading, while an export runs ("Exporting…"), and
  when both months are the same
- **Full year** chip: a ghost chip after **Same month last year** in the chips row, never
  pressed. It is a link to `/insights/history?year=<month A's year>`: the archive's year chips are
  the year view (issue 262). Month A is the page's main month (the first chip, "This year" card)
- Banner words reuse This month's: "Downloaded 246 jobs · $31,370.00", "Export failed" with Try
  again, "Too many jobs" (no retry). The file name: "Jovi · Nov 2026 vs Nov 2025 · 246 jobs.xlsx"
  (the existing `insights.fileName` with the two short month names joined by "vs")

## Contract (written in this phase, `packages/shared/src/contract/analytics.ts`)

| Method | Path                  | Access       | Input                                                  | Answer                                                                   | Errors                                                                                                                                                           |
| ------ | --------------------- | ------------ | ------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/v1/exports/compare` | `export.run` | body `businessId`, `month`, `with` (`yyyy-mm`, differ) | `fileBase64`, `mimeType` (xlsx), `month`, `with`, `jobs`, `totals` (one) | 400 `validation_failed` (also same months), 403 `permission_denied` (no `export.run`, `job.view_all`, or `analytics.view_all` live), 404, 422 `export_too_large` |

`exportCompare` and `CompareExport` are exported from `@jovi/shared`, not yet in
`analyticsRoutes` (test-writer adds it and runs `pnpm contract`). `totals` has the same shape as
`exportJobs`, so the web reuses `exportBanner`.

## API (`apps/api/src/modules/analytics`, no migration, no table change)

- `application/export-compare.ts`. Reads, for the business:
  - both months' numbers through `MonthNumbersRepo.read` (the same rows as `getMonthInsights`,
    so the file matches the screen). An answer with scope `own` means no `analytics.view_all`
    live: 403 `permission_denied`, no file
  - each month's jobs through the jobs module's `searchJobs` (the `JobListPort`), `businessId`,
    the month's bounds in the business time zone (`monthBounds`), statuses done and canceled
    (This month's export rule, B106). Reuse `export-jobs.ts`: export its `readList` and
    `jobsSheet` (refactor, no behavior change). Both months together over `EXPORT_MAX_JOBS`: 422
- Sheets, in order:
  1. **Summary**: columns Month, Revenue, Business profit, Jobs, Avg. ticket, Cancel rate (%).
     Rows: month A ("Nov 2026"), month B ("Nov 2025"), then **Difference** = A minus B in each
     column's unit (dollars, jobs, percentage points). Money through `dollars` and
     `MONEY_FORMAT`; cancel rate as a percent number with one decimal (420 basis points is 4.2).
     A null number (no done job, no closed job) is an empty cell, and so is its Difference
  2. **Jobs Nov 2026**: month A's jobs, the jobs export's columns and order (one business, so no
     Business column)
  3. **Jobs Nov 2025**: month B's jobs, the same
- One `export.run` audit row through `AuditLog.record` (as `exportJobs`), table `jobs.jobs`,
  after `{ "jobs": n }` only, no personal value
- Route in `adapters/http/export-compare.routes.ts` (own file so its test sits next to it):
  `assertCan` `job.view_all` and `analytics.view_all` on the token (`export.run` is the route's
  access); not a member 404; wired in the module door and `app.ts`

## Web (`apps/web/src/features/insights`)

- `compare.ts`: `compareExportAsk(businessId, months)` (null when the months are the same),
  `compareFileName(months, jobs)`, `fullYearHref(month)` (`/insights/history?year=2026`)
- `api.ts`: `readCompareExport(body)`
- `hooks/use-export.ts`: the ask carries what to read, so Compare uses the same one run at a time
  per business (B217) and the same banner as This month and History; the "same ask" check
  compares months too (B213)
- `hooks/use-compare.ts` returns the export state; `pages/compare-page.tsx` shows the header
  action, the banner and the Full year link; drop the "No Export to Excel (needs-edan)" note.
  Words in `src/i18n/en.ts` ("Full year")

## Decisions (autopilot, small and reversible)

- **New route, not two `exportJobs` calls**: one file with a Summary sheet needs the server
  (ExcelJS lives in the API, business logic in the API only). It reuses the jobs export's list
  reading and sheet, and the month numbers' repo, so no number is computed twice
- **Difference as A minus B in units**, not the screen's "+42%": a spreadsheet keeps numbers the
  owner can sum or chart; the cells show both months, so a percent is one formula away
- **Same months refused** (400, button off): two jobs sheets with one name cannot exist, and the
  comparison says nothing
- **Full year opens month A's year**: A is the main month; B is "vs"
- **Permission**: the page needs `analytics.view_all`; the file holds every job of both months,
  so it needs `job.view_all` too, like the other jobs exports' button rule (`canExportJobs`)

## Out of scope

- A year view inside Compare (two years side by side): the archive's year chips are the year
  view (issue 262)
- PDF export, custom date ranges, more than two months, a Per tech sheet in this file
- Checking `export.run` live in the database (as `exportJobs`; token check plus the live
  `analytics.view_all` scope check and the jobs list's live scoping)
- Background export to Storage (B27)
