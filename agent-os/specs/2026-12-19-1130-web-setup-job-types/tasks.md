# Tasks: Web Setup step 2, job types and typical price ranges (B285)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Write failing tests: `job-types-steps.ts` (rows, checks, changed fields, save order, retry), the page in a DOM test (shows, edit, add, errors, Continue), step 1 goes to `/setup/job-types`, i18n keys (red)
- [x] 3. `features/setup`: `job-types-steps.ts`, `hooks/use-setup-job-types.ts`, `pages/setup-job-types-page.tsx`, export from `index.ts`; step 1 hook navigates to `/setup/job-types` when done
- [x] 4. Route `src/routes/setup-job-types.tsx` on the shell, wired in `src/router.ts`
- [x] 5. i18n keys in `src/i18n/en.ts`; step 1 subtitle "Step 1 of 2 · ..."
- [x] 6. Docs: `apps/web/AGENTS.md` setup line, file headers
- [ ] 7. `pnpm verify` green, reviewers, retro done, PR ready
