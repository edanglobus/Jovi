# Tasks: Insights drops names after every refusal (B691)

Status: approved
Spec approved by: Edan (backlog row B691 and the approved specs named in `acceptance.md`, derived by autopilot) on 2026-12-26

- [x] 1. Save spec documentation
- [x] 2. Red: the refused export, in a new `insights-export-refused.dom.test.tsx`, on `createQueryClient()`
- [x] 3. Red: the same tick, in `insights-late-answers.dom.test.tsx`; both answers let go in one `act`, in both orders
- [x] 4. `hooks/use-read.ts`: one function for a refusal; the check when an answer is saved (green)
- [x] 5. `hooks/use-export.ts`: count, file, queue and poll use it (green)
- [x] 5b. `hooks/use-tech-pay.ts`: Export payroll uses it too (review finding; red first)
- [x] 6. The old refusal and export tests pass unchanged
- [x] 7. `apps/web/AGENTS.md`: an export's refusal drops the cards too
- [x] 8. `pnpm verify` green, retro done, PR ready
