# Standards for B294

- `api/events.md` (ids-only payloads: the words go in the push, not the outbox),
  `api/modules.md` (doors, not other modules' tables: `jobs.day_summary`,
  `identity.business_name`, `identity.permission_holder_ids`; queue handlers through `index.ts`),
  `api/integrations.md` (push port, fake in tests)
- Queue rules from B172, B200, B201, B224, B225: `defineQueueKind` with a zod schema, idempotent
  handler, no payload values in errors, system rows have no requester and no `queue_kinds` row
- `database/migrations.md` (new table shape, uuid_v7, business_id index, RLS on),
  `money-and-time.md` (cents, UTC stored, days in the business time zone), `rls.md` (definer
  functions, grants, `db.asSystem`), `audit-and-delete.md`, `schema_rules.sql` checks
- ADR 0018 (timed work writes rows in SQL, the API makes outside calls)
- `security/permissions.md` (owner by action `analytics.view_all`, not by role),
  `security/input-and-data.md` (no amounts or names in logs)
- `global/encapsulation.md`, `naming.md` ("queue item", never "job" for queue rows),
  `constants-and-text.md` (19:00 and 60 minutes named), `errors.md`, `logging.md`, `reuse.md`
  (`formatMoney`, `paymentMethods`, `pushAll`)
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
