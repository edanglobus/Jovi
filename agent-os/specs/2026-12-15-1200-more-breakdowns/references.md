# References for B192

- Design: `design/web/reports-and-payroll/reports-and-payroll-this-month-default.png` (Figma `72:2594`, "Cash was 61% of payments"); states `design/web/07-reports-and-payroll-owner-and-dispatcher`
- Specs: B191 `2026-12-15-1125-month-breakdowns` (route, highlights, cards), B106 `2026-12-15-0555-web-insights`, B26 `2026-12-14-2035-monthly-insights`, B153 `2026-12-15-1025-search-extras` (no areas yet, B62)
- SQL: `supabase/migrations/20261215113000_month_breakdowns.sql` (`jobs.done_in`, `analytics.breakdowns_of`, `analytics.month_breakdowns`); columns `lead_source` (`20261213223000_create_job.sql`), `payment_method`, `paid_to` (`20261214040000_close_job.sql`)
- Shared: `paymentMethods`, `leadSources` (`packages/shared/src/contract/jobs.ts`); words `jobs.payment.*` in `apps/web/src/i18n/en.ts`
- API: `apps/api/src/modules/analytics` (`insights.routes.ts`, `breakdowns.repo.ts`, `get-month-breakdowns.ts`); web: `apps/web/src/features/insights` (`breakdowns.ts`, `components/Highlights.tsx`)
