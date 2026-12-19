# Tasks: Undo arrow icon for the give-back banner (B271)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Every line traces to the approved designs: Owner job / Given back (S.4, `208:8468`) and
Components · Icons `Icon/undo` (`41:415`).

- [x] 1. Save spec documentation
- [x] 2. Red (test-writer): on-disk test in `apps/mobile/src/features/owner-job` that the banner
      uses `Icon name="undo"` and not `chevron-back`; `undo` in the Icon `Names` story
- [x] 3. Green: `undo` in `IconName` and drawn in `Icon.tsx` (mirrors in RTL); banner uses it
- [x] 4. Visual baseline `components-icon--names.png` updated on purpose (CI `visual-report`
      actual if local anti-aliasing differs)
- [ ] 5. `pnpm verify` green, reviewers, retro, PR ready
