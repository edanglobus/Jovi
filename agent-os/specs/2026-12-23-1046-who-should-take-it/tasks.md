# Tasks: "Who should take it?" on the phone (B377)

Status: approved
Spec approved by: Edan (ux-review, 2026-12-22, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red)
- [x] 3. `packages/shared/src/who-takes-it.ts`; the web's `assign.ts` and `resend.ts` use it (green)
- [x] 4. `SheetPage` in `packages/ui`: story, visual picture, a row in its `AGENTS.md`
- [x] 5. `features/who-takes-it`: plain view and send logic, then the hook, then the screen and door
- [x] 6. Route `app/who-takes-it/[jobId].tsx` and its line in `app/_layout.tsx`
- [x] 7. Assign on Today (`board`) and Jobs (`search`)
- [x] 8. Compare with `phone-assign-tech.png`, both pictures in the PR; `apps/mobile/AGENTS.md`
- [ ] 9. `pnpm verify` green, reviews, retro

Order matters: `app/_layout.tsx` and `apps/mobile/AGENTS.md` are also changed by open PR 797 (B489).
Add one line to each and keep both sides.
