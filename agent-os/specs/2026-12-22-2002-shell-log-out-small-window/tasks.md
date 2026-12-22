# Tasks: Log out and small windows in the shell (B393, B402)

Status: ready to build
Spec approved by: the autopilot run on 2026-12-22, not Edan by name. It rests on two standing rules of
his: project instruction 8 ("decide small, reversible product choices yourself and record them") and
2026-12-18 (draw missing designs ourselves in the approved style, he tweaks later). The look is the
approved v4 (`../2026-12-22-0100-ui-shift-v4/tasks.md`). The small choices are listed in `shape.md`

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red)
- [x] 3. Log out: `useLogOut` on the auth door, `ShellLayout`, `AppShell` banner, `WebSidebar` menu
- [x] 4. Small windows: `use-narrow-window.ts`, the menu's state, close on a pick
- [x] 5. Real browser check at the four widths, pictures in `visuals/`
- [x] 6. Docs: the shell line in `apps/web/AGENTS.md` and `standards/web/app.md`
- [x] 7. `pnpm verify` green, retro, PR body filled
