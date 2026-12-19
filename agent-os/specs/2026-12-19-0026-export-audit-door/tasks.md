# Tasks: Settlement export audit row gets its own door (B265)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Every acceptance line traces to `reference/product-spec.md` (8.6, F12), the #388 review of B235
and its learning, or the approved B71 spec. No new product decision.

- [x] 1. Save spec documentation; contract `exportSettlement` 403 `when` text, `pnpm contract`
- [x] 2. Failing tests (red): pgTAP `supabase/tests/settlement_export_audit.sql` (door lines),
      `business_isolation.sql` entry; route tests in `archive.routes.test.ts` (door call, order,
      live 403, no row on 404 and 403); repo db test of `recordExport` if the repo has one
- [x] 3. Migration `audit.record_settlement_export` (definer, `search_path = ''`, `jovi_api` only)
- [x] 4. `SettlementExportRepo.recordExport`, `exportSettlement` records before the file and drops
      `AuditLog`; route maps the door's 42501 to 403; wiring in `analytics/index.ts`
- [ ] 5. `pnpm verify` green, `pnpm test:db` green, retro done, PR ready
