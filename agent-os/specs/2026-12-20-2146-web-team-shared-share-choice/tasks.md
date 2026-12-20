# Tasks: team uses the shared share choice (B308)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation
- [ ] 2. Write the failing test: no own `ShareChoice` / `percentBody` in `features/team` (red)
- [ ] 3. `member.ts` and `hooks/use-member.ts` import both from `../ui`; drop the copy; move
      `percentBody`'s import in `member.test.ts` (green); existing team tests pass unchanged
- [ ] 4. Drop the "team keeps its own copy" notes in `share-choice.ts`, its test and
      `apps/web/AGENTS.md`
- [ ] 5. `pnpm verify` green, retro done, PR opened
