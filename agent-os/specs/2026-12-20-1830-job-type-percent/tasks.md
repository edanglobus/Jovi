# Tasks: Tech percent per job type (B298)

Status: approved
Spec approved by: Edan (issue #485 decision of 2026-12-20, plus V0 acceptance F4; derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation; contract `jobTypePercentSchema`, `listJobTypePercents`,
      `setJobTypePercent` in `packages/shared/src/contract/jobs.ts`, exported from
      `packages/shared/src/index.ts`; percent texts name the job type step (`openapi.yaml`)
- [x] 2. Red: unit tests for `pickSplitPercent` order, close, close preview and percent preview;
      route tests for the two routes; pgTAP `supabase/tests/job_type_percent.sql`; add both
      routes to `jobRoutes`, `pnpm contract`, stage `openapi.yaml`
- [x] 3. Migration `20261220190000_job_type_percent.sql` (recheck the newest name first): column,
      `audit.columns` row, `jobs.job_type_percent`, `jobs.set_job_type_percent`,
      `jobs.job_type_percents`, `edit_job_type` copies the percent, `close_view`, `close_peek`,
      `job_percent_peek` answer `job_type_percent`; grants and `business_isolation.sql` lines
- [x] 4. `pickSplitPercent` gains `jobType`; close, close preview and percent preview pass it
- [x] 5. Jobs use cases, repo and routes; DB-backed API tests (close uses it, renamed type,
      closed jobs keep their percent)
- [x] 6a. `permission-matrix.md` row "Manage techs and split percents" names B298; product-spec
      section 10 question answered (#485); `pnpm verify`, reviewers, retro
- [ ] 6b. PR ready
