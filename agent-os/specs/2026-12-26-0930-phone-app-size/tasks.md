# Tasks: make the phone app 100 KB smaller (B715)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26
(Technical row, no product decision: the lines trace to backlog row B715.)

- [x] 1. Measure and list what fills the bundle
- [x] 2. Failing tests for the three cuts (red)
- [x] 3. Small doors, no JSON Schema writer, no SVG text reader (green)
- [x] 4. Lower `maxBytes`, `apps/mobile/AGENTS.md`
- [x] 5. Export again, compare, run `@jovi/shared` out of the bundle
- [x] 6. `pnpm verify` green, PR ready
