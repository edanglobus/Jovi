# Tasks: Restore replay reads "login wiped" (B412)

Status: approved
Spec approved by: Edan (V0 acceptance and his answer on #189, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `supabase/tests/restore_login_wiped.sql`,
      `scripts/restore-check.test.mjs`, `scripts/restore/restore.db.test.mjs` (the export header
      line of B386 gets the new column), `seed.sql`
- [x] 3. Migration `20261223040000_restore_login_wiped.sql`: the column, `identity.wipes_login`,
      `erase_member_data` and `re_erase_member` on it (same signatures) (green)
- [x] 4. `erased.sh` export and apply, `restore-check.mjs` erased check, then
      `node scripts/backup/image.mjs --write`
- [x] 5. Docs: `infra/README.md` runbook, `supabase/AGENTS.md`, `audit-and-delete.md`
- [x] 6. `pnpm test:db`, `pnpm test:restore`, `pnpm verify` green, retro, PR filled
