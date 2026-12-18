# Standards for B128

- `api/events.md` (outbox in the same transaction, ids-only payload, idempotent listener),
  `api/modules.md` (doors, not other modules' tables), `api/integrations.md` (email port, fake,
  no vendor call inside a transaction)
- `database/migrations.md`, `rls.md` (definer functions, grants), `audit-and-delete.md`
- `security/input-and-data.md` (no personal data in logs, escape html), `security/permissions.md`
- `global/encapsulation.md`, `naming.md`, `constants-and-text.md`, `errors.md`, `logging.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
