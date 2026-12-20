# Tasks: Tech share row with Change in the web open job drawer (B296)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation (no contract change: existing `getJobDetail`,
      `previewJobPercent`, `setJobPercent`)
- [ ] 2. Red (test-writer): tests from `acceptance.md` in `features/jobs` (`share.test.ts`,
      drawer and hook dom tests), `features/ui` (`share-choice.test.ts`), `features/team`
- [ ] 3. Move `ShareChoice` and `percentBody` from `features/team/member.ts` down to
      `features/ui/share-choice.ts` (door export); team imports it
- [ ] 4. `features/jobs/share.ts`: who sees it, row and choice words, pick, Save on, save outcome
      by code; `api.ts` reads and the save; `hooks/use-job-share.ts` (query under `["jobs"]`,
      mutation, invalidate `["jobs"]`)
- [ ] 5. `components/ShareCards.tsx` (Money card and change card, `PercentStepper`),
      `JobDrawer.tsx` (card for open jobs, Cancel + Save share footer while changing),
      `use-jobs.ts` wiring, `t()` keys in `i18n/en.ts`
- [ ] 6. Update `apps/web/AGENTS.md` jobs line; `pnpm verify` green, reviewers, retro, PR ready
