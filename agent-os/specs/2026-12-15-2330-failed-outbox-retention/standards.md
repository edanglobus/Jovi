# Standards for B221

- `database/migrations.md`: new migrations `20261218170000` (partial indexes on existing tables, own file, `if not exists`) and `20261218170100` (`create or replace` of the cleanup, new functions); never edit a merged one; the job stays made by `20261215160200`
- `database/audit-and-delete.md`: hard delete only by a scheduled job; outbox and queue are signal-like (no audit trigger, no audit row for a re-run)
- `database/rls.md`, `security/permissions.md`: re-run and cleanup functions granted to no role, `revoke` from public, anon, authenticated, service_role, jovi_api; `set search_path = ''`, not `security definer`
- `global/logging.md`, `global/errors.md`: the warning still holds counts only
- `testing/test-types.md`: pgTAP one assertion per line
- `testing/tdd.md`: one test per acceptance line, same words; B188 tests unchanged
- ADR 0018 (timer jobs in pg_cron), ADR 0014 (`jovi_api`)
