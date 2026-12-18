# Shape: History list and Excel export of the filtered list (B27)

## Scope

F12, first slice: the owner (or tech) opens one month's job list from Money, narrows it with
the search filters (B24), and exports exactly that list to Excel through the phone share sheet.
The months list (History / Months, Settle-ups), settlement pill, compare and past job screens
are later rows (B71 and follow-ups below).

Designs (approved 2026-12-13):

- `design/mobile/owner-companion-history-and-export/`: Month detail / Default (header, Revenue
  and Profit tiles, chips Filters · Closed · All techs, "Closed jobs · 142 jobs · newest first",
  export button top-right) and Export to Excel / Sheet (system share sheet, file
  "Jovi · Nov 2026 · 142 jobs.xlsx", size)
- `design/mobile/states-history-and-export/`: Month detail and Export to Excel, each Empty,
  Loading, Error, Offline, Long content
- `design/mobile/search-and-filters-shared/`: Filter jobs / Sheet (groups of chips, Reset,
  "Show 23 jobs")

## Route

| Method | Path               | Access                          | Errors                                                                                                       |
| ------ | ------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| POST   | `/v1/exports/jobs` | `signed_in` + `noBusinessCheck` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 422 `export_too_large` (over 10,000 jobs) |

Contract: `exportJobs` in `packages/shared/src/contract/analytics.ts` (with `EXPORT_MAX_JOBS`,
`XLSX_MIME_TYPE`). Body: `checkJobFilters(jobFiltersSchema)`, the search filters of B24 without
paging. `jobFiltersSchema` and `checkJobFilters` are split out of `jobSearchSchema` in
`contract/jobs.ts` (same fields and checks, `searchJobs` unchanged). Not yet in
`analyticsRoutes`: `test-writer` adds it with the red tests and runs `pnpm contract`.

- **POST**: the filters may hold a phone or a name (same rule as `searchJobs`)
- **Answer 200**: `{ fileBase64, mimeType, jobs, totals }`. `jobs` and `totals` are the same
  numbers `searchJobs` answers for the same filters, so the screen and the file always agree
  (v0-acceptance F12)
- **Module**: analytics (architecture: "analytics: monthly totals, insights, export"). It reads
  the list only through the jobs module's door (`createJobsModule(...).searchJobs`, injected in
  `app.ts`), in pages of 1,000, so the export sees exactly the rows, order and visibility of the
  list (tech: own jobs, customer name and address hidden 24 h after close). No new SQL on jobs
  tables, no edit of files in `apps/api/src/modules/jobs` (open PR #192 works there)
- **File**: built by a new `spreadsheet` integration (port `SpreadsheetWriter`, ExcelJS adapter,
  fake) in `apps/api/src/integrations/spreadsheet` (rule: vendors only behind ports). Sheets:
  - `Jobs`: one row per job, list order: Date (business time zone), Job type, Customer, Address,
    Technician, Status, Payment, Amount (dollars from cents, 2 decimals, number format), and
    Business when the list spans more than one business. Hidden customer fields stay empty
  - `Summary`: per business: jobs and total amount (= `totals`); per tech in that business:
    jobs and done amount. Money never added across businesses (ADR 0010)
- **Time zone** of each business for the Date column: read through identity's database door
  `identity.business_time_zone` (as B26). If `jovi_api` may not call it, add a definer read in
  the analytics schema in a new migration (no table change)
- **Audit**: one `export.run` entry per business in the file (`platform/audit`, product spec 8.6
  "every sensitive action ... export"), no personal values
- **Too many**: the first page's `totals` tells the count; over `EXPORT_MAX_JOBS` answers 422
  before any file is built

## Phone

- Feature `apps/mobile/src/features/history` (door `index.ts`), route
  `apps/mobile/src/app/history/[month].tsx` (`month` = `yyyy-mm`), and a History link on the
  Money tab (`app/(tabs)/money.tsx`, one line next to `InsightsLink`) that opens the current
  month. Back goes to Money until the months list (B71) exists
- **Month detail**: title "<Month> <year>", subtitle "Export sends exactly what you see.",
  Revenue and Profit tiles from `getMonthInsights` (tech: "My earnings" as in B26), chips
  Filters (opens the sheet) and Closed (on by default: statuses done and canceled; off: every
  status), list from `searchJobs` with `from`/`to` = the month in the business time zone, "N jobs ·
  newest first" from `totals`, rows "Job type" + "Customer · Tech · Mon d" + amount, paging on
  scroll (`nextCursor`)
- **Filter sheet**: the approved groups that need no new data: Status (Open / Done / Canceled,
  Open = new, offered, accepted, on_the_way, arrived, as B24) and Payment (Cash, Card, Check,
  Zelle, Venmo); Reset; "Show N jobs" counts with `searchJobs` `limit: 1`
- **Export**: the button sends the screen's current filters to `exportJobs`, writes the file to
  the cache with `expo-file-system`, opens the share sheet with `expo-sharing`. File name
  "Jovi · <Mon yyyy> · <N> jobs.xlsx" through `t()`. New native modules: needs a new dev client
  build (note in the PR)
- **States** from `states-history-and-export`: Month detail Empty ("No records for this month",
  Back to history), Loading, Error, Offline, Long content; Export Loading, Error (Try again),
  Offline, Empty (no jobs: export button off)
- Screens thin: filter state and month bounds in hooks, text through `t()`, values from tokens.
  Chips use `ChoiceChips`; a stat tile or list row the insights feature also needs moves down to
  `@jovi/ui`, never imported sideways

## Decisions (autopilot, small and reversible)

- **The month list filters on job start** (`from`/`to` of `searchJobs`), while the Revenue tile
  counts jobs closed in the month (B26). They differ only for a job started in one month and
  closed in the next. A close-date filter needs a change in the jobs module (PR #192 there):
  follow-up row
- **One request, no background job or Storage yet**: product spec F12 says "background job,
  saved to Storage, signed link". At pilot size (2-3 techs, under 10,000 jobs) one request
  builds the file in well under the request limit, and the app shares bytes, not a link. The
  Storage `exports` bucket, its 7-day delete and the signed link come with the web download
  (B106) or when files grow, behind the same route
- **Access**: `signed_in`, like `getMonthInsights`: every member exports the list they may see
  (matrix "Export to Excel: owner yes, tech own only"); the tech role does not hold `export.run`
  and adding it changes identity seeds (open PR #162). `export.run` names the audit entry
- **Ledger moves sheet** (F12 "Sheets: jobs, summary per tech, ledger moves") needs a ledger
  door: follow-up row

## Out of scope (follow-up rows)

- History / Months and Settle-ups list, settlement pill and "Settlement open · closes Fri" line
  (B71)
- Past job read-only screen (rows show a chevron but open nothing yet). Row: "Past job
  read-only: photos, parts, split, status timeline (F12; from B27)"
- Compare periods. Row: "Compare two months or same month last year (F12; from B27)"
- Technician chips ("All techs", sheet Technician group), Amount slider, Custom date, search box
  on the month list. Row: "Month list filters: technician, amount range, custom date, search
  (F10, F12; from B27)" (tech names: B153)
- Close-date filter. Row: "Filter jobs by close date so the month list matches monthly revenue
  (F10, F12; from B27)"
- Ledger moves sheet. Row: "Ledger moves sheet in the Excel export (F12; from B27)"
- Export through Storage `exports` bucket, background job, signed link (with B106 web download)
- Job number `#1042` in rows (no job number yet; needs-edan from B24)
- PDF export, saved filters (B153), export on other lists (settlement: B71)
