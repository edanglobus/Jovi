# References for B191

- Design: `design/web/reports-and-payroll/reports-and-payroll-this-month-default.png` (Figma `72:2594`); states `design/web/07-reports-and-payroll-owner-and-dispatcher`
- Specs: B26 `2026-12-14-2035-monthly-insights`, B106 `2026-12-15-0555-web-insights`, B190 `2026-12-15-1050-compare-months`, B144 my month (`analytics.my_month_of`)
- SQL: `supabase/migrations/20261214203500_month_numbers.sql` (`jobs.closed_in`, `analytics.numbers_of`), `20261215003000_my_month.sql` (`jobs.done_by_tech_in`), `identity.member_name` (`20261214172000_owner_board.sql`)
- API: `apps/api/src/modules/analytics` (`insights.routes.ts`, `month.repo.ts`); web: `apps/web/src/features/insights`
