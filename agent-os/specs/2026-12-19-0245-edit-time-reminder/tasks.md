# Tasks: Editing a taken job's time moves its reminder and checks overlap (B204)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation; `editJob` contract gains `allowOverlap` and 409 `tech_busy`
      (`pnpm contract`)
- [ ] 2. Red: pgTAP `supabase/tests/edit_time_reminder.sql`; vitest in `edit-job.test.ts`,
      `job-edit.routes.test.ts` and the contract test
- [ ] 3. Green: migration `20261219140000_edit_time_reminder.sql` (reminder `remind_for`,
      `tech_busy_job_ids_at`, `edit_job` with `allow_overlap`); repo, use case and route map
      `tech_busy`; `business_isolation.sql` definer list for the new `edit_job` signature
- [ ] 4. `pnpm verify` green, reviewers, retro, PR ready
