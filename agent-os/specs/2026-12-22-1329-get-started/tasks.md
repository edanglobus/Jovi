# Tasks: Get started checklist API (B329)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Traces: backlog B329 and roadmap "Release basics" (Edan 2026-12-22), product-spec F18, F4, F5,
section 6 owner flow, design `design/v4/v0-release` get-started. Open questions (Out of scope):
show again after Hide, "checked" without a save, Hide per person.

- [x] 1. Save spec documentation; contract `getGetStarted`, `hideGetStarted`, `getStartedSchema`, `getStartedStepKeys`
- [ ] 2. Red: add both routes to `analyticsRoutes`, `pnpm contract`; API route tests, pgTAP (table rules, doors, hide, isolation) from `acceptance.md`
- [ ] 3. Migration: `analytics.get_started` table, RLS, audit trigger and columns
- [ ] 4. Migration: the 3 signal doors, `analytics.get_started`, `analytics.hide_get_started`
- [ ] 5. Analytics module: port methods, Postgres adapter, use cases, routes mounted
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
