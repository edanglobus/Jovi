# Tasks: Web jobs table (B101, W3)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `jobs.ts` (quick views, filters to search body, date presets in the business time zone, debounce rule, paging cursors, row text, states, business), page with `renderToString` (table, chips, footer, drawer, states), Drawer focus `*.dom.test.tsx`, `/jobs` route
- [x] 3. Move `StatusPill` from `features/dashboard/components` to `features/ui` (door `index.ts`; keys `status.*`); dashboard imports it from there
- [x] 4. `apps/web/src/features/jobs/`: `jobs.ts`, `api.ts`, `hooks/use-jobs.ts`, `components/` (JobsTable, FilterChips, FilterDrawer, JobDrawer, PagingFooter), `pages/jobs-page.tsx`, `index.ts`; `routes/jobs.tsx`; words in `src/i18n/en.ts`
- [x] 5. Docs: `apps/web/AGENTS.md` (jobs feature), `standards/web/app.md` if a pattern changes
- [ ] 6. PR ready
  - [x] `pnpm verify` green
  - [x] Reviewers ran: code-reviewer, spec-verifier, security-reviewer (findings fixed)
  - [ ] Retro
