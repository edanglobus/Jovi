# Tasks: Re-enable a disabled tech; disable checks permissions (B111)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract `enableMember` written in `packages/shared/src/contract/identity.ts` and
      exported from `packages/shared/src/index.ts`; `disableMember` 409 renamed to
      `protected_member`. Add `enableMember` to `identityRoutes` with its handler in build, then
      `pnpm contract` and commit `apps/api/openapi.yaml`
- [x] 3. pgTAP `supabase/tests/re_enable_tech.sql` from acceptance (red), `disable_tech.sql`
      expects `protected_member`; then migration with `identity.enable_member` (new) and
      `identity.disable_member` (replaced), grants to `jovi_api` only, `business_isolation.sql` lines
- [x] 4. Identity use case, repo and HTTP route (tests first); disable route maps `protected_member`
- [x] 5. `permission-matrix.md` row "Manage techs and split percents" names B111; B29 spec
      "Changed later" line; docs, `pnpm verify`, reviewers, retro, PR ready
