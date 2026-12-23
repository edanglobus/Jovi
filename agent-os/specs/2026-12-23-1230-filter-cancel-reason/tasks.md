# Tasks: jobs list filters by cancel reason (B497)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23 (product spec F9, F10; V0 acceptance F10 combined filters)

- [x] 1. Spec; the three fields in `jobFiltersSchema`, `cancelKinds` moved, `pnpm contract`
- [ ] 2. Red (the "each filter" lines in `jobs-table.routes.db.test.ts` are in): contract tests, `supabase/tests` (both lists, the card's count, tech and business B), route tests
- [ ] 3. Migration `20261223232000`; new signatures in `business_isolation.sql`
- [ ] 4. `filterValues`, `JobFilterValues`, both repos
- [ ] 5. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
