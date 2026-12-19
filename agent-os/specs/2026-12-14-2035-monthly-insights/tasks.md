# Tasks: Monthly insights: this month in numbers (B26)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `getMonthInsights` written (`contract/analytics.ts`)
- [x] 2b. Add `analyticsRoutes` to `routes.ts` with the handler, `pnpm contract`, openapi.yaml (the drift test fails a contract route with no handler, so pre-push refuses it alone)
- [x] 3. Tests (red): `analytics.month_numbers` (pgTAP), repo and route, app insights logic
- [x] 4. Migration: `analytics` schema, `jobs.closed_in` door, `analytics.month_numbers` (green)
- [x] 5. API: `modules/analytics` repo, use case, route, mounted in the app (green)
- [x] 6. App: `features/insights` logic, hook, This month screen and states, `app/insights.tsx`, i18n (green)
- [ ] 7. Docs, `pnpm verify`, reviewers, retro, PR ready
