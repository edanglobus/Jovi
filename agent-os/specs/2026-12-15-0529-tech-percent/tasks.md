# Tasks: Change a tech's percent and the business default (B110)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contracts `setMemberPercent`, `setBusinessSplit` written in
      `packages/shared/src/contract/identity.ts` and exported from `packages/shared/src/index.ts`;
      add them to `identityRoutes` with their handlers in build, then `pnpm contract` and commit
      `apps/api/openapi.yaml`
- [ ] 3. pgTAP `supabase/tests/split_percents.sql` from acceptance (red), then migration with
      `identity.set_member_percent` and `identity.set_business_split` (green), grants to
      `jovi_api` only, `business_isolation.sql` lines
- [ ] 4. Identity use case, repo and HTTP routes (tests first), the "jobs closed after the
      change" lines as DB-backed API tests (close, change, read job, ledger and balance)
- [ ] 5. `permission-matrix.md` row "Manage techs and split percents" names B110; docs,
      `pnpm verify`, reviewers, retro, PR ready
