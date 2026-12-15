# Tasks: Questions drawer error and empty states (B214)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (no API, contract or DB change)
- [ ] 2. Failing tests (red): `questionsDrawerState` in node (loading, error, empty, ready); money page dom test in `questions.dom.test.tsx` (failed refetch, Try again, empty refetch, held asks while reading, loading, close, 403/404, business change)
- [ ] 3. `apps/web/src/features/money/`: `questionsDrawerState` in `questions.ts`, `loading`/`failed`/`onRetry` in `hooks/use-questions.ts`, `components/QuestionsDrawer.tsx` switches on the state with `LoadingState`, `ErrorState`, `EmptyState`; words in `src/i18n/en.ts` (`money.questions.loading`, `error`, `empty`, `emptyBody`)
- [ ] 4. `pnpm verify` green, reviewers (code-reviewer, spec-verifier), retro, PR ready
