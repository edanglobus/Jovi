# Tasks: Monthly archive and Excel export per settlement (B71)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(The month settlement state rule is an autopilot decision, asked in needs-edan; see shape.md.)

- [x] 1. Save spec documentation
- [x] 2. Contract: `listHistoryMonths`, `exportSettlement`, `HISTORY_MAX_MONTHS`, `monthSettlementStates`, `historyMonthSchema` in `contract/analytics.ts`, exported from `@jovi/shared`. Defined, not yet in `analyticsRoutes`
- [x] 3. Tests (red): add both routes to `analyticsRoutes`, `pnpm contract`, commit `openapi.yaml`; SQL tests for `analytics.history_months`, `analytics.settlement_export` and their doors; use case, route and permission tests; phone hook and History screen states, Month detail subtitle
- [x] 4. Migration (new, read only): `ledger.unsettled_in` and a jobs door for settled jobs (granted to no one), `analytics.history_months`, `analytics.settlement_export` (definer, caller checked live)
- [x] 5. Analytics module: `list-history-months.ts`, `export-settlement.ts` (sheets Jobs, Moves, Summary through `SheetPort`, audit `export.run`), db adapters, http routes, `app.ts` wiring (green)
- [x] 6. Phone: `HistoryScreen`, `use-history-months.ts`, route `app/history/index.tsx`, `HistoryLink` opens History, Month detail subtitle and Back, `t()` keys (green)
- [ ] 7. `pnpm verify` green, reviewers (`security-reviewer`, `db-reviewer`), retro, PR ready
