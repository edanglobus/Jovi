# Tasks: Per-job length (B143)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation; contract: `jobLengthMinutesSchema`, `durationMinutes` on
      `createJob` and `editJob` bodies (`pnpm contract`)
- [x] 2. Red: `jobSchema.durationMinutes` (contract test); pgTAP `supabase/tests/per_job_length.sql`
      (create, backfill, edit, calendar, My schedule, free techs, overlap, reminder); vitest for
      create and edit use cases, repos and routes; phone `form.test.ts`, `assign.test.ts`,
      length chips
- [x] 3. Green: migration `20261219190000_per_job_length.sql` (column, backfill, `create_job`,
      `job_answer`, `edit_job`, `tech_busy_job_ids_at`, `tech_busy_job_ids`, `calendar`,
      `my_schedule`, `free_techs`); `business_isolation.sql` definer list for the new
      `create_job` signature
- [x] 4. Green: API repos, use cases and fakes pass `durationMinutes`
- [x] 5. Green: phone draft `durationMinutes`, Length chips and Other field, send, overlap dialog
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
