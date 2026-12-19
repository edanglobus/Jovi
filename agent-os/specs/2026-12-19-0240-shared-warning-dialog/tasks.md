# Tasks: Shared warning Dialog in @jovi/ui (B253)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: refactor from an AI review finding (PR #368), no behavior or look change; every
screen already traces to its approved design (nodes `20:311`, `51:776`, `209:8710`) and the
Figma Dialog in node `62:842`.

- [x] 1. Save spec documentation
- [ ] 2. Red: `Dialog.stories.tsx` (story `Kinds`), mobile guard test `features/shared-dialog.test.ts`
- [ ] 3. Green: `packages/ui/src/components/Dialog.tsx`, export from `src/index.ts`; the three
      screens use it; delete the three feature dialogs and their `*.icon` i18n keys (every locale file)
- [ ] 4. Visual baseline `components-dialog--kinds.png` (take CI's `*-actual.png` if local differs)
- [ ] 5. `pnpm verify` green, reviewers run, PR ready
