# Standards for B177

- `database/migrations.md`: one new migration `20261215230000_monthly_stats.sql` (sorts after
  pre-develop and open PRs); the new table's index sits with it; never edit a merged one; cron
  jobs made in migrations (ADR 0018)
- `database/money-and-time.md`: integer cents (`bigint`), times in UTC, months in the business
  time zone
- `database/rls.md`: RLS on, no policy, no grant; only definer functions read it; every table
  has `business_id`
- `database/audit-and-delete.md`: derived table, no personal data, no audit trigger, excluded by
  exact name in `audit_log.sql`; rows set to 0, never deleted
- `security/permissions.md`: every new function granted to no role (`revoke` from public, anon,
  authenticated, service_role, jovi_api); reads keep `analytics.view_all` scope checks
- `global/logging.md`, `global/errors.md`: the drift warning holds counts only
- `global/encapsulation.md`, `api/modules.md`: analytics reads jobs only through a `jobs.*`
  door function; no edit inside `apps/api/src/modules/jobs` or `ledger`
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words; pgTAP and
  `*.db.test.ts` (`pnpm test:db`)
- ADR 0018 (timer jobs in pg_cron), ADR 0014 (`jovi_api`)
