# Tasks: jobs whose estimate waits for an answer (B594)

Spec approved by: Edan on 2026-12-22 (parent spec `2026-12-22-2030-insights-v4`, slice derived by autopilot on 2026-12-25)

- [x] 1. Spec
- [x] 2. Merge `pre-develop` with #905 in it
- [x] 3. Red, API: contract fields, `pnpm contract`; `jobs-table.routes.db.test.ts`, `jobs-table.repo.db.test.ts`; `supabase/tests` (`money_to_act_on.sql`, `business_isolation.sql`)
- [x] 4. Red, web: the card's button, the link and chip, the row's amount
- [x] 5. Migration: `jobs.last_estimates` with `job_id`, `jobs.jobs_table` with `waiting_of_last`
- [x] 6. API: port, use case and repo of the Jobs table
- [x] 7. Web: `jobs-drill.ts`, `drill.ts`, `jobs.ts`, `table.ts`, then `ActOnCards.tsx`
- [x] 8. `apps/web/AGENTS.md`, `supabase/AGENTS.md`, `product/architecture.md`
- [ ] 9. Look at the built pages beside the pictures, wide and at 393 px
- [ ] 10. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
