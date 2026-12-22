# Tasks: settle up checks the amount seen (B441)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation; contract field and error, `pnpm contract`
- [x] 2. Security review of this spec, before any code (backlog note)
- [x] 3. Failing tests (red): `settlement.sql`, `settlements.routes.test.ts`, new
      `settlements.routes.db.test.ts` (gate from `platform/testing/gate.ts`), both `settle.test.ts`,
      `money-page.dom.test.tsx`, `money-url.dom.test.tsx`. Older tests that check the exact sent body
      get the amount added; signatures change in `settlement.sql` and `business_isolation.sql`
- [x] 4. Migration `20261223110000_settle_seen_amount.sql`; check it is still the newest before ready
- [x] 5. API: port, use case, repo (`balance_changed` rolls back like `nothing_to_settle`), route
- [x] 6. Phone: amount fixed on open, sent, refused note
- [x] 7. Web: the same, plus the banner for a closed step; fix the `canSend` comment in
      `use-money.ts` and the money lines in `apps/web/AGENTS.md`
- [x] 8. `pnpm verify` and `pnpm test:db` green, code, spec, security and db reviews, retro, PR ready
