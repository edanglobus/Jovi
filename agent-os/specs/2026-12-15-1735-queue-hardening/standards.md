# Standards for B200

- `security/permissions.md`: check actions, not roles; a live `platform.can()` before any side effect (the kind's action, checked in `platform.enqueue`)
- `api/integrations.md`, B175 `platform/outside-transaction.ts`: handlers run outside any transaction and use the wrapped ports from `app.ts`
- `api/events.md`: queue items are written in the caller's transaction; ids-only payload
- `security/input-and-data.md`: zod schema per kind at the edge (enqueue) and again on read (worker)
- `global/constants-and-text.md`: `QUEUE_HANDLER_LIMIT_MS` is a named constant, no magic number
- `global/errors.md`, `global/logging.md`, ADR 0011: `QueuePayloadInvalid` and `QueueTimeout` messages and `last_error` hold no payload values
- `database/migrations.md`: new migration only, version 20261215184000 (sorts last); `database/rls.md`: definer function, `search_path = ''`, grants to `jovi_api` only
- `global/encapsulation.md`, `api/modules.md`: kinds and handlers live in their module, reach `app.ts` through `index.ts`
- `testing/test-types.md`, `testing/tdd.md`: pgTAP, module (fake timers, fake db) and DB API tests; one test per acceptance line, same words; B172 tests keep their assertions
