# Tasks: Tech job page shows what to know (B369)

Status: approved
Spec approved by: small fixes B366-B370 by the coordinator's go ahead on 2026-12-22 (no design
choice, reversible), as recorded in `../2026-12-22-0900-ux-review/tasks.md`

- [x] 1. Spec: shape, acceptance, standards
- [ ] 2. Red: `job-details.test.ts` (rows, saved copy, read options), `moved-job.test.ts` (a late read,
      no network), one line each in `offer.test.ts` and `screen-state.test.ts`
- [ ] 3. Green: `when.ts` out of `canceled.ts` (its tests stay as they are), `job-details.ts`, i18n keys
- [ ] 4. Green: `moved-job.ts`, used with the read options in `hooks/use-job-work.ts`
- [ ] 5. `components/JobDetails.tsx`, and `JobScreen` scrolls and shows it. Look at the "seen by eye" lines
- [ ] 6. `pnpm verify` green, reviews, retro, tick B369 in the parent `tasks.md`, PR ready
