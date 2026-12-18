# Shape: Web Reports tech pay (B235)

## Scope

The owner web's `/insights` page gets the **Monthly technician payroll** card of design 07, but
with Jovi's pay rule: each tech's **share from the percent split** (F4, F5), never approved hours
x hourly rate. Edan, issue #220 (2026-12-18): "Web Reports shows each tech's share from the
ledger (percent split, like Money). Drop hours x rate from the design; no new data model." The
card has its own Excel download (the design's "Export payroll CSV"; F12 says Excel).

Sources: product spec F4 (split: parts paid back first, then the tech's percent), F5, F9 ("by
tech", "business profit (after tech share and parts)"), F12 ("Excel export on every filtered
list, month ...: download on web", "summary per tech"), 8.6 (monthly analytics owner full;
export owner yes); v0-acceptance F4 (the $200 / $40 / 35% example: share $56, cents, a loss
shared by the percent), F9/F12 (months by the business time zone, canceled not in revenue, the
file matches the screen).

## Design (which frame wins)

- `design/web/07-reports-and-payroll-owner-and-dispatcher` Default and Long content: the card
  "Monthly technician payroll", a subtitle, the **Export payroll** button top right, a table
  with one row per tech and a bold Total row
- Columns: design has Technician, Paid jobs, Collected revenue, Approved hours, Pay rate, Gross
  pay. Hours and rate go (Edan #220). Ours: **Technician, Jobs, Revenue, Parts paid back, Tech
  share** (share takes gross pay's place, last, bold in Total)
- Subtitle (replaces "Approved hours x hourly rate, before deductions"): "{Month} · Each tech's
  share from the percent split, after parts are paid back"
- Button "Export payroll" with the download icon (Excel, as B106 chose Excel over CSV). The page
  header's Export to Excel (jobs) stays as is
- States follow the page (07): skeleton rows while loading, its own error with Try again (as the
  breakdown cards), offline keeps the held table and turns Export payroll off

## Numbers (the API decides; the web only shows)

For one business and one month (business time zone), over **done jobs closed in the month**
(the same rows as the Revenue and Business profit tiles, `analytics.monthly_stats`, B177), per
tech:

- **Jobs** = done jobs; **Revenue** = sum of their amounts
- **Parts paid back** = parts the tech paid (`parts_tech_cents`)
- **Tech share** = the tech's split share minus the parts paid back
  (`tech_share_cents - parts_tech_cents`), the same number as the phone's "earnings" in My month
  (B144). It already holds owner corrections (a correction rewrites the job's shares and
  `monthly_stats` follows by trigger), so it matches the split the ledger wrote
- A tech with only canceled jobs in the month has no line; former techs keep their line (name,
  or "Former tech" when null)
- Order: share most first, then name, then tech id. **Total** = the sums of the lines (one
  business, ADR 0010)
- Share can be below 0 (parts cost more than the job, loss shared by the percent, F4)

## Contract (written in this phase, `packages/shared/src/contract/analytics.ts`)

| Method | Path                    | Access               | Input                                    | Answer                                                     | Errors                                                                                                     |
| ------ | ----------------------- | -------------------- | ---------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/v1/insights/tech-pay` | `analytics.view_all` | query `businessId`, `month?` (`yyyy-mm`) | `timeZone`, `month`, `techs[]` (`TechPayLine`), `total`    | 400 `validation_failed`, 403 `permission_denied` (no `analytics.view_all`), 404 `not_found` (not a member) |
| POST   | `/v1/exports/tech-pay`  | `export.run`         | body `businessId`, `month` (required)    | `fileBase64`, `mimeType` (xlsx), `month`, `techs`, `total` | 400, 403 `permission_denied` (no `export.run`, or no `analytics.view_all`, live), 404                      |

`TechPayLine`: `techId`, `name` (nullable), `jobsDone` (>= 1), `revenueCents`,
`partsPaidBackCents`, `shareCents`. `total`: the same four numbers. Month omitted on GET: the
business's current month (as `getMonthInsights`). Export month is required so the file is the
month on screen. Both routes are exported from `@jovi/shared`, not yet in `analyticsRoutes`
(test-writer adds them and runs `pnpm contract`).

## API

- New migration: definer function `analytics.tech_pay_of(business, month)` (`search_path = ''`)
  reading `analytics.monthly_stats` grouped by tech where `jobs_done > 0`, names from
  `identity.member_name`; a door function checks membership and
  `platform.can(business, 'analytics.view_all')` live (42501 otherwise), granted to `jovi_api`
  only. The export's audit door `audit.record_tech_pay_export(business, techs)` checks membership
  and `export.run` live (42501), keeps `{"techs": n}` on `analytics.monthly_stats`, and runs
  before the file is built. **No table change**
- `apps/api/src/modules/analytics`: `TechPayRepo` port, `adapters/db/tech-pay.repo.ts`,
  `application/get-tech-pay.ts`, `application/export-tech-pay.ts` (one sheet "Tech pay":
  Technician, Jobs, Revenue, Parts paid back, Tech share, then a Total row; money through
  `dollars` and `MONEY_FORMAT` in `sheet-cells.ts`; one `export.run` audit row with the tech
  count, no personal value, through `TechPayRepo.recordExport` before the file is built), routes in `tech-pay.routes.ts`. Handlers use
  `assertCan` (export: both `export.run` and `analytics.view_all`); the database's live "no
  longer allowed" is 403, "not a member" is 404

## Web (`apps/web/src/features/insights`)

- `tech-pay.ts` (plain `.ts`): table rows and words from the answer (`formatMoney`, "Former
  tech", "−$3.50"), file name "Jovi · Tech pay · Dec 2026.xlsx", banners; `api.ts` gains
  `getTechPay` and `exportTechPay`; `hooks/use-tech-pay.ts` (TanStack Query, key by business
  and month); the download through the existing `download.ts`
- `components/TechPayCard.tsx` (no hooks), shown under the breakdown cards for the shown month;
  words in `src/i18n/en.ts`; `features/ui` `Table`, `Button`, `EmptyState`

## Decisions (autopilot, small and reversible)

- **Columns**: Parts paid back is shown so the owner sees why share and revenue differ; no
  "Split %" column (a job percent beats the tech percent, so one tech can have many)
- **Share = after parts** (as the phone's earnings and F9's "after tech share and parts"); parts
  sit in their own column, so nothing is hidden
- **Closed month, not settlement week**: the table is the page's month (F9); who owes whom stays
  on Money (B102)
- **Own route, not inside `getMonthBreakdowns`**: the table and the file read one function, so
  the file always matches the screen (v0-acceptance F12)
- **Export payroll** shows only with `export.run` (the page already needs `analytics.view_all`);
  success banner "Downloaded tech pay · 4 techs · $13,549.00" from the answer; failure banner
  "Export failed" with Try again; a business change clears the banner (as B106)
- **Empty month** (no done job): the card reads "No tech pay this month" and Export payroll is
  off (the page's empty state already covers a month with no jobs)
- **No "Technician pay MTD" tile**: the item names the table and its export; the tile row stays
  B106's five

## Out of scope

- Hours, pay rates, approved hours (Edan #220: no new data model)
- A "Tech pay" tile among the top numbers (small follow-up if Edan wants it)
- "All technicians" and "All job types" chips, custom date ranges (Dec 1-15): the page is per
  month (B106)
- Pay run, approval, disputes, payout history (`design/web/new-money-and-payroll-web`): not V0
- Tech share in the job list export's `Per tech` sheet (B193 follow-up): separate file here
- A tech's own pay on web: techs use My month on the phone (B144)
