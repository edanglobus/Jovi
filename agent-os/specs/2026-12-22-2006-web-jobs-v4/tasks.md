# Tasks: web Jobs to v4 (B345)

Status: approved
Spec approved by: Edan on 2026-12-22 (asked Claude to choose the design and the plan), copied from
`agent-os/specs/2026-12-22-0100-ui-shift-v4/tasks.md`. Autopilot derived these lines from that spec
and its pictures. "Decisions" in `shape.md` are autopilot's choices, not Edan's words

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Merge `pre-develop` once PR 684 is in it (`ButtonLink`)
- [x] 3. Write failing tests for every acceptance line (red); change only the old lines named there
- [x] 4. `packages/ui`: `FilterChips`, `href` on a row action, one-line `DataTableText`, story and pictures (green)
- [x] 5. Logic in plain files: views, Last 7 days, search body, groups, row words, row button (green)
- [x] 6. Hook: `searchJobsTable` by pages, Show older jobs, Assign tech opens Choose a tech (green)
- [x] 7. Page: toolbar, filter row, table, cards, states (green), refactor
- [x] 8. Look at 390, 900 and 1440 px in a real browser next to the design; pictures in the PR
- [x] 9. `apps/web/AGENTS.md` and `packages/ui/AGENTS.md`
- [x] 10. `pnpm verify` green, retro done
