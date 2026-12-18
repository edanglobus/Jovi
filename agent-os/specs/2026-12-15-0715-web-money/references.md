# References for B102

- Design: `design/web/reports-and-payroll/reports-and-payroll-balances-and-settlements-default.png` (Figma `71:3127`)
- Confirm words: `design/mobile/owner-companion-balances/` Confirm settlement dialog (spec `2026-12-15-0630-owner-balances`)
- Not built (see shape.md): `design/web/new-money-and-payroll-web/` (refund, unpaid invoices, pay run, dispute, payout history)
- Routes: `packages/shared/src/contract/ledger.ts` `listBalances`, `listLedgerEntries`, `closeSettlement`, `listSettlements`, `getSettlement` (specs `2026-12-14-0600-ledger-balance`, `2026-12-14-0700-settlement`, `2026-12-15-0630-owner-balances`, `2026-12-15-0142-ledger-line-labels`)
- Phone pattern: `apps/mobile/src/features/money/` (`owner-balances.ts`, `settle.ts`, `lines.ts`, `ledger-lines.ts`)
- Web page model: `apps/web/src/features/customers/` (table and drawer), `apps/web/src/features/insights/` (cards, menu, states), `apps/web/src/features/ui/`
