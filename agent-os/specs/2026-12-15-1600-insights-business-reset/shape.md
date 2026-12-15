# Shape: This month resets on business change (B212)

## Scope

Before B189, web This month (B106, spec `2026-12-15-0555-web-insights`) dropped the picked month
when the business in view changed, so the new business opened at its own current month ("A new
business starts clean"). B189 (spec `2026-12-15-1520-monthly-archive-web`) moved the month into
the URL search (`/insights?month=2026-10`) and removed that reset, so business B is asked for the
month picked on business A. This restores B106's behavior with the month in the URL: when the
business in view changes, the page navigates to `/insights` with an empty search and asks B with
no month (B's current month, as the API answers). Product spec F9 (This month, month picker), 8.6
(owner sees the business in view); v0-acceptance "F9, F12".
**No API, contract or DB change.** Web only, `apps/web/src/features/insights`.

## Behavior

1. **Business change** (`viewAllBusiness` answers another id than the last render): if the URL
   has a `month`, navigate to `/insights` with `search: {}` and `replace: true` (Back does not
   return to A's month under B). The menu shuts and the export is reset, as today
2. **No ask with A's month**: until the URL change lands, the month counts as none for the new
   business, so `getMonthInsights` is never asked for B with A's month
3. **Opening is not a change**: the first render (a History link to `/insights?month=2026-11`, a
   reload, a shared URL) keeps the URL's month. The same business rendering again keeps it too
4. Without a `month` in the URL nothing navigates

## Decisions (autopilot, small and reversible)

- **Replace, not push**: A's month under B is not a page the owner chose, so it is not kept in
  history
- **The reset lives in `hooks/use-insights.ts`** next to the existing "A new business starts with
  the menu shut" block (render-time business compare); the navigation runs in an effect, the
  "counts as none" rule in render, so no ask goes out with A's month

## Out of scope

- Compare periods (`/insights/compare?month=&with=`, B190) and History (`/insights/history?year=`,
  B189) keep their URL search on a business change. Any month or year is valid for any business,
  and no approved spec asks for a reset there. Candidate row if wanted: "Web Compare and History
  go back to their defaults when the business in view changes (F9, F12; from B212)"
- A business picker on web (the business in view is still the first by id with
  `analytics.view_all`)
