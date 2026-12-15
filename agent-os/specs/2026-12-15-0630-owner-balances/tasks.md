# Tasks: owner balances screen (B89)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 1b. Contract `balanceSchema.techName` (shape.md) with the red tests: it breaks typecheck
      until the repo maps it, and the pre-commit hook runs typecheck
- [x] 2. Tests (red): pgTAP names on `ledger.balances`; API route answer; `features/money` total,
      rows, dialog words, settle flow (same key on retry, 409), permissions; `pnpm contract`
- [x] 3. Green: migration `create or replace function ledger.balances` with `tech_name`; ledger
      repo maps it
- [x] 4. Green: `features/money` owner Balances (total card, by-tech rows, states), tech balance
      screen (card + `LedgerLines` for that tech), Confirm settlement dialog with `closeSettlement`;
      Money tab picks own card or owner Balances per business; i18n words
- [ ] 5. Finish
  - [ ] Docs, `pnpm verify` green
  - [x] Reviewers: code, spec, security (money, settlement, permissions), db (SQL changed): no
        blockers; small fixes done (sending reset, settle throw, cross-business pgTAP)
  - [ ] Retro, PR ready
