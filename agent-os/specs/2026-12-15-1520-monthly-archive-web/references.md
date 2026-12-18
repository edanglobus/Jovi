# References for B189

- Design: `design/web/reports-and-payroll/reports-and-payroll-monthly-archive-default.png` (Figma `72:3368`); This month `reports-and-payroll-this-month-default.png` (`72:2594`)
- States: `design/web/07-reports-and-payroll-owner-and-dispatcher`
- Route: `packages/shared/src/contract/analytics.ts` `listHistoryMonths` (spec `2026-12-15-0800-monthly-archive`, B71), `getMonthInsights` (spec `2026-12-14-2035-monthly-insights`)
- Web pattern: `apps/web/src/features/insights/` (specs `2026-12-15-0555-web-insights` B106, `2026-12-15-1050-compare-months` B190: URL search, `difference`, `insightsState`)
- Open questions: needs-edan #252 (month settlement rule), #262 (year view, Full year chip)
