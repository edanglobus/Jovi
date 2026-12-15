# References for B106

- Design (numbers and words): `design/web/reports-and-payroll/reports-and-payroll-this-month-default.png` (Figma `72:2594`)
- Design (states): `design/web/07-reports-and-payroll-owner-and-dispatcher/reports-and-payroll-reports-and-payroll-*.png` (Figma `130:4139` Default, `130:11381` Empty, `130:11568` Loading, `130:11804` Error, `130:22472` Offline, `130:22682` Long content)
- Design (not built here, see shape.md): Monthly archive `72:3368`, Compare periods `72:3535`, Balances and settlements `71:3127` (B102)
- Routes: `packages/shared/src/contract/analytics.ts` `getMonthInsights` (spec `2026-12-14-2035-monthly-insights`), `exportJobs`, `EXPORT_MAX_JOBS`, `XLSX_MIME_TYPE` (spec `2026-12-15-0200-history-export`)
- Phone pattern: `apps/mobile/src/features/insights/insights.ts` (tiles, `monthChoices`), `apps/mobile/src/features/history/history.ts` (`monthBounds`, export body, file name)
- Web page model: `apps/web/src/features/jobs/` (spec `2026-12-15-0030-web-jobs-table`), `apps/web/src/features/dashboard/` (`StatCard`, stale banner, spec `2026-12-14-2300-web-dashboard`), shell and nav `2026-12-14-2230-web-layout`
