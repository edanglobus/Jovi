# Tasks: the web's invite rules come from `@jovi/shared` (B554)

Status: approved
Spec approved by: Edan (backlog row and the approved specs of B479 and B480, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation
- [ ] 2. Write the pins (green) and the failing tests that the web follows the shared rules (red)
- [ ] 3. `ui/invite.ts`, `ui/use-invite.ts`, `ui/InviteBody.tsx`: ask the shared rules, drop the copies (green)
- [ ] 4. `team/team.ts`, `setup/hooks/use-setup-ready.ts`; take `isExpired` out of the `ui` door
- [ ] 5. The old invite tests of `ui`, `team` and `setup` pass unchanged; the first load stays in budget
- [ ] 6. `pnpm verify` green, retro done, PR ready
