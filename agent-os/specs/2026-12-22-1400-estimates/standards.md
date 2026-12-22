# Standards for B332

- `api/http-contract.md` (contract first, idempotent writes, 404 not 403), `api/modules.md`
  (jobs door), `api/events.md` (outbox in the same transaction, ids-only payload)
- `database/migrations.md`, `rls.md` (definer functions, grants), `audit-and-delete.md` (audit
  columns, personal free text, erase), `money-and-time.md` (bigint cents, UTC, round once)
- `security/permissions.md` (actions, own-job rule live), `security/input-and-data.md` (no
  control characters, no contact for techs)
- `global/encapsulation.md`, `naming.md` (glossary: estimate, never quote), `constants-and-text.md`
  (`estimateLimits`), `errors.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
