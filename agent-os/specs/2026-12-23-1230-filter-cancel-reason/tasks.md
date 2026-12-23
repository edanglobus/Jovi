# Tasks: jobs list filters by cancel reason (B497)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23 (product spec F9, F10; V0 acceptance F10 combined filters)

- [x] 1. Spec; the three fields in `jobFiltersSchema`, `cancelKinds` moved, `pnpm contract`
- [x] 2. Red: contract tests, route tests on a real database (both lists, the export, the card's count, tech and business B)
- [x] 3. Migration `20261223232000`; new signatures in `business_isolation.sql`
- [x] 4. `filterValues`, `JobFilterValues`, both repos
- [x] 5. `pnpm verify` green, PR ready
- [ ] 6. Reviewers (code, spec, security, db), retro
