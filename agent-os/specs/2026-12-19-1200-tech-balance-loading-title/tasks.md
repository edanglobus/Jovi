# Tasks: tech balance title while balances load (B289)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19
Source: #479 review (B283), glossary "Removed person"

- [x] 1. Save spec documentation
- [x] 2. Red: tests for each acceptance line in `money/tech-balance-head.test.ts`
- [x] 3. Green: `techBalanceHead` in `money/owner-balances.ts`; `TechBalanceScreen` renders its
      head and no longer calls `personName`
- [ ] 4. `pnpm verify` green, reviewers (code, spec-verifier), retro, PR ready
