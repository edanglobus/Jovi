# Standards for B248

- `database/migrations.md`: new migration `20261219010000` (`create or replace` of the cleanup); never edit a merged one; the job stays made by `20261215160200`
- `database/rls.md`, `security/permissions.md`: cleanup granted to no role, `revoke` from public, anon, authenticated, service_role, jovi_api; `set search_path = ''`, not `security definer`
- `global/logging.md`, `global/errors.md`: the warning holds counts only
- `testing/test-types.md`, `testing/tdd.md`: one test per acceptance line, same words; B188, B221 and B225 pgTAP unchanged
- ADR 0018 (timer jobs in pg_cron), ADR 0014 (`jovi_api`)
