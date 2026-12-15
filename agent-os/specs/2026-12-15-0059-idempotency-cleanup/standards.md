# Standards for B68

- `database/migrations.md`: new migration, never edit a merged one; jobs made in migrations (ADR 0018)
- `database/audit-and-delete.md`: hard delete only by a scheduled job; the audit trigger logs it
- `database/rls.md`, `security/permissions.md`: function granted to no app role, `revoke from public`
- `api/http-contract.md`: money routes need `Idempotency-Key`, `onceOnly` in the action's transaction
- `testing/test-types.md`: DB API test `*.db.test.ts`, runs in `pnpm test:db` only; pgTAP one assertion per line
- `testing/tdd.md`: one test per acceptance line, same words
- `global/reuse.md`, `global/encapsulation.md`: gate helpers move to `platform/testing`, imported through its `index.ts`
- ADR 0018 (timer jobs in pg_cron), ADR 0011 (personal data never in the audit log), ADR 0014 (`jovi_api`)
