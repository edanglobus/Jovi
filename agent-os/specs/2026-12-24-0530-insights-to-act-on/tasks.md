# Tasks: unpaid money by age, and estimates that became jobs (B463)

Spec approved by: Edan on 2026-12-22 (parent spec, slice derived by autopilot on 2026-12-24)

- [x] 1. Spec; contract `getMoneyToActOn` defined and exported, not in `analyticsRoutes` yet
- [ ] 2. Red, API: the route in `analyticsRoutes`, `pnpm contract`; contract test; `supabase/tests/money_to_act_on.sql`; `business_isolation.sql` lines; `domain/money-to-act-on.test.ts`; `money-to-act-on.routes.test.ts`
- [ ] 3. Red, web: the cards on Insights, `/jobs?view=unpaid`, the new looks of `SplitBar` and `BarList`
- [ ] 4. Migration: two doors and `analytics.money_to_act_on`
- [ ] 5. `domain/`, port, use case, repo, routes, wired in `index.ts` and `app.ts`
- [ ] 6. `@jovi/ui/web` parts with stories, then the cards and their hook
- [ ] 7. The `view` in the Jobs URL
- [ ] 8. The two doors in `product/architecture.md`; `apps/web/AGENTS.md`
- [ ] 9. Look at the built page beside the picture, wide and at 393 px
- [ ] 10. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
