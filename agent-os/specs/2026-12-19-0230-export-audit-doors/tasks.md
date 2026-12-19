# Tasks: Jobs and Compare exports get their own audit doors (B268)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Every acceptance line traces to `reference/product-spec.md` (8.6, F12), the approved B27, B239
and B265 specs, or learning 2026-12-18 (#388). No new product decision.

- [ ] 1. Save spec documentation; contract 403 `when` texts of `exportJobs` and `exportCompare`, `pnpm contract`
- [ ] 2. Failing tests (red): pgTAP `supabase/tests/export_audit_doors.sql` (door lines),
      `business_isolation.sql` entries; route tests in `export.routes.test.ts` and
      `export-compare.routes.test.ts` (door calls, order, live 403, no row on 404/403/422)
- [ ] 3. Migration `20261219130000_export_audit_doors.sql` (two definers, `jovi_api` only)
- [ ] 4. `ExportAuditRepo` port and Postgres adapter; `exportJobs` and `exportCompare` record
      before the file and drop `AuditLog`; routes map the door's 42501 to 403; wiring in
      `analytics/index.ts` and `app.ts`; remove `createPostgresAuditLog` if unused
- [ ] 5. `pnpm verify` green, `pnpm test:db` green, retro done, PR ready
