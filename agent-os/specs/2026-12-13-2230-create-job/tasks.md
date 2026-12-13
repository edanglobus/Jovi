# Tasks: Create job API (B10)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-13

- [x] 1. Save spec documentation
- [ ] 2. Contract `createJob` in `packages/shared/src/contract/jobs.ts`, `pnpm contract`
- [ ] 3. Custom field check in `jobs/domain` (tests first)
- [ ] 4. pgTAP from acceptance (red), then migration: `jobs.jobs`, `jobs.create_job`,
      `jobs.job_type_for_job` (green); B05 fixtures and API role allowlist
- [ ] 5. Create job use case, repo and HTTP route (tests first), wired in `app.ts`
- [ ] 6. Docs, `pnpm verify`, reviewers, retro, PR ready
