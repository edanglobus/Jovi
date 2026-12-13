# Tasks: Owner onboarding API (B07)

Status: in review (PR #40)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-13

- [x] 1. Save spec documentation
- [x] 2. Contract `createBusiness` in `packages/shared/src/contract/identity.ts`, `pnpm contract`
- [x] 3. Trade pack schema and locksmith pack in `packages/shared/src/trade-packs/` (test first)
- [x] 4. pgTAP from acceptance (red), then migration: `jovi_api` role, `jobs.job_types`,
      `identity.create_business`, `jobs.load_trade_pack` (green); B05 fixtures for job types
- [x] 5. `platform/db` (postgres driver, caller claims per transaction), `DATABASE_URL` config
- [x] 6. Identity use case + HTTP route, jobs module job types loader (tests first)
- [x] 7. ADR 0014, docs, `pnpm verify`, reviewers, retro, PR ready
