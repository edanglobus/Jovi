# References for B116

- Backlog row B116 (roles review); product spec 8.6; v0-acceptance Security
- B29 disable tech `../2026-12-13-2205-disable-tech`, B117 `../2026-12-15-1030-disable-one-business`
  (its Out of scope names this item), B111 `../2026-12-15-0600-re-enable-tech`
- B256 `../2026-12-18-2100-tech-off-unassign`, B261 `../2026-12-18-2312-tech-off-closes-offers`
- B234 take back any status `../2026-12-18-1800-take-back-any-status`
- Migrations: `20261219060000_tech_off_closes_offers.sql` (latest `identity.disable_member`),
  `20261218210000_tech_off_unassign.sql`, `20261218160000_pull_back_job.sql` (`jobs.take_back`),
  `20261213200500_tech_invites.sql` (`join_invite`), `20261215070000_balance_names.sql`
  (`ledger.balances`), `20261214070000_settlement.sql` (`ledger.close_settlement`)
- Design: none for a leave screen in `design/` (checked 2026-12-19)
