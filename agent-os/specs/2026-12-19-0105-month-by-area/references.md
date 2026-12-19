# References for B242

- Specs: B191 `2026-12-15-1125-month-breakdowns`, B192 `2026-12-15-1200-more-breakdowns` (area Out of scope), B62 `2026-12-15-1140-offer-area`, B207 `2026-12-15-1740-new-job-picked-place`, B238 `2026-12-18-1200-renamed-type-one-row`
- Edan's answer: issue #283 (2026-12-18)
- SQL: `20261215114000_offer_area.sql` (`jobs.job_places`, erase deletes places), `20261215113000_month_breakdowns.sql` (`analytics.month_breakdowns` checks), `20261215120000_more_breakdowns.sql` (`jobs.done_in` filter)
- Contract: `getMonthBreakdowns`, `monthSchema`, `monthScopes` (`packages/shared/src/contract/analytics.ts`); offer `area` words (`contract/dispatch.ts`)
- API: `apps/api/src/modules/analytics` (`insights.routes.ts`, `breakdowns.repo.ts`, `get-month-breakdowns.ts`, `ports.ts`)
