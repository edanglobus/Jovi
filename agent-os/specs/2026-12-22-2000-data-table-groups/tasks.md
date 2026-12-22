# Tasks: DataTable groups (B372)

Status: approved
Spec approved by: Edan on 2026-12-22 (asked Claude to choose the design and the plan), copied from
`agent-os/specs/2026-12-22-0100-ui-shift-v4/tasks.md`. Autopilot derived these lines from that spec
and its pictures. Lines marked `Shape` are technical choices by autopilot, not Edan's words

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line (red); change the three B343 lines named in
      `shape.md` (header, row height, checked color), no other old test
- [x] 3. Contrast pairs in `packages/tokens/src/contrast-pairs.ts`
- [x] 4. Titles, row height, `groups`, `loadMore`, `footerNote`, `totals`, `DataTableText` (green)
- [x] 5. `rowOpen` and `rowAction` (green)
- [x] 6. Cards under 900 px (green), refactor; split helper files next to `DataTable.tsx` if long
- [x] 7. Stories, baselines and the 390 px picture, looked at next to the design; key checks
- [x] 8. Export the new names from `index.ts`; props in `packages/ui/AGENTS.md`
- [x] 9. `pnpm verify` green, retro done, pictures in the PR
