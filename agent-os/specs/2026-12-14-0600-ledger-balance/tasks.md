# Tasks: Ledger and balance (B17)

Status: done (PR #68)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Permission key `balance.view_own` in `@jovi/shared` (test first)
- [x] 3. Contract `listBalances`, `listLedgerEntries` (ledger) and `correctJobAmount` (jobs),
      `pnpm contract`
- [x] 4. pgTAP from acceptance (red), then migration: key and role grants, `create_business`
      tech keys, `correction` kind, `ledger.balances`, `ledger.entries_page`,
      `ledger.record_job_correction`, closed-money lock, `jobs.correct_view`,
      `jobs.correct_amount` (green)
- [x] 5. Cursor helper, ledger module (use cases, repo, routes) and jobs correction (tests first)
- [x] 6. Docs, `pnpm verify`, reviewers, retro, PR ready
