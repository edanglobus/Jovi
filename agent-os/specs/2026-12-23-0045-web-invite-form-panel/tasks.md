# Tasks: web invite form, ready state and waiting list (B479)

Status: approved
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-2345-invite-channels/`; autopilot
derived these lines from it. "Differences from the pictures and the parent" are autopilot's small choices

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Merge `pre-develop` with PR 784 in it
- [x] 3. Write failing tests for every acceptance line, change the old ones listed in `shape.md` (red)
- [x] 4. `smsUrl`, `whatsAppUrl` in `@jovi/shared`; icon names and `DrawerActions` in `packages/ui` (green)
- [x] 5. `ShareChoices` out of `MemberDrawer`; the tech panel's tests pass unchanged (green)
- [x] 6. `invite.ts`, `use-invite.ts`, `InviteBody`; drop `InviteLink` and the unused words (green)
- [x] 7. Team: `InviteDrawer`, `WaitingTable`, the waiting invite, Cancel invite; drop `InviteDialog` (green)
- [x] 8. Setup's invite page on the shared form, nothing else in `setup` (green)
- [x] 9. Help answer; `apps/web/AGENTS.md` (team, setup step, ui lines), `packages/ui/AGENTS.md`
- [x] 10. Compare with both pictures at 1440, 1000 and 390 px; first load under 350,000 bytes
- [x] 11. `pnpm verify` green, `code-reviewer`, `security-reviewer`, `spec-verifier`, retro
- [ ] 12. The parent's "Web and phone form" and "Team" lines wait for the phone (B480): it ticks them
