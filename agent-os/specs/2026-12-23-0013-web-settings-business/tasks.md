# Tasks: web Settings, Business (B474)

Status: approved
Spec approved by: Edan on 2026-12-22, derived by autopilot from his approval of the parent spec
(`../2026-12-22-2340-setup-and-business-settings`)

- [x] 1. Save spec documentation
- [x] 2. Red: move the `splitJob` tests to `packages/shared/src/split.test.ts`, add `exampleSplit`
- [x] 3. Green: `packages/shared/src/split.ts`, exported; the ledger imports it and exports it on; API tests stay green
- [x] 4. Red: page tests from `acceptance.md`. The lines of `settings-page.dom.test.tsx` and
      `BusinessDetailsDrawer.dom.test.tsx` move to the rows, none is dropped; `session-end.dom.test.tsx` opens Name
      in place of the drawer
- [x] 5. Green: rows and one-open-at-a-time state, name, phone, address, time zone, settle-up day
- [x] 6. Green: logo and Google rows from the drawer's pieces; delete `BusinessDetailsDrawer`
- [x] 7. Green: tech share with its example, Team row
- [x] 8. Green: receipt preview; tabs by permission
- [x] 9. Look at it beside both pictures at 1440, 1000 and 390 px (900 and 899 too)
- [ ] 10. `apps/web/AGENTS.md` (settings), `pnpm verify` green, reviews (security too: money), retro, PR ready
