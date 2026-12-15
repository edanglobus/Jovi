# Shape: Compare months on web (B190, W5c)

## Scope

The owner web's **Compare periods** view (`design/web/reports-and-payroll`, Figma `72:3535`,
approved 2026-12-13): two months side by side, or a month against the same month last year,
with a **Difference** column. Opened from two new chips on This month (B106): **vs {last month}**
and **Compare…**. Product spec F12 ("compare two periods, year view") and F9 ("compare to last
month"); v0-acceptance "F9, F12" (the API decides every number: revenue by close date in the
business time zone, canceled only in the cancel rate). Read only. **No API, contract or DB
change**: the page asks the existing `getMonthInsights` once per month and reads `current`.

## Routes used (existing only)

| Method | Path                 | Access      | Used for                                                      |
| ------ | -------------------- | ----------- | ------------------------------------------------------------- |
| GET    | `/v1/insights/month` | `signed_in` | `getMonthInsights` (B26): one call per month shown, `current` |

## The page (`/insights/compare?month=2026-11&with=2025-11`)

1. **Header** (`PageHeader`): title "Compare periods", subtitle "Pick two months, or the same
   month last year. Differences are highlighted." No Export button (see Out of scope)
2. **Chips**: month A chip, "vs", month B chip (each the B106 `MonthMenu`), then a **Same month
   last year** chip that sets B to A minus 12 months and shows pressed while B is that month.
   Each menu offers the business's current month and the **23 before** (two years, so last
   year's same month can be picked), newest first. Picking a month replaces the URL search
3. **Three cards** (one `CompareCard` component): A and B list Revenue, Business profit, Jobs,
   Avg. ticket, Cancel rate in the This month formats ("$18,420", "142", "4.2%", "—" for null).
   Card titles are the long month ("November 2026"); subtitles "This year" and "Last year" only
   when B is A's same month last year, else none. **Difference** card, subtitle "November 2026
   vs 2025" when the month name is the same, else "November 2026 vs October 2026":
   Revenue and Business profit in percent of B ("+42%", whole, half up), Jobs as a count
   ("+38"), Avg. ticket in whole dollars ("+$5"), Cancel rate in points ("−1.7 pt"). Green when
   good, red when bad (a rise in cancel rate is bad), "Same" at 0, "—" when either value is
   null or B is 0 for a percent
4. **This month chips** (B106 page, beside the month chip): **vs Oct** opens compare with
   `month` = shown, `with` = month before; **Compare…** with `with` = same month last year
5. **States** (as B106, 07 frames): loading (three skeleton cards, "Calculating revenue…"),
   error when either month fails ("Reports couldn't load", Try again asks both again), offline
   banner above held numbers, stale banner when a reload fails while held, 403/404 drop held
   numbers and show the error, "No access to insights" with no business holding
   `analytics.view_all`, nothing asked. No empty state: a month with no jobs shows its zeros
6. **Long content** (07): values stay on one line, cut with "…"

## Decisions (autopilot, small and reversible)

- **A child route, months in the URL search** (`month`, `with`, both `yyyy-mm`): the sidebar
  keeps Insights marked (prefix match), Back works, and This month's chips can link to it. Months
  are not private, so the URL rule (filters with phones or names stay out of URLs) does not apply.
  A missing or wrong `month` means the business's current month (the no-month answer); a missing
  or wrong `with` means A's same month last year (the design's default)
- **Two calls, not a new route**: `getMonthInsights` with `month` A and with `month` B, keys from
  `insightsQuery`, so This month's cache is reused. The menus' anchor (the business's current
  month) comes from the no-month call, the one This month already holds
- **Same month twice is allowed**: the Difference reads "Same" on every line
- **One difference rule**: the This month change line and the Difference column share one plain
  function (`difference`: amount, up or down, good or bad, or none); only the words differ
  ("↑ 12% vs Oct" against "+42%")
- **`monthChoices(current, count = 12)`** in `@jovi/shared` takes an optional count (24 here);
  the phone and This month keep 12
- **Logic in plain `.ts`** (`compare.ts`: search parsing, rows, difference words, subtitles,
  page state) tested in node; `ComparePanel` (no hooks) with `renderToString`; hooks in
  `hooks/use-compare.ts`

## Out of scope

- **Year view** and the **Full year** chip (F12 "year view"): the only designed year view is
  the History page's year chips (2026, 2025, All time; Monthly archive frame `72:3368`), which is
  B189's page. needs-edan: is that the year view, with "Full year" opening History at the year,
  or does a year page need its own design? Candidate row: "Full year chip on This month opens
  History at that year (F12; from B190, after B189)"
- **Export to Excel on Compare periods** (in the design): no job list on this page, so what the
  file holds is a product choice (both months' jobs, a summary sheet, or two files?). needs-edan.
  Candidate row: "Export to Excel on Compare periods (F12; from B190)"
- Comparing ranges other than whole months (weeks, custom dates), more than two months
- Breakdowns, highlights and new reviews (B191, B192), tech's compare on the phone
