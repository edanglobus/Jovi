# Tasks: Weekly settlement (B18)

Status: done (PR #69)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `closeSettlement`, `listSettlements`, `getSettlement` (ledger), `job_settled` on
      `correctJobAmount`, `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration: `ledger.settlements`,
      `ledger.settlement_entries`, `ledger.close_settlement`, settlement reads, balances and lines
      only unsettled, correction refused on a settled job (green)
- [x] 4. Use cases, repo and routes (tests first)
- [x] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
