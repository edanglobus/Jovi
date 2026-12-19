# Tasks: Web calendar (B104, W2)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): shared calendar time (moved), web `calendar.ts` (columns, hours, looks, day title, Today, refresh rule, states, business), page with `renderToString` (grid, blocks, legend, now line, states), `/calendar` route
- [x] 3. Move the phone's pure calendar time code to `packages/shared/src/calendar/` (export from `@jovi/shared`; phone file re-exports); move `useVisible`, `useNow`, business pick to `features/ui`
- [x] 4. `apps/web/src/features/calendar/`: `calendar.ts`, `api.ts`, `hooks/use-calendar.ts` (15 s while visible), `components/` (DayGrid, Block, Legend), `pages/calendar-page.tsx`, `index.ts`; `routes/calendar.tsx`; words in `src/i18n/en.ts`
- [x] 5. Docs: `apps/web/AGENTS.md` (calendar feature), `standards/web/app.md` if hooks move
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
