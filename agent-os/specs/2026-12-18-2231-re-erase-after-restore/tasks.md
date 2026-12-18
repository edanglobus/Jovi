# Tasks: Re-erase after restore (B230)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red): `supabase/tests/customer_re_erase.sql`; `business_isolation.sql`
      and `audit_log.sql` lines; `scripts/restore-check.test.mjs` (erased check, runbook);
      `scripts/restore/restore.db.test.mjs` and `seed.sql` (erase, old dump, apply)
- [ ] 3. Migration `20261219020000_re_erase_after_restore.sql`: `platform.erased_customers`,
      append-only trigger, backfill, `platform.remember_erased`, `customers.erase` calls it,
      `customers.re_erase`, `platform.re_erase` (green)
- [ ] 4. `scripts/restore/erased.sh` (export, apply), `restore.sh` calls apply,
      `restore-check.mjs` erased check (reuse `pgEnv`)
- [ ] 5. Docs: `infra/README.md` restore runbook, `supabase/AGENTS.md` one line,
      `standards/database/audit-and-delete.md` and `rls.md` (new signal-like table)
- [ ] 6. `pnpm test:db`, `pnpm test:restore` locally; `pnpm verify` green, retro done, PR ready
