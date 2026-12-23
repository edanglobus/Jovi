# Tasks: phone shell v4 (B351)

Status: approved
Spec approved by: Edan on 2026-12-22 (asked Claude to choose the design and the plan), from
`../2026-12-22-0100-ui-shift-v4/tasks.md`; the tab, Today, Money and New job drawings from `../2026-12-22-0900-ux-review`.
Choices the sources leave open are decisions in `shape.md`; Edan has not seen those one by one.

- [x] 1. Spec (no contract change, no table)
- [ ] 2. Failing tests from `acceptance.md` (red)
- [ ] 3. Token `bg/brand-selected` and its contrast pair (`pnpm --filter @jovi/tokens tokens`)
- [ ] 4. Motion helper shared with `usePressScale`, then `TabBar` with `tabBarRoom`
- [ ] 5. `TabPage`
- [ ] 6. `features/shell`: icons, `pressTab`, `AppTabBar`, `useTabBarRoom`, `AboveTabBar`, `sheetOptions`, thinner `TabScreen`
- [ ] 7. `features/new-job`: `useNewJobAction` in place of `NewJobButton`
- [ ] 8. Routes: tabs layout, root layout, Today, Me
- [ ] 9. The bar's room in `OwnerBoards`, `OwnerCalendars`, `JobsList`, `BalanceCards`
- [ ] 10. Stories, new baselines only for them, the (run) lines
- [ ] 11. Docs: `packages/ui/AGENTS.md`, `apps/mobile/AGENTS.md` (shell, sheets, room), `standards/mobile/components.md`
- [ ] 12. `pnpm verify` green, retro, PR body with the size and the real phone list
