# Tasks: Edit business details (B113)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `getBusinessDetails`, `updateBusinessDetails` written in
      `packages/shared/src/contract/identity.ts`; add them to `identityRoutes` with their
      handlers in build, then `pnpm contract` and commit `apps/api/openapi.yaml`
- [ ] 3. pgTAP from acceptance (red), then migration `identity.update_business` (green), API
      role allowlist, `business_isolation.sql` lines
- [ ] 4. Identity use case, repo and HTTP routes (tests first)
- [ ] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
