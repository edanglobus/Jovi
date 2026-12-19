# Standards for this spec

- Database: `standards/database/rls.md`, `migrations.md` (new migration, replaces functions with
  `create or replace`), `audit-and-delete.md` (counter table is signal-like: ids only, no audit
  trigger, excluded by name in `audit_log.sql`; add it to that standard's list)
- API: `standards/api/modules.md`, `standards/global/errors.md` (429 `rate_limited`),
  `standards/global/logging.md` (no lat or lng in logs)
- Security: `standards/security/input-and-data.md`, `permissions.md`
- Tests: `standards/testing/tdd.md`, `test-types.md` (`*.db.test.ts` only in `pnpm test:db`),
  `permission-matrix.md`
