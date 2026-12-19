# Tasks: Web dashboard (B100, W1)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Write failing tests (red): `dashboard.ts` (stats, cash techs hold, needs attention, team rows, elapsed text, business pick, refresh rule, empty, lost access), the page with `renderToString` (cards, lists, states), `/` route renders the dashboard
- [x] 3. `features/dashboard/`: `dashboard.ts`, `api.ts` (board, balances through `getApi()`), `hooks/use-dashboard.ts` (TanStack Query, 4 s while visible), `components/` (StatCard, NeedsAttention, TeamJobsTable), `pages/dashboard-page.tsx`, `index.ts`
- [x] 4. `routes/index.tsx` renders `DashboardPage`; words in `src/i18n/en.ts`
- [x] 5. Docs: `apps/web/AGENTS.md` (dashboard feature), `standards/global/folder-structure.md` if the web list names features
- [ ] 6. `pnpm verify` green, reviewers, retro done, PR ready
