# Tasks: Fix requests on web, owner sees open asks (B196)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (no API, contract or DB change)
- [ ] 2. Failing tests (red): `questions.ts` (count words, disputed ids, drawer title and blocks, reason and note words, dates in the business zone); components with `renderToString` (questions line, drawer, "(disputed)" row, no answer buttons); money page dom test (asked once per business with `state` open and 20, Show more, states, business change, 403/404, no access)
- [ ] 3. `apps/web/src/features/money/`: `questions.ts`, `readFixRequests` in `api.ts`, `hooks/use-questions.ts` (under `moneyKey`), `components/QuestionsLine.tsx`, `components/QuestionsDrawer.tsx`, `BalancesTable` disputed name, `use-money` selected kind `questions`; words in `src/i18n/en.ts` (`money.questions.*`)
- [ ] 4. Docs: `apps/web/AGENTS.md` money feature line
- [ ] 5. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
