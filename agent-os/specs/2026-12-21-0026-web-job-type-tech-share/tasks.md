# Tasks: Web Setup job types "Tech share" column (B300)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

- [x] 1. Save spec documentation
- [x] 2. Write failing tests: `job-types-steps.ts` (percent text, check, what to send, order,
      retry), the page DOM test (column, read, Clear, lines, Continue, errors, no `team.manage`),
      i18n keys (red)
- [x] 3. `job-types-steps.ts`: row percent (typed and saved), check, `setJobTypePercent` after
      edits and adds on the current id
- [x] 4. `use-setup-job-types.ts`: percents and split reads when `team.manage`; page column,
      Clear and info line
- [x] 5. i18n keys in `src/i18n/en.ts`; file headers name B300
- [ ] 6. `pnpm verify` green, reviewers, retro done, PR ready
