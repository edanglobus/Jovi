# Tasks: work queue time limit, payload schema and action check (B200)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/queue.sql`: action check lines, B172 lines moved to the new signature (same assertions), a tech role fixture without `export.run`; `business_isolation.sql` definer list (red)
- [x] 3. Migration `20261215184000_queue_action_check.sql`: drop the 4-argument `platform.enqueue`, create the 5-argument one with `platform.can()`, grants (green)
- [x] 4. `platform/queue.test.ts` and `platform/queue.db.test.ts`: payload schema, time limit, outside-transaction lines; B172 fixtures moved to `defineQueueKind` and `queueHandler` (same assertions) (red)
- [x] 5. `platform/queue.ts`: `defineQueueKind`, `QueuePayloadInvalid`, typed `enqueue`, `queueHandler`, handler list, `QUEUE_HANDLER_LIMIT_MS` with `signal`, `QueueTimeout` (green); `app.ts` passes `[]`
- [x] 6. Docs: `architecture.md` slow work lines (kind, action, time limit); `standards/security/permissions.md` one line (a kind names its action, `platform.enqueue` checks it); `standards/api/integrations.md` one line (handlers get wrapped ports, run outside a transaction)
- [x] 7. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
