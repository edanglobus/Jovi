# Shape: getting around the web

Edan approved the 18 design changes of 2026-12-27. This is the web part: 7 (web), 8, 11, 13 (web pages) and 16.
Pictures: project files `jovi/design-opinion-1227/` (`navigation-and-parts` 9 to 11, `hard-moments` 13).

## What changes

1. **Customers table (16)**: with a panel beside it, a narrow table shows only Customer and Last job, as the Jobs
   table does (`besideNeeds`). At 1280 px nothing is cut off
2. **Job panel buttons (13)**: Cancel job at the start in red text, Edit job, then the next step last. Close the job is the
   main button in every status that has it (was: only after Arrived, B521), as in the picture
3. **Trail in the job panel (11)**: a job opened from a customer or a tech says "Peter Lang / Job #1005"; the number leaves
   the status line
4. **Breadcrumbs (11)**: one `Breadcrumb` of `features/ui` on every inner page: Money / Jobs to settle, Money or Insights /
   History, Insights / Compare periods, / Customers who come back, / a tech, Jobs / #1005 / Estimate or Invoice.
   History opened from Money keeps the side menu on Money (`?from=money`, kept over a year change and a reload)
5. **Calendar (8)**: today's Day has its own scroll and opens at the current time; the tech names stay on top;
   columns shrink so more techs fit
6. **After Assign (7)**: a small message says who got the job, with Change

## Decisions (small, can change)

- A breadcrumb link takes the text color with a line under it, not the picture's blue: on a background's color the blue is too
  weak to read (B673, 4.1 to 1)
- Tabs (Settings) and the main pages have no breadcrumb
- Blue main button (12) and the shared red text Button come from the thread that owns `Button`

## Touches

`apps/web/src/features` (customers, jobs, insights, money, shell, calendar, dashboard, ui), `packages/ui/src/web` (Drawer,
CalendarDay, Toast). No API or database change. Permissions stay as they are: the API decides.
