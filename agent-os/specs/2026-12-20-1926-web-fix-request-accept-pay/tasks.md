# Tasks: web fix request "Accept and pay" (B241)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation (web only; no API, contract or DB change)
- [ ] 2. Failing tests (red): `features/ui/correction.test.ts` (moved pieces, jobs uses the same functions); `money/accept.test.ts` (reason from note, cut, chip words, lines, can accept, error words); `AcceptAsk` with `renderToString`; `money/accept.dom.test.tsx` (one ask, several asks, send, retry key, success reads again, errors, permissions, business change)
- [ ] 3. Move `readCorrectionPreview`, `saveCorrection`, `correctionCents`, the change words and save error words down to `features/ui/correction.ts`; jobs imports them
- [ ] 4. `money/accept.ts`, `hooks/use-accept.ts`, `components/AcceptAsk.tsx`, `QuestionsDrawer` (answer view, per ask button), `use-money` actions for the business; words `money.accept.*`
- [ ] 5. Docs: `apps/web/AGENTS.md` money and jobs lines
- [ ] 6. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
