# Standards for B172

- `api/events.md`: the queue follows the outbox rule (written in the caller's transaction); ids-only payload
- `api/modules.md`, `global/encapsulation.md`: the queue is generic plumbing in `platform/`; modules hand handlers to `app.ts` through `index.ts`
- `global/naming.md`, `product/glossary.md`: "queue item", never "job"
- `database/migrations.md`: new migration only, reserved version 20261215103300
- `database/rls.md`, `security/permissions.md`: RLS on, no policy, no table grant; `jovi_api` uses definer functions; `enqueue` checks membership
- `database/audit-and-delete.md`: signal-like table, no audit trigger, excluded by exact name in `audit_log.sql`
- `database/money-and-time.md`: times are UTC `timestamptz`
- `global/errors.md`, `global/logging.md`: retries warn, a parked item is reported once; `last_error` and logs hold no payload values
- `testing/test-types.md`, `testing/tdd.md`: pgTAP, module and DB API tests; one test per acceptance line, same words
- ADR 0018 (timed work in pg_cron, outside calls in the API), ADR 0014 (`jovi_api`), ADR 0011 (no personal values in logs)
