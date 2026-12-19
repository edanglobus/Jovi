# Standards for B201

- `api/events.md` (outbox rows, ids-only payload, idempotent listener), `api/modules.md` (doors,
  not other modules' tables; queue handlers exported through `index.ts`), `api/integrations.md`
  (email port, no vendor call inside a transaction)
- Queue rules from B172, B200, B224, B225: `defineQueueKind` with a zod schema, idempotent
  handlers, no payload values in errors, system rows have no requester and no `queue_kinds` row
- `database/migrations.md` (index changes in their own file, DROP noted in the PR), `rls.md`
  (definer functions, grants), `audit-and-delete.md`, `schema_rules.sql` checks
- ADR 0018 (timed work writes rows in SQL, the API makes outside calls), ADR 0020 (customer email)
- `security/input-and-data.md` (no personal data in logs), `security/permissions.md` (alert by
  action `job.assign`, not by role)
- `global/encapsulation.md`, `naming.md` ("queue item", never "job" for queue rows),
  `constants-and-text.md` (60 minutes and 2 hours as named constants in SQL comments and TS),
  `errors.md`, `logging.md`, time in UTC
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
