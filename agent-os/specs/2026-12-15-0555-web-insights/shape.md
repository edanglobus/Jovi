# Shape: Insights on web, This month and Excel export (B106, W5)

## Scope

The owner web's `/insights` page (sidebar "Insights", today `ComingSoonPage`): one month of the
business in numbers against the month before, a month picker, and **Export to Excel** that
downloads the month's closed jobs. Product spec F9 (top numbers, compare to last month, month
picker) and F12 ("Excel export on every filtered list, month ...: download on web");
v0-acceptance "F9, F12". Read only. **No API, contract or DB change**: two existing routes.

## Design (which frame wins)

- `design/web/reports-and-payroll` **This month** (approved 2026-12-13): title "November 2026",
  Export to Excel top right, chips (month, vs October, Compare..., Full year), Highlights, six
  tiles with a change line ("↑ 12% vs Oct"), 6-month revenue, Profit by job type, By technician
- `design/web/07-reports-and-payroll-owner-and-dispatcher` (newer, approved 2026-12-13): the same
  page as "Reports & payroll" with Collected revenue, Jobs paid, Avg ticket, **Technician pay MTD
  = approved hours x hourly rate**, a payroll table and "Export CSV", plus the only Empty,
  Loading, Error, Offline and Long content frames
- Choice: **numbers and words from This month** (they match the product: techs are paid by a
  percent split, F5, and there are no hours or pay rates in V0; F12 says Excel, not CSV), and
  **states from 07** (skeleton tiles, empty "No collected revenue in this period" + "Change date
  range", error "Reports couldn't load" + Try again, offline banner over the held numbers with
  Export off). The payroll table is a needs-edan question, issue #220 (see Out of scope)

## Routes used (existing only)

| Method | Path                 | Access      | Used for                                                             |
| ------ | -------------------- | ----------- | -------------------------------------------------------------------- |
| GET    | `/v1/insights/month` | `signed_in` | `getMonthInsights` (B26): `timeZone`, `month`, `current`, `previous` |
| POST   | `/v1/exports/jobs`   | `signed_in` | `exportJobs` (B27): `fileBase64`, `mimeType`, `jobs`, `totals`       |

## The page

1. **Header** (`PageHeader`): title the month name ("November 2026"), subtitle "The month in
   numbers, against the month before.", **Export to Excel** button (`Button`, download icon)
2. **Month chip**: the month shown; it opens a small menu of that business's current month and
   the 11 before it, newest first (as the B26 phone month picker). No month asked first: the API
   answers the business's current month, and the chip uses the answer's `month`
3. **Tiles** (five of the six of This month): Revenue, Business profit, Jobs (done), Avg. ticket,
   Cancel rate ("4.2%"). Money as whole dollars (design), cancel rate one decimal. Change line
   against `previous`: Revenue and Business profit in percent ("↑ 12% vs Oct"; none when last
   month is 0 or null), Jobs as a count ("↑ 9"), Avg. ticket in dollars ("↑ $4"), Cancel rate in
   points ("↑ 0.8 pt", a rise is bad news); "Same as Oct" at 0; nothing when either month has
   no value. `StatCard` (dashboard) moves down to `features/ui` with an optional change line;
   the dashboard imports it from there
4. **Export to Excel**: sends `exportJobs` with `businessId`, `from`/`to` = the shown month in the
   business time zone and `statuses` done and canceled, the same filters as the phone's month
   list (B27). The answer's bytes download as "Jovi · Nov 2026 · 142 jobs.xlsx" (the phone's
   file name; count from `jobs`), then a success banner "Downloaded 142 jobs · $18,420.00" from
   `totals`. While it runs the button reads "Exporting…" and is off. 422 `export_too_large`:
   banner "Too many jobs to export" naming `EXPORT_MAX_JOBS`; other failure: banner "Export
   failed" with Try again; offline: the button is off (07 Offline). The button shows only when
   the person has `export.run` and `job.view_all` in that business (8.6; the export scopes by job
   view-all, so its totals match the screen, v0-acceptance F12). A business change clears the
   export banner and its Try again
5. **States** (`pageState`, 07 frames): loading (five skeleton tiles, "Calculating revenue…"),
   error ("Reports couldn't load", Try again asks again), empty (no job done or canceled in the
   month: "No collected revenue in this period", "Choose a different month.", Change date range
   opens the month menu; Export stays on, as 07 Empty), offline (`OfflineBanner` above the held
   numbers), stale (a reload failed with numbers held: "Couldn't refresh" banner, as the
   dashboard). 404 or 403: the held numbers go, the error state shows. No business with
   `analytics.view_all`: "No access to insights", nothing asked
6. **Long content** (07): big numbers and long month names stay on one line, cut with "…"

## Decisions (autopilot, small and reversible)

- **Business**: the first business by id whose actions hold `analytics.view_all` (the nav shows
  Insights by that action). `viewAllBusiness` in `features/ui/business.ts` takes the action as
  an optional argument (default `job.view_all`, so other pages don't change)
- **Export filters on job start in the month** (B27 decision, same as the phone), while the
  Revenue and Jobs tiles count jobs closed in the month (B26). They differ only for a job started
  in one month and closed in the next; the success banner shows the file's own count and total
  (v0-acceptance F12: the file matches the list it came from). Close-date filter: row below
- **Bytes, not a link**: the export answers base64 (B27); the page turns it into a `Blob`, clicks
  a hidden `download` link, then frees the object URL. Storage and signed links wait (B27)
- **Month logic shared, not copied**: `monthChoices` (the month and the 11 before) and
  `monthBounds` (a month as UTC `from`/`to` in a time zone) move from the phone's
  `features/insights/insights.ts` and `features/history/history.ts` down to
  `packages/shared/src/calendar/business-time.ts`, word free; both apps import them. Tile words
  stay per app (`t()`)
- **Logic in plain `.ts`** (`insights.ts`: tiles and change lines, month menu, export body, file
  name, banner words, page state) tested in node; `InsightsPanel` (no hooks) with
  `renderToString`; hooks in `hooks/use-insights.ts`; the download in `download.ts`, tested
  with a fake document
- **No polling**: TanStack Query asks again on window focus and on Try again

## Out of scope (candidate backlog rows)

- **Monthly archive** (design Monthly archive): "W5b Monthly archive on web: past months with
  revenue, profit, jobs, settled; click opens the month (F12; from B106)". Needs B71's months
  list
- **Compare periods** and the "vs October", "Compare…", "Full year" chips: "W5c Compare two
  months or same month last year on web, and year view (F12; from B106)"
- **Balances and settlements** (design Balances and settlements): Money on web, **B102**
- **Highlights** (rule-based insight cards), **6-month revenue**, **Profit by job type**, **By
  technician**, response times: need new analytics routes. Row: "Monthly breakdowns API and
  web cards: 6-month revenue, profit by job type, revenue by tech, 2-3 rule-based highlights
  (F9; from B106)"
- **Breakdowns by city or area, payment method, lead source, and day and hour** (F9): need new
  analytics routes. Row: "Monthly breakdowns on web by city or area, payment method, lead source
  and day or hour (F9; from B106)"
- **"Summary per tech" sheet** in the Excel file (F12): the B27 export has one jobs sheet. Row:
  "Excel export: add a summary per tech sheet (F12; from B106)"
- **New reviews** tile: no reviews data in V0
- **Click a bar or tile to open the filtered jobs** (F9, F10): with the breakdowns row; the jobs
  page keeps filters in page state, not the URL (issue #183)
- **Close-date filter** so the export and the tiles count the same jobs: "Filter jobs by close
  date so the month list matches monthly revenue (F10, F12; from B27)"
- **Export on the Jobs page** (design 03 "Export CSV"): "Export to Excel on the web Jobs page,
  exactly its filters (F12; from B106)"
- **Technician payroll table**, "Technician pay MTD", "Export payroll CSV", "All technicians" and
  "All job types" chips (07): **needs-edan**, issue #220. Pay by approved hours x hourly rate is not in the
  product (F5 pays a percent split). Is it a new product decision, or should the web show tech
  shares from the ledger (B102)?
- Ledger moves sheet, PDF, Storage export with signed link (B27 follow-ups)
- Breadcrumb, "Search anything Ctrl K", "Data through …" line (shell, not this page)
