# References for B190

- Design: `design/web/reports-and-payroll/reports-and-payroll-compare-periods-default.png` (Figma `72:3535`), chips on `reports-and-payroll-this-month-default.png` (`72:2594`), year chips on `reports-and-payroll-monthly-archive-default.png` (`72:3368`, B189)
- States: `design/web/07-reports-and-payroll-owner-and-dispatcher`
- Route: `packages/shared/src/contract/analytics.ts` `getMonthInsights` (spec `2026-12-14-2035-monthly-insights`)
- Web pattern: `apps/web/src/features/insights/` (spec `2026-12-15-0555-web-insights`), `apps/web/src/features/shell/nav.ts` (`activeSection` prefix match)
- Shared months: `packages/shared/src/calendar/business-time.ts` (`monthChoices`, `monthBounds`)
