# Shape: Monthly archive and Excel export per settlement (B71)

## Scope

F12, second slice after B27: the History screen (Months) lists every month newest first with
revenue, profit (tech: earnings), jobs and a Closed/Open settlement pill, grouped by year; a month
opens the existing Month detail (B27), whose subtitle now says whether its settlement is open or
closed. The API also answers one closed settlement as an Excel file (its jobs, its ledger moves,
its total), for the settle-up screens to come and for web (B102).

Designs (approved 2026-12-13):

- `design/mobile/owner-companion-history-and-export/`: History / Default (eyebrow "Money", title
  "History", subtitle "Every month since you started. Tap a month to see its numbers and closed
  jobs.", year card "2026 · $94,920 revenue · 747 jobs so far", month rows "November ·
  $18,420 · profit $9,870 · 142 jobs" with Open/Closed pill and chevron); Month detail / Default
  (subtitle "Settlement open · closes Fri, Dec 12. Export sends exactly what you see.")
- `design/mobile/states-history-and-export/`: History Empty, Loading, Error, Offline, Long content
- `design/mobile/earnings/earnings-my-settle-ups-history.png`: the tech's settle-ups list (not
  built here, see Out of scope)

## Routes

Contract in `packages/shared/src/contract/analytics.ts` (exported from `@jovi/shared`), not yet
in `analyticsRoutes`: `test-writer` adds them with the red tests and runs `pnpm contract`.

| Method | Path                                     | Access             | Errors                                                            |
| ------ | ---------------------------------------- | ------------------ | ----------------------------------------------------------------- |
| GET    | `/v1/history/months`                     | `signed_in`        | 400 `validation_failed`, 404 `not_found`                          |
| GET    | `/v1/exports/settlements/{settlementId}` | `balance.view_own` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

### `listHistoryMonths` (query `businessId`)

- **Answer 200**: `{ timeZone, scope, years[], months[] }`. `months`: from the business's
  current month back to the month it was created (business time zone), every month even with 0
  jobs, newest first, at most `HISTORY_MAX_MONTHS`. Each: `month`, `revenueCents`, `jobsDone`,
  `businessProfitCents` (scope business) or `earningsCents` (scope own), `settlement`. `years`:
  one line per year in `months`, sums of its months (revenue and jobs), so the phone adds nothing
- **Numbers** are the same as `getMonthInsights` for that month and scope (jobs closed in the
  month, business time zone): reuse `analytics.numbers_of` per month in one call
- **Scope**: `business` when the caller holds `analytics.view_all` (live), else `own` (only
  their jobs and their ledger moves), as B26
- **Settlement state** (`monthSettlementStates`): `open` when the month is the current one, or a
  ledger move written in the month (business time zone; scope own: only the caller's moves) is in
  no settlement; else `closed`. A month with no moves that is over is `closed`. Corrections in a
  later week count in the month they were written (F12 "fixes are new correction moves")
- **DB**: new migration, read only, no table change: `analytics.history_months(business)`
  (definer, checks the caller as `analytics.month_numbers` does), with a ledger door function
  (`ledger.unsettled_in(business, from, to, tech)`, granted to no one) for the state. Adapter in
  `apps/api/src/modules/analytics/adapters/db`, use case `list-history-months.ts`

### `exportSettlement` (params `settlementId`, query `businessId`)

- **Answer 200**: `{ fileBase64, mimeType, settlement, jobs }`. `settlement` is the same object
  `getSettlement` answers, so the file and the screen agree
- **Who**: the settlement's tech, or a caller who sees every balance (`balance.view_all`, live);
  else 404 (same rule and words as `getSettlement`). Business B's settlement: 404
- **Sheets** (through the existing `spreadsheet` integration, `SheetPort`):
  - `Jobs`: one row per distinct job of the settled moves, closed date newest first: Closed
    (business time zone), Job type, Customer, Amount (dollars, 2 decimals), Tech move (sum of
    this job's settled moves, dollars). For a caller without `job.view_all` the Customer cell is
    empty for a job closed 24 hours ago or more (same rule as `searchJobs`)
  - `Moves`: every settled move, newest first: Date, Kind (Job / Correction), Job type, Amount
    (dollars, sign from the tech's side)
  - `Summary`: Tech, Closed at, Moves, Jobs, Total; Total equals `settlement.amountCents` and the
    sum of the Moves sheet
- **DB**: new definer read `analytics.settlement_export(business, settlement)` checking the
  caller, reading `ledger.settlements`, `settlement_entries`, `ledger_entries` and the job fields
  through a jobs door function granted to no one (pattern `jobs.closed_in`). No edit of files in
  `apps/api/src/modules/jobs` or `ledger` (jobs: open PR #240)
- **Audit**: one `export.run` entry for the business, row = the settlement id, no personal value (as B27)
- Read-only: the route writes no ledger row; a settled settlement cannot change (v0-acceptance
  "An old settlement opens read-only")

## Phone

- **History screen**: `apps/mobile/src/features/history/screens/HistoryScreen.tsx`, route
  `apps/mobile/src/app/history/index.tsx`. The Money tab `HistoryLink` now opens it (not the
  current month); Month detail Back goes to History. Year cards, then month rows: "<Month>" +
  "$18,420 · profit $9,870 · 142 jobs" (tech: "· earned $X"), pill Open (blue) / Closed
  (green) from `settlement`, chevron opens `history/[month]`. Whole dollars as in the design
  through the shared money format. Text through `t()`, values from tokens; a pill the app has
  elsewhere is reused from `@jovi/ui`, else added there
- **Month detail subtitle**: "Settlement open. Export sends exactly what you see." or "Settlement
  closed. ..." from the same `listHistoryMonths` query (React Query cache, one hook)
- **States** from `states-history-and-export` History: Empty (business has no month with a job),
  Loading, Error (Try again), Offline, Long content
- Hooks hold the logic (`use-history-months.ts`); the screen only shows

## Decisions (autopilot, small and reversible)

- **Month settlement state** is derived (no stored month close): open while any move written in
  the month is unsettled. The pilot settles weekly per tech, so a month turns closed after the last
  week touching it is settled. Product question for Edan (needs-edan): is this the meaning of
  "settlement open/closed" per month?
- **"closes Fri, Dec 12"** in the design needs a settle-up weekday the business does not have yet
  (settlements close by hand, B18). The subtitle shows only "Settlement open/closed" until a
  weekday setting exists (follow-up row)
- **Settle-ups switch, settlement detail and phone export per settlement**: the approved designs
  hold the tech's "My settle-ups" list but no screen for one settle-up with its jobs, and no
  owner Settle-ups list. Not invented: "Design missing (Edan)" (follow-up row, `blocked`). The
  History screen shows no Months / Settle-ups switch until then. The export route ships now (web
  B102 and the coming screens use it)
- **History export button** (top-right on History) and **Compare two months**: not built (export
  of the months list and compare are follow-ups from B27)
- **One request, file in the answer** (as B27); Storage and signed link come with B106

## Out of scope (follow-up rows)

- Settle-ups tab (owner list across techs, tech "My settle-ups" with "Right now"), one settle-up
  with its jobs, phone export per settlement: "Design missing (Edan)" for the settle-up detail
  and the owner list
- Settle-up weekday ("closes Fri, Dec 12"): row "Business settle-up weekday shown on History and
  My settle-ups (F5, F12; from B71)"
- Export of the months list (History export button), compare two months, year view, PDF
- Imported past years (F12 import, V1): the archive starts at the business's created month
