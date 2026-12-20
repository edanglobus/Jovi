# Tasks: Owner job edit (B273)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation (no contract change in the spec phase: the job detail fields
      would break the served answer)
- [ ] 2. Red: contract test for `jobDetailSchema` (`jobTypeId`, `durationMinutes`,
      `jobType.durationMinutes`), `pnpm contract`; pgTAP for `jobs.job_detail`; API detail test;
      phone `edit-job.test.ts`; web `edit.test.ts` and `job-drawer-edit.dom.test.tsx`
- [ ] 3. Green: migration for `jobs.job_detail`; API row schema and fakes
- [ ] 4. Green: phone `OwnerJobEditScreen`, `edit-job.ts`, save hook, route; new-job door exports
      `LengthChips` and the when helpers
- [ ] 5. Green: web Edit job button, edit view in the job drawer, save hook, Tech busy dialog
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
