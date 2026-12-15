# Tasks: Money on web, balances, lines, close week, old settlements (B102, W4)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red): `balanceTotals`, `compareBalances`, `settleSide` in `@jovi/shared`; web `money.ts` (cards, rows, last settled, history merge and words, drawer words, page state, business); `settle.ts` (confirm words, one key per confirm, outcomes); components with `renderToString` (cards, table, drawers, history, Settle up menu, states, read-only settlement drawer); `/money` route
- [ ] 3. Move the word-free balance logic to `packages/shared/src/balances.ts` (exported from the door); the phone's `owner-balances.ts` and `settle.ts` use it
- [ ] 4. `apps/web/src/features/money/`: `money.ts`, `settle.ts`, `api.ts`, `hooks/` (balances, lines, history, settlement, close week), `components/` (MoneyCards, BalancesTable, TechDrawer, SettleConfirm, SettleUpMenu, SettlementHistory, SettlementDrawer), `pages/money-page.tsx`, `index.ts`; `routes/money.tsx`; words in `src/i18n/en.ts`
- [ ] 5. Docs: `apps/web/AGENTS.md` (money feature), `standards/web/app.md` if a pattern changes
- [ ] 6. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
