# Tasks: Weekly settlement (B18)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Contract `closeSettlement`, `listSettlements`, `getSettlement` (ledger), `job_settled` on
      `correctJobAmount`, `pnpm contract`
- [ ] 3. pgTAP from acceptance (red), then migration: `ledger.settlements`,
      `ledger.settlement_entries`, `ledger.close_settlement`, settlement reads, balances and lines
      only unsettled, correction refused on a settled job (green)
- [ ] 4. Use cases, repo and routes (tests first)
- [ ] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
