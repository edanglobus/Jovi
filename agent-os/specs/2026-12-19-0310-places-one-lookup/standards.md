# Standards for this spec

- API: `standards/api/modules.md`, `standards/api/integrations.md` (port, fake, ADR 0019),
  `standards/global/errors.md` (lookup failure never fails the job), `standards/global/logging.md`
  (reason only, no place id, address or point)
- Database: `standards/database/migrations.md`, `rls.md`, `audit-and-delete.md`, ADR 0018
  (pg_cron sweep), ADR 0014 (API database role)
- Security: `standards/security/permissions.md` (live right before a paid call, B29),
  `input-and-data.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
