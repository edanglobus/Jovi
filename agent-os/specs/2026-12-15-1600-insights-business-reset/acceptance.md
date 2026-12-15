# Acceptance: This month resets on business change (B212)

Each line becomes one test with the same words. Tests are written before code.
Sources: spec `2026-12-15-0555-web-insights` (B106: a business change starts clean, B's month
asked with no month), product spec F9 (This month, month picker) and 8.6; spec
`2026-12-15-1520-monthly-archive-web` (B189: the month in the URL search, `/insights?month=`).

## Business change (permissions, display only; the API decides, 8.6)

- [x] Given `/insights?month=2026-10` shows business A, when the business in view changes to B, then the URL becomes `/insights` with no `month`
- [x] Given `/insights?month=2026-10` shows business A, when the business in view changes to B, then `getMonthInsights` is never asked for B with month 2026-10, B is asked with no month, and the title reads B's current month
- [x] Given `/insights?month=2026-10` shows business A and its menu is open, when the business in view changes to B, then the menu is shut
- [x] Given `/insights` with no `month` shows business A, when the business in view changes to B, then the URL stays `/insights` and B is asked with no month
- [x] Given B shows after the reset, when the owner picks October 2026 in the month menu, then the URL becomes `/insights?month=2026-10` and B is asked for 2026-10

## Opening keeps the month

- [x] Given the page opens at `/insights?month=2026-11`, when it shows, then `getMonthInsights` gets month 2026-11 and the URL keeps `month=2026-11`
- [x] Given `/insights?month=2026-10` shows business A, when the page renders again with A still in view, then the URL keeps `month=2026-10` and the title still reads "October 2026"

## Out of scope

- Compare periods and History keep their URL search on a business change; a business picker on
  web. See `shape.md`
