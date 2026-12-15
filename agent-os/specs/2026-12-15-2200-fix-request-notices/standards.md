# Standards for this spec

- Database: `standards/database/migrations.md` (new file, copy each replaced function whole),
  `rls.md`, `audit-and-delete.md` (the trigger only reads append-only `ledger.entries`)
- Events and modules: `standards/api/events.md` (outbox in the same transaction, idempotent
  listeners), `standards/api/modules.md` (database doors between modules: ledger calls messaging)
- Integrations: `standards/api/integrations.md` (push port and fake)
- Security: `standards/security/permissions.md` (recipients by permission key, not role)
- Phone: `standards/mobile/features.md`, `standards/global/constants-and-text.md` (words via `t()`)
- Tests: `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`
- Base: `../2026-12-15-1025-ask-amount-fix/` (B69), `../2026-12-15-1600-more-notifications/`
  (B72 `notify_job_taken`), `../2026-12-15-1025-hand-back/` (B115 new category)
