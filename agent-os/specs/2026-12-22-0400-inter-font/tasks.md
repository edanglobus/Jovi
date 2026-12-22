# Tasks: Inter on both apps (B339)

Status: approved
Spec approved by: Edan (UI shift v4 spec, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red: tests for every acceptance line
- [x] 3. Deps through pnpm (lockfile: only the new lines, `--frozen-lockfile` passes)
- [x] 4. Web: font file + OFL, preload, `fonts.css`, font stack, tabular cells, `StatCard`
- [x] 5. Phone: `expo-font` plugin in `app.json`; legacy tokens say Inter, tabular numbers
- [x] 6. Storybook on Inter, visual baselines again
- [x] 7. Docs: `apps/web/AGENTS.md`, `apps/mobile/AGENTS.md`, standards `web/app.md`,
      `mobile/ui-and-design.md`
- [x] 8. `pnpm verify` green, PR
