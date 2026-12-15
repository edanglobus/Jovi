# Tasks: Edit business details (B113)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14
Address lines (171) approved by: issue #171 decision and the B113 backlog row (PR #173) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract `getBusinessDetails`, `updateBusinessDetails` written in
      `packages/shared/src/contract/identity.ts`; add them to `identityRoutes` with their
      handlers in build, then `pnpm contract` and commit `apps/api/openapi.yaml`
- [x] 3. pgTAP from acceptance (red), then migration `identity.update_business` (green), API
      role allowlist, `business_isolation.sql` lines
- [x] 4. Identity use case, repo and HTTP routes (tests first)
- [x] 4b. Address in parts (issue #171): spec lines, contract, pgTAP and API tests (red),
      migration columns and functions, use case, repo and routes (green), `pnpm contract`
- [ ] 5. Docs, `pnpm verify`, reviewers, retro, PR ready (docs and `pnpm verify` done 2026-12-15;
      reviewers and retro left to the run)
