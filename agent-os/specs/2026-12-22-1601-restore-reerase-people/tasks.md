# Tasks: Restore re-erases deleted accounts and erased members (B357)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `supabase/tests/people_re_erase.sql`; `business_isolation.sql`
      exception and `audit_log.sql` signal-like line; `scripts/restore-check.test.mjs` (erased
      check, row counts, runbook); `scripts/restore/restore.db.test.mjs` and `seed.sql`
- [x] 3. Migration `20261222160100_restore_reerase_people.sql`: `identity.deleted_accounts`,
      append-only trigger, backfill, `identity.erase_account_data`, `delete_my_account` on it
      plus the list row, `erase_member_data` insert `on conflict do nothing`,
      `identity.re_erase_member`, `identity.re_erase_account`, `platform.re_erase` covers all
      three (green)
- [x] 4. `erased.sh` export and apply a folder, `restore.sh`, `restore-check.mjs` erased check
      and row counts
- [x] 5. Docs: `infra/README.md` runbook, `supabase/AGENTS.md`,
      `standards/database/audit-and-delete.md`
- [x] 6. `pnpm test:db`, `pnpm test:restore` locally; `pnpm verify` green, retro done, PR ready
