# References for B235

- Decision: issue #220 (Edan, 2026-12-18: tech share from the ledger, percent split, no hours x rate)
- Design: `design/web/07-reports-and-payroll-owner-and-dispatcher` Default, Empty, Long content (payroll card, Total row, states); `design/web/reports-and-payroll` This month (page it sits on)
- Specs: B106 `2026-12-15-0555-web-insights`, B102 `2026-12-15-0715-web-money`, B191 `2026-12-15-1125-month-breakdowns` (byTech), B193 `2026-12-15-1130-export-tech-summary`, B144 `2026-12-15-0019-tech-my-month` (earnings = share minus parts), B177 `2026-12-15-2115-monthly-stats`
- SQL: `supabase/migrations/20261215230000_monthly_stats.sql` (`analytics.monthly_stats`), `20261215113000_month_breakdowns.sql` (`platform.can` live check), `20261214172000_owner_board.sql` (`identity.member_name`)
- API: `apps/api/src/modules/analytics` (`insights.routes.ts`, `export.routes.ts`, `export-settlement.ts`, `sheet-cells.ts`); web: `apps/web/src/features/insights` (`download.ts`, `use-export.ts`)
