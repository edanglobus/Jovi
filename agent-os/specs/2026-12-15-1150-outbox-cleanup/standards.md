# Standards for B188

- `database/migrations.md`: new migrations `20261215160150` (indexes on existing tables, own file, `if not exists`) and `20261215160200`, never edit a merged one; jobs made in migrations (ADR 0018)
- `database/audit-and-delete.md`: hard delete only by a scheduled job; outbox and queue are signal-like (no audit trigger)
- `database/rls.md`, `security/permissions.md`: function granted to no role, `revoke` from public, anon, authenticated, service_role, jovi_api
- `global/logging.md`, `global/errors.md`: the warning holds counts only, never ids, names or payload values
- `testing/test-types.md`: pgTAP one assertion per line; DB test `*.db.test.ts` runs in `pnpm test:db` only
- `testing/tdd.md`: one test per acceptance line, same words
- ADR 0018 (timer jobs in pg_cron), ADR 0014 (`jovi_api`)
