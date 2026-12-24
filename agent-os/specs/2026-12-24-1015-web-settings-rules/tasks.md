# Tasks: the web's business settings rules come from `@jovi/shared` (B583)

Status: approved
Spec approved by: Edan (backlog row and the approved specs of B474, B476 and B571, derived by autopilot) on 2026-12-24

- [x] 1. Save spec documentation
- [ ] 2. Write the pins (green) and the failing tests (red): the name in `packages/shared`, the web follows the shared rules
- [ ] 3. `packages/shared`: `isBusinessName` as the API counts
- [ ] 4. `settings`: ask the shared rules, drop the copies
- [ ] 5. `ui/tech-share.ts`, `ui/ShareInput.tsx` and `setup`; take `shareOf` out of the `ui` door; `apps/web/AGENTS.md`
- [ ] 6. The old tests of `settings`, `setup`, `ui` and the phone's `business-settings` pass unchanged; the first load stays in budget
- [ ] 7. `pnpm verify` green, retro done, PR ready
