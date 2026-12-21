# Tasks: Phone owner sets tech share per job type (B299)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests (red): `features/business-settings/job-types.test.ts` (rows, share
      text, sheet words, pick, step, members line, save outcomes and calls), the Me row rule
      (`team.manage`, smallest id), i18n keys
- [ ] 3. `@jovi/ui` `ShareChoices` (story too); Owner job `TechShareSheet` uses it, B187 tests
      unchanged
- [ ] 4. `features/business-settings`: `job-types.ts`, `hooks/use-job-types.ts`,
      `screens/JobTypesScreen.tsx`, `components/JobTypeShareSheet.tsx`, `index.ts` door
- [ ] 5. Route `src/app/job-types/[businessId].tsx`, `Stack.Screen` in `src/app/_layout.tsx`,
      Me row in `src/app/(tabs)/me.tsx`; i18n keys in `src/i18n/en.ts`; file headers name B299
- [ ] 6. `pnpm verify` green, reviewers, retro done, PR ready
