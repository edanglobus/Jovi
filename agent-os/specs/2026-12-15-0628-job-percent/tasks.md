# Tasks: Job percent, the owner's split percent on one job (B65)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract `setJobPercent` and `jobPercentSchema` written in
      `packages/shared/src/contract/jobs.ts` and exported from `packages/shared/src/index.ts`;
      add it to `jobRoutes` with its handler in build, then `pnpm contract` and commit
      `apps/api/openapi.yaml`
- [ ] 3. pgTAP `supabase/tests/job_percent.sql` from acceptance (red), then migration with the
      `job_percent` column, its `audit.columns` row, `jobs.set_job_percent`, and `close_view` /
      `close_peek` answering `job_percent` (green); grants to `jovi_api` only,
      `business_isolation.sql` lines
- [ ] 4. Close and preview pass the job percent to `pickSplitPercent` (unit tests first)
- [ ] 5. Jobs use case, repo and HTTP route (tests first); DB-backed API tests for "the close uses
      it" and "closed jobs keep their percent" (set, close, read job, ledger; correct amount)
- [ ] 6. `permission-matrix.md` row "Manage techs and split percents" names B65; docs,
      `pnpm verify`, reviewers, retro, PR ready
