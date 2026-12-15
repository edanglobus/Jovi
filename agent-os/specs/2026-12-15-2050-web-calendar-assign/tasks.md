# Tasks: Web calendar assign and move (B147, W2)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to product spec F1, F11 and 8.6, v0-acceptance F2 and F11, the
approved design `design/web/calendar-week-and-assign/` (2026-12-14), and the B109 and B145 specs.
Calls with no source are out of scope with issue #333's defaults (no push to the new tech, no
take-back after Arrived). No API, contract or database change.

- [x] 1. Spec: shape, acceptance, standards, references
- [ ] 2. Red (`test-writer`): `assign.test.ts` (row text, preview, busy dialog, error reasons,
      which status opens what), `api.test.ts` (calls and bodies), `calendar-page.test.tsx` and
      `calendar-page.dom.test.tsx` (drawer, dialog, error banner, permissions)
- [ ] 3. Green, logic: `assign.ts`, `api.ts` calls
- [ ] 4. Green, UI: `Dialog` in `src/features/ui`, `AssignDrawer`, `TechBusyDialog`, preview in
      `DayGrid`, clickable blocks in `DayGrid` and `WeekGrid`, `use-assign.ts`, i18n keys
- [ ] 5. Update `apps/web/AGENTS.md` calendar line; `pnpm verify` green, reviews, retro, PR ready
