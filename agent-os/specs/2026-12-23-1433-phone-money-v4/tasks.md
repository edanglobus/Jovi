# Tasks: phone Money starts with who owes you (B381)

Status: approved
Spec approved by: Edan on 2026-12-22 ("Money starts with who owes you (B381, B347)" in
`../2026-12-22-0900-ux-review/`, derived by autopilot). "Decisions" in `shape.md` are autopilot's choices.

- [x] 1. Spec, and `listedBalanceSchema` in the contract
- [ ] 2. Failing tests for every line (red): SQL, contract, API route, phone logic, wiring. `listBalances` answers
      `listedBalanceSchema`, `pnpm contract`. Change only the old lines named there
- [ ] 3. Migration and `ledger.repo.ts` (green)
- [ ] 4. Row, total, day and look-back words; the settle rule for a late answer
- [ ] 5. `MoneyScreen`, `OwnerBalances`, `LookBack`, `SettleConfirm`, icon `clock`; old links and unused words go
- [ ] 6. Compare with `phone-money.png` as owner and as tech, both pictures in the PR
- [ ] 7. `supabase/AGENTS.md` and `apps/mobile/AGENTS.md` if they need it; bundle size; `pnpm verify` green, reviews, retro
