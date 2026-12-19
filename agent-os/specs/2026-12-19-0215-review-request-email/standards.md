# Standards for B127

- `api/events.md` (outbox rows, ids-only payload, idempotent listener), `api/modules.md` (doors,
  not other modules' tables), `api/integrations.md` (email port, fake, no vendor call inside a
  transaction)
- `database/migrations.md`, `rls.md` (RLS on every table, definer functions, grants),
  `audit-and-delete.md` (`audit.columns` rows for the new column and table)
- ADR 0018 (pg_cron jobs, safe to repeat), ADR 0020 (customer email rules)
- `security/input-and-data.md` (no personal data or Place ID in logs, escape html),
  `security/permissions.md`
- `global/encapsulation.md`, `naming.md`, `constants-and-text.md`, `errors.md`, `logging.md`,
  time in UTC
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
