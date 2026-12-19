# Shape: Monthly archive on web (B189, W5b)

## Scope

The owner web's **Monthly archive** (History) page (`design/web/reports-and-payroll`, Figma
`72:3368`, approved 2026-12-13): every month since the business started, newest first, with
revenue, profit, jobs and whether the month is settled, filtered by year chips; a click on a
month opens This month (B106) at that month. Product spec F12 ("Monthly archive (newest first:
revenue, profit, jobs, settlement open/closed)", "owner sees all"); v0-acceptance "F9, F12"
(monthly revenue by close date in the business time zone; the API decides every number).
Read only. **No API, contract or DB change**: the page reuses B71's `listHistoryMonths`.

## Routes used (existing only)

| Method | Path                 | Access      | Used for                                                                       |
| ------ | -------------------- | ----------- | ------------------------------------------------------------------------------ |
| GET    | `/v1/history/months` | `signed_in` | `listHistoryMonths` (B71): `years`, `months` (numbers and `settlement`)        |
| GET    | `/v1/insights/month` | `signed_in` | `getMonthInsights` (B26), already on This month, now with `month` from the URL |

## The page (`/insights/history?year=2026`)

1. **Header** (`PageHeader`): title "History", subtitle "Every month since you started. Open a
   month to see its numbers and closed jobs." (design words). No Export button, no search box
   (see Out of scope)
2. **Year chips**: one chip per line of the answer's `years` (newest first), then **All time**.
   The pressed chip is the URL search `year` (`yyyy` or `all`); none or a year not in `years`
   means the newest year. Pressing a chip navigates (replaces `year`), so Back from a month
   returns to the same chip
3. **Table** (`Table` from `features/ui`), the months of the chosen year (All time: every month
   answered), newest first as the API answers. Columns: **Month** ("November 2026", cut with
   "…"), **Revenue** (whole dollars, bold), **Profit** (`businessProfitCents`, whole dollars),
   **Jobs** (`jobsDone`), **Settlement** (`Pill`: Open blue, Closed green, from `settlement`),
   **vs prev.** (revenue against the month before it in the answer, also when that month is in
   another year: "↑ 12%" or "↓ 1%" from B106's `difference` and the `insights.up`/`insights.down`
   words, "Same" at 0, "—" for the oldest month or a month before with $0)
4. **Open a month**: a row is a link to `/insights?month=2026-11`. `/insights` reads `month`
   from its URL search (`yyyy-mm`; missing or wrong: the business's current month, as today);
   the This month month menu now navigates to `/insights?month=…` instead of page state
5. **States** (as B106 and B190, 07 frames): loading (`LoadingState` skeleton rows, "Calculating
   revenue…"), error ("Reports couldn't load", Try again asks again), offline banner above the
   held months, "Couldn't refresh" banner when a reload fails with months held, 403/404 drop
   the held months and show the error, "No access to insights" with no business holding
   `analytics.view_all`, nothing asked. A month with no jobs shows "$0" and "0" (as B190); a
   business with no month with a job shows the 07 Empty state (B215:
   `agent-os/specs/2026-12-15-1710-history-empty-state`)
6. **Long content** (07): many months scroll in the table; values stay on one line, cut with "…"

## Decisions (autopilot, small and reversible)

- **A child route** `/insights/history` (sidebar keeps Insights marked by prefix, as B190), the
  year in the URL search (not private, so the URL rule allows it)
- **Business**: the first business by id holding `analytics.view_all` (`viewAllBusiness`, as
  B106). The API answers `scope` `business` for it; the page shows `businessProfitCents`
- **Settlement pill shows the API's `settlement` as is**. Its meaning per month is B71's
  autopilot rule, asked in needs-edan issue #252; a change there changes the API only
- **vs prev. is display only**: two numbers of the same answer through B106's `difference` (the
  This month change line rule), no new number is computed
- **Month link through the URL search**, so This month, the menu and Back agree; logic in plain
  `.ts` (`archive.ts`: year search, chips, rows, vs prev. words, page state; `insights.ts`:
  `insightsSearch`) tested in node; `ArchivePanel` (no hooks) with `renderToString`; hooks in
  `hooks/use-archive.ts`

## Out of scope

- **Entry point to History**: no approved frame links to it. The designed candidate is the
  **Full year** chip on This month (needs-edan #262, option 1, undecided). Until Edan answers,
  the page is reached by its URL only. Candidate row: "Full year chip on This month opens
  History at that year (F12; from B190, B189)"
- **Avg. ticket** column: `listHistoryMonths` has no average; adding `averageCents` is an API and
  migration change. Built in B210: `agent-os/specs/2026-12-15-1630-archive-avg-ticket`
- **Export to Excel** on History: no route exports the months list (B71 out of scope). Built in
  B211 with the year's jobs (`exportJobs`): `agent-os/specs/2026-12-15-1700-archive-export`
- **Search box** in the header ("Search name, phone, address, job #"): the shell's search, not
  this page
- Opening a month's closed jobs list (needs the close-date job filter, row from B27), settle-ups
  per month, the tech's view (techs use the phone), imported years (V1)
