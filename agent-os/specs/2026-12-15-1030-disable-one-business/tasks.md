# Tasks: Disable a tech closes only that business (B117)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/disable_one_business.sql` from acceptance (red)
- [x] 3. Migration `20261215103100_disable_one_business.sql`: replace `identity.disable_member`,
      sessions deleted only when no other active membership is left; grants `jovi_api` only (green)
- [x] 4. Contract `disableMember` description in `packages/shared/src/contract/identity.ts`,
      `pnpm contract`, commit `apps/api/openapi.yaml`; comment in
      `apps/api/src/modules/identity/application/members.ts`
- [x] 5. Docs: `supabase/AGENTS.md` disable line; `pnpm verify`, reviewers, retro, PR ready
