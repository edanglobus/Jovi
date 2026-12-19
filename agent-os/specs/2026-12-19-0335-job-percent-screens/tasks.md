# Tasks: Job percent screens (B187)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation; contract `previewJobPercent` and `jobPercentPreviewSchema` in
      `packages/shared/src/contract/jobs.ts`, exported from `packages/shared/src/index.ts`
- [x] 2. Red (test-writer): add `quotedPriceCents` and `jobPercent` to `jobDetailSchema`, add
      `previewJobPercent` to `jobRoutes`, `pnpm contract`, stage `apps/api/openapi.yaml`; write
      the tests from `acceptance.md`
- [x] 3. API: detail repo reads the two fields; preview use case, repo and route in the jobs
      module, split through `splitJob` from `ledger/index.ts`
- [x] 4. Phone: `features/owner-job` (pure view logic, hooks, Owner job screen, Tech share sheet),
      route `app/owner-job/[jobId].tsx`, Jobs list tap on open jobs, `t()` keys, `@jovi/ui` tokens
- [x] 5. Web: New job "Who gets it" line from `getBusinessSplit`, `t()` keys
- [ ] 6. Ship
  - [x] `pnpm verify` green
  - [x] Reviewers (code, security, spec) and their small fixes
  - [ ] Retro, PR ready
