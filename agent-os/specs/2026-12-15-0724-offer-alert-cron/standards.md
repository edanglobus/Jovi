# Standards for B93

- ADR 0018: timer jobs as pg_cron jobs calling one function each, safe to repeat, outside calls through the outbox, jobs created in migrations
- `api/events.md`: past tense name, ids-only payload with `businessId` and `occurredAt`, written in the same transaction, idempotent listeners
- `api/modules.md`, `global/encapsulation.md`: the listener is wired through messaging's `index.ts` and `subscribeMessaging`
- `database/migrations.md`: new migration only, no edit of merged ones
- `database/rls.md`, `security/permissions.md`: sweep wrappers granted to no role; the outbox stays without table grants
- `database/money-and-time.md`: UTC `timestamptz`, intervals in SQL
- `global/errors.md`, `global/logging.md`: a failed push is logged and reported, never thrown
- `testing/tdd.md`, `testing/test-types.md`: pgTAP and module tests, one per acceptance line, same words
