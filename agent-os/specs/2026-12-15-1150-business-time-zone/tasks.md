# Tasks: Business time zone readable by every member (B164)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `getBusinessTimeZone` in `packages/shared/src/contract/identity.ts`
- [x] 2. Tests (red): route and permission lines in `apps/api/src/modules/identity/adapters/http/` (fake db and `*.db.test.ts`), grants in `supabase/tests`, `cardTimeZone` in `apps/mobile/src/features/customers/customers.test.ts`; route joins `identityRoutes`, `pnpm contract`
- [x] 3. Migration `20261215160100_business_time_zone_for_members.sql`: `identity.member_time_zone` (green)
- [x] 4. Identity repo, use case, handler, wiring (green), refactor
- [x] 5. Phone: `cardTimeZone` helper and `use-customer.ts` reads the new route for every member
- [ ] 6. `pnpm verify` green, reviewers (`code-reviewer`, `spec-verifier`, `security-reviewer`, `db-reviewer`), retro, PR ready
