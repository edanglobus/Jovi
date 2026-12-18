# References for B266

- Design: `design/web/new-team-actions-job-money-insights-and-log-in-web/insights-this-month-breakdowns.png` (`212:10779`); `design/web/reports-and-payroll` This month (`72:2594`); jobs list chip `design/web/03-jobs-and-customers-owner-and-dispatcher/jobs-jobs-list-default.png`
- Specs: B247 `2026-12-18-2040-web-breakdown-cards` (Out of scope), B192 `2026-12-15-1200-more-breakdowns`, B191 `2026-12-15-1125-month-breakdowns`, search `2026-12-14-2130-search-filters`, jobs table `2026-12-15-0030-web-jobs-table`
- Contract: `searchJobs`, `jobFiltersSchema` in `packages/shared/src/contract/jobs.ts`; `getMonthBreakdowns` in `contract/analytics.ts`
- DB: `jobs.search_jobs` (`20261215062200_job_number_answers.sql`), `jobs.done_in` (`20261215120000_more_breakdowns.sql`), `identity.business_time_zone`
- Code: `apps/api/src/modules/jobs` (`application/search-jobs.ts`, `adapters/db/job-search.repo.ts`); `apps/web/src/features/insights`, `apps/web/src/features/jobs`, `apps/web/src/features/ui/link.tsx`, `apps/web/src/routes/jobs.tsx`
