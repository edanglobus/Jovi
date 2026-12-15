# Tasks: Compare months on web (B190, W5c)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `monthChoices` count; web `compare.ts` (search, rows, difference words, subtitles, page state, business); `difference` shared with the This month tiles; `ComparePanel` with `renderToString` (cards, chips, states, no export); This month chips; `/insights/compare` route and sidebar mark
- [x] 3. `monthChoices(current, count = 12)` in `packages/shared/src/calendar/business-time.ts`
- [x] 4. `difference` in `features/insights/insights.ts`, used by `insightTiles` and the compare rows
- [x] 5. `apps/web/src/features/insights/`: `compare.ts`, `hooks/use-compare.ts`, `components/CompareCard.tsx`, `pages/compare-page.tsx`, chips on `insights-page.tsx`, exported from `index.ts`; `routes/insights-compare.tsx` in `router.ts`; words in `src/i18n/en.ts`
- [x] 6. Docs: `apps/web/AGENTS.md` (route search pattern) if it changes
- [ ] 7. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
