# Tasks: Web calendar Week view (B146, W2)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `calendar.ts` (week title, day heads, today mark, week hours, week block line, filter, week empty), `api.ts` (asks `calendarRequest(view, day)`), page with `renderToString` (switch, week grid, now line, filter, day head click, empty card, error with toolbar, banners)
- [x] 3. `calendar.ts` week logic; `api.ts` and `hooks/use-calendar.ts` take `view`; `components/` `WeekGrid` (reuses `Block`), `ViewSwitch`, `TechFilter`; `Toolbar` gets range title, filter and switch; `pages/calendar-page.tsx` holds `view`, `day`, `techId`; words in `src/i18n/en.ts`
- [x] 4. Docs: `apps/web/AGENTS.md` (calendar feature has Day and Week); B104 spec note that the error state follows 188:10186
- [ ] 5. PR ready
  - [x] `pnpm verify` green
  - [x] reviewers (code-reviewer, spec-verifier) ran; findings fixed
  - [ ] retro
