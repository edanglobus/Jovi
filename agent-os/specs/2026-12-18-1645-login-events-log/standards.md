# Standards for this spec

- Database: `standards/database/migrations.md` (new file), `rls.md` (RLS on, no grant; definer
  function granted to `jovi_api` only, ADR 0014), `money-and-time.md` (UTC)
- Database: `standards/database/audit-and-delete.md` (append-only log)
- Security: `standards/security/input-and-data.md` (no personal values in the log, ADR 0011)
- API: `standards/api/modules.md`, `standards/global/errors.md`, `standards/global/logging.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Earlier specs: `../2026-12-14-2030-sms-code-limits/`, `../2026-12-15-1626-sms-login-hardening/`
