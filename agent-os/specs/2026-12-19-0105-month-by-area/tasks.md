# Tasks: Monthly breakdown by city or area (B242)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation; contract `getMonthByArea` defined and exported (not in `analyticsRoutes` yet)
- [x] 2. Failing tests (red): add `getMonthByArea` to `analyticsRoutes`, `pnpm contract`, `pnpm format`, stage `apps/api/openapi.yaml`; contract test in `analytics.test.ts`; SQL tests `supabase/tests/month_by_area.sql` (area lines, order, null line, sums, time zone, scope, other business, grants); `business_isolation.sql` line; route tests in `insights.routes.test.ts`
- [x] 3. Migration `20261219093000_month_by_area.sql`: `jobs.done_areas_in`, `analytics.month_by_area` (grant `jovi_api` only)
- [x] 4. API: port, `get-month-by-area.ts`, `areas.repo.ts` (shared `camelKeys`), route in `insights.routes.ts`, wire in `index.ts`
- [ ] 5. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
