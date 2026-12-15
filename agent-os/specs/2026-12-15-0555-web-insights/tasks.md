# Tasks: Insights on web, This month and Excel export (B106, W5)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `monthChoices` and `monthBounds` in `@jovi/shared`; web `insights.ts` (tiles and change lines, month menu, export body, file name, banners, page state, business); `download.ts` with a fake document; `InsightsPanel` with `renderToString` (tiles, menu, export button, states); `/insights` route
- [x] 3. Move `monthChoices` and `monthBounds` down to `packages/shared/src/calendar/business-time.ts` (exported from the door); the phone's insights and history import them
- [x] 4. Move `StatCard` from `features/dashboard/components` to `features/ui` with an optional change line; the dashboard imports it from there. `viewAllBusiness` takes an optional action
- [x] 5. `apps/web/src/features/insights/`: `insights.ts`, `api.ts`, `download.ts`, `hooks/use-insights.ts`, `components/` (MonthMenu, InsightTiles, ExportButton), `pages/insights-page.tsx`, `index.ts`; `routes/insights.tsx`; words in `src/i18n/en.ts`
- [x] 6. Docs: `apps/web/AGENTS.md` (insights feature, file download pattern), `standards/web/app.md` if a pattern changes
- [ ] 7. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
