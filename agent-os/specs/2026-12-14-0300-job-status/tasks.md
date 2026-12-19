# Tasks: Job statuses (B14)

Status: done (PR #65)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `moveJobStatus` in `packages/shared/src/contract/jobs.ts`, `jobSchema.stuck`,
      `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration: legal order trigger, `jobs.job_events`,
      `status_changed_at`, stuck in the job answer, `jobs.move_status` (green); fix fixtures that
      jumped to done
- [x] 4. Use case, repo and HTTP route (tests first)
- [x] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
