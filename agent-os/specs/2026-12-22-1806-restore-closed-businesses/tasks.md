# Tasks: Restore closes a closed business again (B386, B398)

Status: approved
Spec approved by: Edan (V0 acceptance and his yes on #642, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `restore_closed_businesses.sql`, named exceptions in
      `identity_schema.sql`, `audit_log.sql`, `business_isolation.sql`, `restore-check.test.mjs`,
      `restore.db.test.mjs`
- [x] 3. Migration `20261222220000_restore_closed_businesses.sql` (green)
- [x] 4. `erased.sh`, `restore-check.mjs`
- [x] 5. Docs: `infra/README.md`, `supabase/AGENTS.md`, `audit-and-delete.md`, `rls.md`
- [x] 6. `pnpm test:db`, pgTAP, `pnpm test:restore`, `pnpm verify`, retro, PR ready
