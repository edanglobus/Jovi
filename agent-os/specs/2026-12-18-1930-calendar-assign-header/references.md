# References for B228

- Design: `design/web/calendar-week-and-assign/` `calendar-assign-tech-drawer.png`,
  `calendar-move-to-another-tech-drawer.png`
- B147 drawer: `apps/web/src/features/calendar/components/AssignDrawer.tsx`, `assign.ts`, spec
  `../2026-12-15-2050-web-calendar-assign`
- Free techs (B145): `getFreeTechs` in `packages/shared/src/contract/jobs.ts`,
  `apps/api/src/modules/jobs/adapters/db/free-techs.repo.ts`, migration
  `supabase/migrations/20261215030000_free_techs.sql`, spec `../2026-12-15-0107-free-techs`
- Same field rules: `jobs.board_row` in `supabase/migrations/20261215160000_board_customer_name.sql`
  (customer name with `customer.view`, `offered_to` from `dispatch.open_offer_tech_ids`)
- Money text: `formatMoney` in `packages/shared/src/money.ts`; job number key `jobs.number` in
  `apps/web/src/i18n/en.ts`
