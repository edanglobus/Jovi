# Tasks: owner insights numbers (B458)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec `2026-12-22-2030-insights-v4`, slice derived by autopilot)

- [x] 1. Spec; contract `getOwnerInsights` defined and exported, not in `analyticsRoutes` yet
- [x] 2. Red: route in `analyticsRoutes`, `pnpm contract`; contract test; `supabase/tests/owner_insights.sql`; `business_isolation.sql` line; `domain/` tests; `owner-insights.routes.test.ts`
- [x] 3. Migration `20261223090000_owner_insights.sql`: the doors and `analytics.owner_insights`
- [x] 4. `domain/`: same day, expected, titles and best marks
- [x] 5. Port, use case, repo, route, wired in `index.ts` and `app.ts`
- [x] 6. The new doors in `agent-os/product/architecture.md`
- [ ] 7. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
