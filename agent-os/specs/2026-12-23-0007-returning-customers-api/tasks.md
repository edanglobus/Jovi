# Tasks: customers who come back (B464)

Status: in progress
Spec approved by: Edan on 2026-12-22 (parent spec `2026-12-22-2030-insights-v4`, slice derived by autopilot)

- [x] 1. Spec; contract `getReturningCustomers` and `listCallAgain` defined and exported, not in `analyticsRoutes` yet
- [x] 2. Red: routes in `analyticsRoutes`, `pnpm contract`; contract test (years 0000 and 0001 too); `supabase/tests/returning_customers.sql`; `business_isolation.sql` lines; `domain/` tests; `returning-customers.routes.test.ts`
- [x] 3. `monthSchema` refuses year 0001, then `pnpm contract` again (its pattern is in `openapi.yaml`)
- [x] 4. Migration `20261223203000_returning_customers.sql`: the doors and the two functions
- [x] 5. `domain/came-back.ts`; `overTime` shared with `get-owner-insights.ts`
- [x] 6. Ports, use cases, repo, routes, wired in `index.ts` and `app.ts`
- [x] 7. The new doors in `agent-os/product/architecture.md`
- [ ] 8. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
