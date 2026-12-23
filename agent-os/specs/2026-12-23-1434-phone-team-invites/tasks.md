# Tasks: phone Team screen and invites (B480)

Status: approved
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-2345-invite-channels/`; autopilot
derived these lines from it. "Decisions" in `shape.md` are autopilot's small choices

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Write failing tests for every acceptance line, change the old ones listed in `shape.md` (red)
- [x] 3. `packages/shared/src/invite-rules.ts` and `monthDay` in `formatDate` (green)
- [x] 4. `packages/ui`: the new props, `NoteBox`, `ShareChoices` in v4; stories, pictures, `AGENTS.md`
- [x] 5. `features/team`: `team.ts` (reads, rows) and `invite-flow.ts`, plain TypeScript; drop `shareInvite` (green)
- [x] 6. Hooks, then `TeamScreen` and `InviteScreen`, thin; the Me row
- [x] 7. Routes `team/[businessId]`, `team/invite/[businessId]` and their lines in `app/_layout.tsx`; Help's words
- [x] 8. Compare with the five `phone-*.png`; a phone 320 wide and large text too; pictures in the PR
- [x] 9. Bundle size of both platforms under the limit; `apps/mobile/AGENTS.md`
- [x] 10. Tick the parent's "Web and phone form" and "Team" lines and its task 4
- [ ] 11. `pnpm verify` green, `code-reviewer`, `security-reviewer`, `spec-verifier`, retro
- [x] 12. Follow-up row for the web to read `invite-rules` (put it in the PR body, the run adds it)
