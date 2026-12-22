# Tasks: phone UI door on v4 (B349)

Status: approved
Spec approved by: Edan on 2026-12-22 (asked Claude to choose the design and the plan), from
`../2026-12-22-0100-ui-shift-v4/tasks.md`; the spike verdicts it rests on stand (issue 612, closed).
Choices the sources leave open are listed as decisions in `shape.md`.

- [x] 1. Spec (no contract change, no table)
- [ ] 2. Failing tests from `acceptance.md` (red)
- [ ] 3. Packages at the exact versions in `shape.md`, through pnpm only; optional peers in `@jovi/ui`
- [ ] 4. `packages/ui/src/styles.css`, `apps/mobile/metro.config.js`, the import in `_layout.tsx`, types
- [ ] 5. `haptic()` and `usePressScale()`
- [ ] 6. Storybook: Uniwind and worklets plugins, `phone.css`, the `Phone door` story and its picture
- [ ] 7. Lint fence: inline style warning, `className` error, the config file exception
- [ ] 8. The (run) lines: exports, one copy each, sizes, story pictures before and after
- [ ] 9. Docs: `packages/ui/AGENTS.md`, `apps/mobile/AGENTS.md`, `standards/mobile/ui-and-design.md`,
      `components.md`; `packages/tokens/AGENTS.md` and `ui-and-design.md` say the v3 names go at B349: now B355
- [ ] 10. `pnpm verify` green, PR body with the native change and the new dev build before B350
