# Tasks: Calendar slot opens New job, overlap dialog on assign (B137)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Tests (red): `features/calendar/slot.test.ts` (tap to slot, rounding, past, permissions, sheet text); `features/new-job` (slot params into draft, `assignTo` default, send order, `tech_busy` outcome and dialog text, anyway, retry assign only)
- [ ] 3. Slot logic in `features/calendar/slot.ts`, sheet component, Day view tap wiring (green)
- [ ] 4. New job: route params, `assignTo` in draft, Who gets it "Assign directly" row, assign after create, overlap dialog, assign-failed note (green)
- [ ] 5. Sheet or dialog in `@jovi/ui` only if missing; i18n lines
- [ ] 6. `pnpm verify`, reviewers, retro, PR ready
