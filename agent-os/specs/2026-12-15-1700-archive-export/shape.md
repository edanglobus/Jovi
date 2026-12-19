# Shape: Export to Excel from the web monthly archive (B211)

Owner on web, History page (`/insights/history`, B189): the design's **Export to Excel** button
(`design/web/reports-and-payroll` Monthly archive, top right) downloads the jobs of the year in
view. Sources: product spec F12 ("monthly and yearly archive with Excel export", "Excel export
(V0) on every filtered list, month and settlement: what you see is what you get", "download on
web"), `reference/v0-acceptance.md` "F9, F12" ("The Excel file holds exactly the jobs in the
filtered list, and its totals match the screen"), design README "Every view exports to Excel".

## No new route: reuse `exportJobs` (B27)

`POST /v1/exports/jobs` already exports any job filter, with a business id and a `from`/`to`
range, sheets Jobs and Summary (per business, per tech, B193), 422 `export_too_large` above
`EXPORT_MAX_JOBS`. The History page asks it with the year's bounds. **No contract, API, SQL or
`openapi.yaml` change**; nothing for `business_isolation.sql`.

The ask, built in `archive.ts` (`archiveExportBody(businessId, year, timeZone)`):

- A year `y`: `{ businessId, from: monthBounds("y-01", timeZone).from, to: monthBounds("y-12", timeZone).to, statuses: ["done", "canceled"] }`.
  `timeZone` is `listHistoryMonths`' answer, so the year follows the business time zone
- **All time**: `{ businessId, statuses: ["done", "canceled"] }` (no `from`/`to`). Above 10,000
  jobs the API answers `export_too_large` and the existing banner says so
- Statuses are This month's (`exportBody`, B106): done and canceled, the phone's month list

Same B27 rule as This month: the export filters on job **start** in the range, while the archive
counts revenue by **close** date. They differ only for a job started on 31 Dec and closed in
January; the success banner shows the file's own count and total (the file matches the list it
came from). The close-date filter is still its own row (from B27).

## Web (`apps/web/src/features/insights`)

1. `archive.ts`: `archiveExportBody` (above) and `archiveFileName(year, jobs)`, using the existing
   `insights.fileName` words: "Jovi · 2026 · 1,204 jobs.xlsx", "Jovi · All time · 1 job.xlsx"
   (the `month` slot holds "2026" or `t("insights.allTime")`). No new i18n key
2. `hooks/use-export.ts` (new): move `useExport` out of `use-insights.ts` so This month and
   History share it. It takes `businessId`, `online` and the ask
   (`{ body: JobFilters; fileName: (jobs: number) => string } | null`); answers `exporting`,
   `canExport`, `banner`, `onExport`, `onRetryExport`, `reset`. This month keeps its behavior and
   tests (pure move, file name from `exportFileName`)
3. `hooks/use-archive.ts`: `showExport: mayExport(businesses, businessId)`, the ask from the
   pressed year and the answer's `timeZone` (null until months are held), exporter spread in;
   pressing a chip calls `reset()` (no banner from another year), as This month's month menu does
4. `pages/archive-page.tsx`: `PageHeader` `action` = `ExportButton` (B106 component, same words
   and states) when `showExport` and not `no_access`; the export `Banner` above the offline and
   stale banners, Try again only on `exportFailed` (same `exportBanner`). Props added to
   `ArchivePanel`: `showExport`, `exporting`, `canExport`, `banner`, `onExport`, `onRetryExport`

### For test-writer: B189 lines this spec replaces

Two tests assert the B189 out-of-scope line "Given the History page, when it shows, then there
is no Export to Excel button". Replace them (same files) with this spec's Button lines:

- `apps/web/src/features/insights/pages/archive-page.test.tsx` (`renderToString`), line ~167
- `apps/web/src/features/insights/pages/archive-page.dom.test.tsx`, line ~536

and mark that B189 acceptance line as superseded by B211. Compare's "no Export to Excel" test
stays (not in this item).

## Out of scope (new product calls, not in v0-acceptance or the product spec)

- A **Months sheet** (one line per month: revenue, profit, jobs, avg. ticket, settlement) in the
  file, so the file mirrors the archive table itself. Today's file is the year's jobs plus the
  per-tech summary. Candidate row: "Months sheet in the archive export (F12; from B211)"
- Export from the **Compare periods** page (design says every view exports; its own row)
- **Close-date** filter for exports (existing row from B27)
- Background export to Storage with a signed link (product spec F12; B27 answers bytes)
- The header search box; the tech's archive (techs use the phone)
