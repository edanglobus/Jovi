# Tasks: web placeholder contrast, and the way back from an empty table page (B444, web part)

Status: done
Spec approved: derived by autopilot from backlog row B444 on 2026-12-24, not Edan's own words. The placeholder
lines follow the WCAG AA line of `../2026-12-22-0100-ui-shift-v4/acceptance.md`; the footer lines are a small fix of a
dead end, no new product decision. "Decided by autopilot" in `shape.md` is also autopilot's choice

- [x] 1. Spec (no contract change, no table)
- [x] 2. Failing tests from `acceptance.md` in `Input.test.tsx`, `Textarea.test.tsx`, `DataTable.test.tsx` (red)
- [x] 3. `Input` and `Textarea` placeholder class (green); the line in `packages/tokens/AGENTS.md`
- [x] 4. `DataTable` footer (green)
- [x] 5. Update the three baselines named in `shape.md`, and only those
- [x] 6. `pnpm verify` green, retro, PR ready
