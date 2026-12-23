# Tasks: customer and tech in the web side panel (B469)

Status: approved
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-2300-web-side-panel/`;
autopilot derived these lines from it. "Differences from the pictures" and "a save keeps the panel
open" are autopilot's small choices

- [x] 1. Save spec documentation (no contract change, no table)
- [ ] 2. Write failing tests for every acceptance line, change the old lines listed in `shape.md` (red)
- [ ] 3. Move the job panel's hooks to `use-job-panel.ts` and `JobPanel.tsx`; Jobs tests pass unchanged (green)
- [ ] 4. `back`, `returnTo`, `isFromCustomer` in the job panel; `ContactLinks` in `ui` (green)
- [ ] 5. `DrawerStats` and `DrawerOpenRow` in `@jovi/ui/web` (green)
- [ ] 6. Customer panel, its job, New job for them (green)
- [ ] 7. Tech panel: balance, today, share, access, its job (green)
- [ ] 8. `apps/web/AGENTS.md` (customers, team, jobs, ui lines), `packages/ui/AGENTS.md`; compare with both pictures at 1440, 1000 and 390 px
- [ ] 9. `pnpm verify` green, first load budget kept, `code-reviewer`, `spec-verifier`, `security-reviewer`, retro
