# Tasks: Insights drops names after every refusal (B691)

Status: approved
Spec approved by: Edan (backlog row B691 and the approved specs named in `acceptance.md`, derived by autopilot) on 2026-12-26

- [x] 1. Save spec documentation
- [ ] 2. Red: the refused export, in a new `insights-export-refused.dom.test.tsx`, on `createQueryClient()`
- [ ] 3. Red: the same tick, in `insights-late-answers.dom.test.tsx`; both answers let go in one `act`, in both orders
- [ ] 4. `hooks/use-read.ts`: one function for a refusal; the check when an answer is saved (green)
- [ ] 5. `hooks/use-export.ts`: count, file, queue and poll use it (green)
- [ ] 6. The old refusal and export tests pass unchanged
- [ ] 7. `apps/web/AGENTS.md`: an export's refusal drops the cards too
- [ ] 8. `pnpm verify` green, retro done, PR ready
