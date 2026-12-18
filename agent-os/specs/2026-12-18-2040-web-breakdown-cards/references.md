# References for B247

- Design: `design/web/new-team-actions-job-money-insights-and-log-in-web/insights-this-month-breakdowns.png` (Figma `212:10779`, approved 2026-12-18); B191 layout `design/web/reports-and-payroll` This month (`72:2594`); states `design/web/07-reports-and-payroll-owner-and-dispatcher`
- Decision: issue #283, Edan 2026-12-18 (cards wait for a design; city or area waits for B62)
- Specs: B192 `2026-12-15-1200-more-breakdowns` (the API lists and their order), B191 `2026-12-15-1125-month-breakdowns` (cards, states, #183 click out of scope)
- Contract: `byPaymentMethod`, `byLeadSource`, `byWeekday`, `byHour`, `WEEKDAYS`, `DAY_HOURS` in `packages/shared/src/contract/analytics.ts`; `paymentMethods`, `leadSources` in `contract/jobs.ts`
- Web: `apps/web/src/features/insights` (`breakdowns.ts`, `components/BreakdownCard.tsx`, `JobTypeProfitCard.tsx`, `RevenueTrendCard.tsx`, `pages/insights-breakdowns.tsx`); words `jobs.payment.*`, `jobs.detail.source.*`, `insights.*` in `src/i18n/en.ts`
