# Standards for B385

- `api/http-contract.md` (contract first, idempotent write, 404 not 403 across businesses),
  `api/modules.md`, `api/events.md` (outbox in the same transaction, ids-only payload)
- `database/migrations.md` (new migration, never edit a merged one), `rls.md` (definer functions,
  grants), `audit-and-delete.md` (audit columns), `money-and-time.md` (cents, UTC)
- `security/permissions.md` (actions, live check before the write), `security/input-and-data.md`
- `global/naming.md` (glossary: estimate), `global/errors.md`, `global/encapsulation.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
