# Standards for B224

- `security/permissions.md`: check actions, not roles; a live `platform.can()` before any side effect. Line on queue kinds changes: the kind's action is a `platform.queue_kinds` row, `platform.enqueue` reads it
- `database/rls.md`: `platform.queue_kinds` joins the list of tables with no `business_id` (global catalog, RLS on, no policy, no grant; definer functions only); definer function with `search_path = ''`, granted to `jovi_api` only
- `database/migrations.md`: new migration only, version 20261215211000 (sorts last); every foreign key has an index (`schema_rules.sql`)
- `api/events.md`: queue items are still written in the caller's transaction
- `global/encapsulation.md`, `api/modules.md`: a module adds its kind's row in its own migration, next to `defineQueueKind` in its folder
- `testing/test-types.md`, `testing/tdd.md`: pgTAP, module (fake db) and DB API tests; one test per acceptance line, same words; B172/B200 tests keep their assertions
