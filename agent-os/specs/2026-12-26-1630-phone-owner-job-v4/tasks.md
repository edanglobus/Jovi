# Tasks: owner job, its edit page and three sheets, and Help in v4 (B643)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26

- [x] 1. Spec
- [ ] 2. Red: tests for every acceptance line that has none (name the ones that exist); add `owner-job` and `help` to the old kit's file check (`shell/old-kit.test.ts`, B642 adds `tech-job` on the same line). Lines of behavior pass already: they guard the move
- [ ] 3. `OwnerJobScreen`, with the color name in `give-back-icon.test.ts`; `OwnerJobCloseScreen`
- [ ] 4. `BottomSheet`, `JobTypeSheet`, `TechShareSheet`; `OwnerJobEditScreen` on `EditPage`
- [ ] 5. `HelpScreen`, `ContactCard`
- [ ] 6. Measure the bundle against the base, iOS and Android; look at each page at 320 wide
- [ ] 7. `pnpm verify` green, reviews, PR ready
