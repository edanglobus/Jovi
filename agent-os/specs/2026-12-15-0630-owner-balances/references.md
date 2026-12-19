# References for B89

- Backlog row B89 (needs B19, B79, both done)
- Design: `design/mobile/owner-companion-balances/` (README, Default, Confirm settlement Dialog),
  `design/mobile/states-balances/`; Figma `16:226`, `20:311`, section `40:351` (approved 2026-12-13)
- Contract: `packages/shared/src/contract/ledger.ts` (`listBalances`, `listLedgerEntries`,
  `closeSettlement`)
- API: `apps/api/src/modules/ledger/adapters/db/ledger.repo.ts`, `adapters/http/ledger.routes.ts`
- SQL: `ledger.balances` (migrations `20261214060000_ledger_balance.sql`, `20261214070000_settlement.sql`),
  `identity.member_name` (`20261214172000_owner_board.sql`); pgTAP `supabase/tests/ledger_balance.sql`
- Mobile: `apps/mobile/src/features/money` (`balance.ts` `seesOwnOnly`, `balanceState`;
  `ledger-lines.ts` `linesAsk`; `components/BalanceCards.tsx`, `LedgerLines.tsx`),
  `apps/mobile/src/app/(tabs)/money.tsx`
- Why not B145 or B79 names: `getFreeTechs` is per job and needs `job.assign`; `getCalendar`
  lists only active techs and techs with jobs in the asked days, so a tech with an old balance
  could be missing
