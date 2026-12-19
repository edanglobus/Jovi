# Acceptance: Shared warning Dialog in @jovi/ui (B253)

Sources: backlog B253; PR #368 review finding (rule of three). Refactor with no behavior change.
Tests: `packages/ui/visual` (story screenshot) and `apps/mobile/src/features/shell/shared-dialog.test.ts`
(file guard; the mobile tests are node only, no render tests).

## Dialog

- [ ] Given the `Components/Dialog` story (a main + ghost dialog, a main + red text dialog, and one with a failed line), when the visual test runs, then its screenshot matches the committed baseline `components-dialog--kinds.png`
- [ ] Given `@jovi/ui`, when it is imported, then it exports `Dialog`, and its story sets `parameters.design` to Figma node `62-842`

## Screens use it

- [ ] Given the mobile feature folders, when their files are read, then `SettleDialog.tsx`, `OverlapDialog.tsx` and `SignOutDialog.tsx` no longer exist
- [ ] Given the mobile feature folders, when their files are read, then no file draws its own warning dialog (a `Modal` with a `warningSoft` icon circle), and `TechBalanceScreen`, `NewJobScreen` and `TabScreen` import `Dialog` from `@jovi/ui`
- Unchanged: the words and choices tests stay green as they are (`money/settle.test.ts`,
  `new-job/assign.test.ts`, `new-job/dispatch-flow.test.ts`, `shell/sign-out-warning.test.ts`)

## Permissions

- None: no API, no data, no role change. Each screen keeps its own permission checks

## Out of scope

- Drawing the Figma `Icon/alert` triangle in the icon circle (the screens show "!" today); a
  later item adds `alert` to `Icon` and the Dialog uses it
- A `Type=Destructive` look (red icon, `dangerSoft` main button) from node `62:842`: no screen
  uses it yet
- A scrim color token; the web app's dialogs (`apps/web`, ADR 0016)
- Any change to dialog words, buttons or what they do
