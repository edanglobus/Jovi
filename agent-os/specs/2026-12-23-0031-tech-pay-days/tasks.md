# Tasks: a tech's own pay by day and week (B459)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec `2026-12-22-2030-insights-v4`, slice derived by autopilot)

- [x] 1. Spec; contract `getOwnMonth` and `getOwnWeek` defined and exported, not in `analyticsRoutes` yet
- [x] 2. Red: routes in `analyticsRoutes`, `pnpm contract`; contract test; `supabase/tests/tech_pay_days.sql`; `business_isolation.sql` lines; `domain/` tests; `own-pay.routes.test.ts`
- [x] 3. Migration `20261223205000_tech_pay_days.sql`: the door and the four functions
- [x] 4. `domain/own-pay.ts`; `overTime` and `bestMonth` take the money to add up
- [x] 5. Ports, use cases, repo, routes, wired in `index.ts` and `app.ts`
- [x] 6. The new door in `agent-os/product/architecture.md`, "Earnings" in the glossary
- [x] 7. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
