# Tasks: Monthly archive on web (B189, W5b)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Entry point, Avg. ticket and Export are out of scope; the settlement rule is B71's, asked in #252.)

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `archive.test.ts` (year search, chips, rows, vs prev., page state, business); `insights.test.ts` (`insightsSearch`); `pages/archive-page.test.tsx` (`renderToString`: header, chips, rows, pills, links, states, no export); `pages/archive-page.dom.test.tsx` (chip and menu navigation, business change); `router.test.ts` (`/insights/history` route, sidebar mark)
- [x] 3. `apps/web/src/features/insights/`: `archive.ts`, `api.ts` (`readHistoryMonths`), `hooks/use-archive.ts`, `pages/archive-page.tsx`, exported from `index.ts`; `insights.ts` `insightsSearch` and `hooks/use-insights.ts` month from the URL search
- [x] 4. `src/routes/insights-history.tsx` in `router.ts`; `routes/insights.tsx` `validateSearch`; words in `src/i18n/en.ts`
- [x] 5. Docs: `apps/web/AGENTS.md` insights line (History, `month` search on `/insights`)
- [ ] 6. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
