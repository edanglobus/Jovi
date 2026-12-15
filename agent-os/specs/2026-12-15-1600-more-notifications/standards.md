# Standards for this spec

- Database: `standards/database/migrations.md` (new file, copy the replaced function whole),
  `rls.md`, `audit-and-delete.md`
- Events and modules: `standards/api/events.md` (outbox in the same transaction, idempotent
  listeners), `standards/api/modules.md` (database doors between modules)
- Integrations: `standards/api/integrations.md` (push port and fake)
- Tests: `standards/testing/tdd.md`, `permission-matrix.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`
