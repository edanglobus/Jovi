# Tasks: estimates API (B332, light F16)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (shape, acceptance, standards, references); contract
      `packages/shared/src/contract/estimates.ts`, exported from `@jovi/shared`
- [x] 2. Red (`test-writer`): add `estimateRoutes` to `apiRoutes`, `pnpm contract`, stage
      `apps/api/openapi.yaml`; pgTAP `supabase/tests/estimates.sql` (tables, frozen trigger,
      numbers, money, decide, erase, grants); route tests and db tests in `modules/jobs`
- [x] 3. Green: migration `20261222140000_estimates.sql` (tables, RLS, audit, frozen trigger,
      definer functions, `decide_estimate`, erase change)
- [x] 4. Green: jobs module estimate use cases, repo, routes; `decideEstimate` on the jobs door
      for B333
- [x] 5. Refactor; `supabase/AGENTS.md` definer list, `architecture.md` events line
      (`EstimateSent`, `EstimateDecided`)
- [x] 6. `pnpm verify` green, retro done, PR ready
- [x] 7. Review fixes: one approved version per job, erase line text, late tech note hidden,
      lines checked before summing, line timestamps
