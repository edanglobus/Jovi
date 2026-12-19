# Shape: Monthly breakdowns API and web cards (B191)

## Scope

The rest of the owner web's **This month** page (`design/web/reports-and-payroll` This month,
Figma `72:2594`, approved 2026-12-13) that B106 left out: the **Highlights** row above the tiles,
and the **6-month revenue**, **Profit by job type** and **By technician** cards below them.
Product spec F9 ("Breakdowns: by tech, job type ...", "6-month trend; 2-3 rule-based insight
cards (no AI in V0)", business profit "after tech share and parts"); 8.6 ("Monthly analytics:
owner full, tech own only"); v0-acceptance "F9, F12" (revenue by close date in the business time
zone, canceled not in revenue, a tech sees only their own numbers). One new read-only route,
one new migration with read-only functions, no table change.

## Route (contract first: `packages/shared/src/contract/analytics.ts`)

| Method | Path                      | Access      | Id                   |
| ------ | ------------------------- | ----------- | -------------------- |
| GET    | `/v1/insights/breakdowns` | `signed_in` | `getMonthBreakdowns` |

- **Input** (query): `businessId` (uuid), `month` (`yyyy-mm`, optional: the business's current
  month by its time zone, as `getMonthInsights`)
- **Access**: as `getMonthInsights` (8.6 "own only", one route for both): `signed_in` plus
  `assertMember`; the definer function `analytics.month_breakdowns` checks membership live
  (`platform.my_business_ids()`, else 42501 → 404) and widens from the caller's own jobs to the
  business by `analytics.view_all`, live
- **Answer 200**: `timeZone`, `month`, `scope` (`business` | `own`),
  `revenueByMonth` (6 items, oldest first, `{ month, revenueCents }`), `bestMonth` (month with the
  most revenue, latest on a tie, null when all 0), `profitByJobType` (`{ jobTypeId, name,
  jobsDone, profitCents }[]`, most profit first, then name, then id; null in scope own),
  `byTech` (`{ techId, name, jobsDone, revenueCents }[]`, most revenue first, then name, then id;
  `techId` null is one line for done jobs with no tech; in scope own only the caller's line),
  `highlights` (at most `MAX_HIGHLIGHTS` = 3, in `highlightKinds` order; empty in scope own)
- **Errors**: 400 `validation_failed` (businessId or month wrong), 404 `not_found` (not in the
  business, also when removed after the token). Auth errors from `/v1`
- Shared: `BREAKDOWN_TREND_MONTHS`, `MAX_HIGHLIGHTS`, `highlightKinds`, `highlightSchema`,
  `Highlight`, `MonthBreakdowns`. Not in `analyticsRoutes` yet (the drift test refuses a route
  the API doesn't serve); `test-writer` adds it and runs `pnpm contract`

## Numbers (same rules as B26, so the cards add up to the tiles)

- A job counts in a month when it is **done** and its `closed_at` is in that month in the
  business time zone; deleted jobs count nowhere; canceled jobs are not in any breakdown
- **Revenue** is `amount_cents` (the corrected amount after a fix). **Business profit** per job is
  `business_share_cents` minus parts the business paid (`job_parts.paid_by = 'business'`), the
  same as `analytics.numbers_of`. It can be below 0 (parts above the share)
- So: the last `revenueByMonth` item equals `getMonthInsights` `current.revenueCents`, the one
  before it `previous.revenueCents`; `byTech` revenues add up to `current.revenueCents`;
  `profitByJobType` profits add up to `current.businessProfitCents`
- One business per call: money is never added across businesses (ADR 0010)
- Read live from `jobs.jobs`, `jobs.job_parts`, `jobs.job_types` and `identity.member_name`,
  through a new granted-to-no-one helper `jobs.done_in(business, from, to)` (id, closed_at,
  tech_id, job_type_id, job type name, amount, profit) like `jobs.closed_in`. B177
  (`monthly_stats`) will move all analytics reads to the summary table later

## Highlights (rule-based, no AI; F9 "2-3 insight cards")

Checked in this order; each that applies adds one card; none applies → no Highlights row.

1. `top_job_type`: the job type with the most business profit, with its `profitCents`, `jobsDone`
   and `shareBasisPoints` of the month's business profit (half up). Only when the month's
   profit is above 0, that type's profit is above 0, and 2 or more job types have done jobs.
   Skipped when its share would be above 10000 basis points (other types lost money), so the
   share never breaks the contract's max (decided in review, 2026-12-15).
   Card: "AC service call was 38% of profit", "$4,210 from 54 jobs" (design)
2. `top_tech`: the tech with the most revenue (ties: name, then id; never the no-tech line),
   with `revenueCents`, `jobsDone`, `shareBasisPoints` of the month's revenue. Only when revenue is
   above 0 and 2 or more techs have revenue. Card: "Dani brought in 41% of revenue", "$7,540
   from 58 jobs"
3. `best_month`: the asked month's revenue is above each of the 5 months before it, and one of
   those had revenue above 0. Card: "November is your best month in 6", "$18,420 revenue"

## Web (`apps/web/src/features/insights`, B106's page)

1. **Highlights** row (between the chips and the tiles): one card per highlight, sparkle icon,
   title and subtitle as above, one line each cut with "…" (07 Long content). No chevron (open
   the jobs is out of scope)
2. **6-month revenue** card: subtitle "{Month} is your best month" from `bestMonth` (none when
   null); six bars, height by revenue against the highest (0 → empty bar), the asked month
   in the primary colour, the others grey; short month names under the bars ("Jun"); a bar's
   title text gives its amount ("$18,420")
3. **Profit by job type** card: subtitle "After parts and tech share"; at most 5 rows: when more
   than 5 job types, the first 4 and **Other** (sum of the rest, one business, cents); each row
   name, amount ("$4,210", "−$40" below 0) and a bar sized against the highest row (below 0 → 0)
4. **By technician** card: subtitle "Revenue from jobs each tech closed"; a row per `byTech`
   line: initial avatar, name ("Unassigned" for no tech, "Former tech" when the name is null),
   "58 jobs", revenue
5. **States**: the breakdowns ask runs beside the month ask (`breakdownsQuery`, same business
   and month). Loading: three skeleton cards; failed: one "Breakdowns couldn't load" line with
   Try again in place of the cards (the tiles stay); offline with data held: shown under the
   page's offline banner. Empty month (B106 empty state): no highlights or cards. 403/404: the
   held breakdowns go. The page's month and business change drop the held breakdowns
6. Words in `src/i18n/en.ts`, logic in plain `.ts` (`breakdowns.ts`) tested in node, the cards in
   `components/` with `renderToString`, the hook in `hooks/use-breakdowns.ts`

## Decisions (autopilot, small and reversible)

- **One new route**, not more fields on `getMonthInsights`: the phone's This month and Compare
  don't need the breakdowns, so they stay light; the page asks both side by side
- **Highlight rules** are the three above: the design's first card (job type share of profit),
  plus two that use only this route's data. The design's other two cards need response times
  and payment methods (Out of scope). The API picks them (business logic in the API); the web
  only words them. Shares are basis points half up, like the cancel rate; the web shows whole
  percent half up
- **Tech scope**: same route, scope own (8.6 "own only"), like `getMonthInsights`: own revenue
  trend, own line in `byTech`, no profit by job type (business profit is owner only; the tech
  has `myMonth.byJobType`), no highlights. The web page is owner only anyway
- **"Other" folding on the web**: the API sends every job type (B192 and the phone can reuse
  it); the card folds after 4 rows. Adding cents of one business is display, not a decision
- **`bestMonth` from the API** so the subtitle and the `best_month` highlight read the same
  numbers; ties name the latest month
- **No-tech line**: a done job always has a tech today, but the column allows null; one
  "Unassigned" line keeps the sum equal to revenue
- **Live sums** until B177's `monthly_stats`; 6 months of one business is a small read

## Out of scope

- **Response times** (F9 "create to accept, create to arrive"): the "accepts in 1m 50s" line on
  By technician and the "offers waited over 5 minutes" highlight. No backlog row covers them.
  Candidate row: "Response times on This month: create to accept and to arrive per tech, slow
  offers highlight (F9; from B191)"
- **Payment method share** highlight ("Cash was 61% of payments") and breakdowns by city or
  area, payment method, lead source, day and hour: **B192**
- **Click a bar, row or highlight to open the filtered jobs** (F9, F10): needs filters in the
  jobs page URL (issue #183); no chevrons until then
- **New reviews** tile: no reviews data in V0
- Breakdowns on the phone, on Compare periods, or for a year
- `monthly_stats` summary table (B177)
