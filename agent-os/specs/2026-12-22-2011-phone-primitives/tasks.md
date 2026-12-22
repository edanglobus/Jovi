# Tasks: phone building blocks on v4 (B350)

Status: approved
Spec approved by: Edan on 2026-12-22 (asked Claude to choose the design and the plan), from
`../2026-12-22-0100-ui-shift-v4/tasks.md`. Choices the sources leave open are listed as decisions in `shape.md`;
Edan has not seen those one by one.

- [x] 1. Spec (no contract change, no table)
- [x] 2. Failing tests from `acceptance.md` (red)
- [x] 3. `LegacyButton`: rename, 69 import lines and `welcome.ts` in `apps/mobile`, nothing else there
- [x] 4. `usePressScale` on React Native's `Animated`, one reduced motion listener; the `Phone door` story follows
- [x] 5. `Button`, `Badge`, `Avatar`, `Card`
- [x] 6. `Input`, `Checkbox`, `Segmented`
- [x] 7. `GroupCard`, `ListRow`
- [x] 8. Stories `Phone/<Name>` with their Figma node, new baselines only for them, looked at next to the pictures
- [x] 9. B349 leftovers: haptic test, lint fence, inline style rule
- [x] 10. The (run) lines: sizes, story pictures, app tests
- [x] 11. Docs: `packages/ui/AGENTS.md` (phone pieces, press), `apps/mobile/AGENTS.md` (B350 no longer loads
      Reanimated, no new build), `standards/mobile/components.md`, `ui-and-design.md`
- [x] 12. `pnpm verify` green, PR body with the size numbers
