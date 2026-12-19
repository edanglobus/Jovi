# References for B288

- `agent-os/specs/2026-12-19-1100-removed-person-label` (B283): the rule "id set and name null"
- `agent-os/specs/2026-12-19-2300-tech-deletion-request` (B232): Out of scope "reports"
- `supabase/migrations/20261219230100_erase_member.sql`: `identity.member_name` null for an erased member;
  `analytics.settlement_export` answers `tech_name` through it
- `apps/api/src/modules/analytics/application/export-tech-pay.ts`: today's `REMOVED_PERSON`
- Contract: `ledger.ts` `settlementSchema.techId` (not null), `jobs.ts` `jobListItemSchema` (`techId` nullable)
