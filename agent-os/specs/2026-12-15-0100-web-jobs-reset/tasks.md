# Tasks: Web jobs table resets when the business or page changes (B158)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Tests (red): business change and open row lines in `pages/jobs-page.dom.test.tsx`
- [x] 3. Green: `hooks/use-jobs.ts` resets page state on a business change; paging and filters close the open row
- [x] 4. `pnpm verify` green, PR body `Spec:` line
