# Tasks: Create job refuses a past scheduled time (B160)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract (`SCHEDULED_AT_GRACE_MINUTES`, `scheduledInPast`, `createJob` error text) and `openapi.yaml`
- [ ] 2. Tests (red): `supabase/tests/create_job.sql` lines; `create-job.test.ts`; `jobs.routes.test.ts`; replay in `jobs.routes.db.test.ts`
- [ ] 3. Migration `2026121508xxxx_past_schedule_refused.sql`: `create or replace jobs.create_job`, same signature, check after the replay branch (green)
- [ ] 4. `jobs.repo.ts` parses `scheduled_in_past`; `createJob` maps it to `invalid` with `scheduledInPast` (green)
- [ ] 5. `pnpm verify`, reviewers (db-reviewer: SQL changed), retro, PR ready
