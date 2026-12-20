# Tasks: Web empty home for a new owner (B286)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: `dashboard.ts` new owner rule, `DashboardPanel` new owner card, the hook (search asked only on an empty board, body, poll), the button opens the drawer in a DOM test with `AppShell` (red)
- [ ] 3. `features/ui`: `NewJobOpener` context and `useOpenNewJob()`, `EmptyState` optional `icon`; `AppShell` provides it
- [ ] 4. `features/dashboard`: `api.ts` `hasAnyJob`, rule in `dashboard.ts`, query in `hooks/use-dashboard.ts`, card in `pages/dashboard-page.tsx`
- [ ] 5. i18n keys in `src/i18n/en.ts`
- [ ] 6. Docs: `apps/web/AGENTS.md` dashboard and ui lines
- [ ] 7. `pnpm verify` green, reviewers, retro done, PR ready
