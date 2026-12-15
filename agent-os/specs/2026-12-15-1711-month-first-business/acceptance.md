# Acceptance: This month keeps the URL month when the first business id arrives (B216)

Each line becomes one test with the same words. Tests are written before code.
Sources: spec `2026-12-15-1600-insights-business-reset` (B212 behavior 3: opening is not a
change; behaviors 1 and 2: a business change drops A's month), product spec F9 (This month,
month picker) and 8.6; v0-acceptance "F9, F12"; #291 AI review question.

## First business id (in `describe("insights page business change")`)

- [ ] Given the page opens at `/insights?month=2026-11` before the business id is known, when business A's id arrives, then the URL keeps `month=2026-11`, `getMonthInsights` gets A with month 2026-11 and the title reads "November 2026"
- [ ] Given `/insights?month=2026-10` shows business A, when the business id goes to none and then back to A, then the URL keeps `month=2026-10` and the title still reads "October 2026"
- [ ] Given `/insights?month=2026-10` shows business A, when the business id goes to none and then to B, then the URL becomes `/insights` with no `month` and `getMonthInsights` is never asked for B with month 2026-10

## Permissions

- [ ] Given the page opens at `/insights?month=2026-11` before the business id is known, when it shows, then `getMonthInsights` is not asked at all (display only; the API decides, 8.6)

## Out of scope

- The #291 nit on `onPick`'s `setDropMonth(false)`; Compare periods and History; a business
  picker on web. See `shape.md`
