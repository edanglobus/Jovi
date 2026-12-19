# Tasks: Drop the old `audit.record_export` door and retire the test-only `AuditLog` (B269)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Every acceptance line traces to `reference/product-spec.md` (8.6) or the approved B268 spec
(`2026-12-19-0230-export-audit-doors`, its Out of scope line on dropping the door) and the #438
review. No new product decision.

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): new `supabase/tests/drop_record_export.sql`; `business_isolation.sql`
      list without `audit.record_export`; `history_export.sql` without its door lines; route tests
      check `db.calls` instead of the in-memory audit log
- [x] 3. Migration `20261219220300_drop_record_export.sql` (revoke from `jovi_api`, then drop)
- [x] 4. Delete `apps/api/src/platform/audit.ts` and `audit.test.ts`; drop the fake from the five
      route tests
- [x] 5. Docs: `audit-and-delete.md`, `supabase/AGENTS.md`
- [ ] 6. `pnpm verify` green, `pnpm test:db` green, retro done, PR ready
