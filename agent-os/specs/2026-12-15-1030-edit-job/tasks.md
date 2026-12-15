# Tasks: Edit a job before and after accept (B85)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `editJob` in `packages/shared/src/contract/jobs.ts`
- [x] 2. Tests (red): pgTAP `supabase/tests/edit_job.sql`, use case, route, contract; add
      `editJob` to the `jobRoutes` list in `jobs.ts`, `pnpm contract`
- [x] 3. Migration `20261215103000_edit_job.sql`: `jobs.edit_job`, `messaging.notify_job_changed`;
      `jobs.edit_job` in the `business_isolation.sql` definer list (green)
- [x] 4. Use case `edit-job.ts`, repo `job-edit.repo.ts`, route `job-edit.routes.ts`, wiring (green)
- [x] 5. `pnpm verify`, reviewers, retro, PR ready
