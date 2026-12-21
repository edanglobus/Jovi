# Tasks: Phone Owner job Edit job button and job type picker (B311)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

- [x] 1. Save spec documentation (no contract or API change)
- [ ] 2. Red: phone `owner-job.test.ts` (`canEditJob`) and `edit-job.test.ts` (job type rows,
     pick, sending, field errors under the job type card)
- [ ] 3. Green: `@jovi/ui` `Button` variant `outline` (story); `canEditJob` and the Edit job
     button on `OwnerJobScreen`
- [ ] 4. Green: `edit-job.ts` job type pick and rows, `JobTypeSheet`, the card opens it; new-job
     door exports `useJobTypes`; words in `i18n/en.ts`
- [ ] 5. `pnpm verify` green, reviewers, retro (learnings in the PR body), PR ready
