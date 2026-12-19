# Standards for B126

- `api/events.md` (outbox in the same transaction, ids-only payload, idempotent listener),
  `api/modules.md` (doors, not other modules' tables), `api/integrations.md` (email port, fake,
  no vendor call inside a transaction), `api/http-contract.md` (page routes)
- `database/migrations.md`, `rls.md` (definer functions, grants), `audit-and-delete.md`
- `security/input-and-data.md` (no personal data or tokens in logs, escape html, check the token
  at the edge), `security/permissions.md`
- `global/encapsulation.md`, `naming.md`, `constants-and-text.md`, `errors.md`, `logging.md`,
  money as `Cents`, time in UTC shown in the business's time zone
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
