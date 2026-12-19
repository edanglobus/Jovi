# Standards for B76

- `api/events.md`: outbox in the same transaction, never publish before commit, idempotent listeners, ids-only payload with `businessId` and `occurredAt`
- `api/modules.md`, `global/encapsulation.md`: dispatch and messaging meet only through events and `index.ts`; the outbox is generic plumbing in `platform/`
- `database/migrations.md`: new migration only; table in the `platform` schema with `business_id`
- `database/rls.md`, `security/permissions.md`: RLS on, no policy, no table grant; `jovi_api` uses definer functions; `add_event` checks membership
- `database/audit-and-delete.md`: outbox is a signal-like table (ids only, no audit trigger), named by exact name in `audit_log.sql`
- `database/money-and-time.md`: times are UTC `timestamptz`
- `global/errors.md`, `global/logging.md`: a failed delivery is logged and reported, never fails the offer answer; `last_error` holds no payload values
- `testing/test-types.md`, `testing/tdd.md`: pgTAP, module, HTTP and DB API tests; one test per acceptance line, same words
- ADR 0018 (outside calls run in the API, fed by the outbox), ADR 0014 (`jovi_api`), ADR 0011 (no personal values in logs)
