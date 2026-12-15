# Tasks: Edit job types and their prices (B112)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `addJobType`, `editJobType`, `archiveJobType` and
      `jobTypeIcons` in `packages/shared` (not yet in the `jobRoutes` list)
- [x] 2. Tests (red): pgTAP `supabase/tests/edit_job_types.sql`, use cases, routes, contract; add
      the three routes to `jobRoutes`, `pnpm contract`
- [x] 3. Migration `20261215214000_edit_job_types.sql`: column `replaced_by`, unique live name,
      `jobs.add_job_type`, `jobs.edit_job_type`, `jobs.archive_job_type`, `jobs.job_type_for_edit`,
      `jobs.edit_job` and `jobs.title_seen_by_caller` again; definer list in
      `business_isolation.sql` (green)
- [x] 4. Use cases, repo methods, `job-types.routes.ts`, wiring; `edit-job.ts` reads fields with
      `jobTypeFieldsForEdit` (green)
- [ ] 5. `pnpm verify`, reviewers, retro, PR ready
