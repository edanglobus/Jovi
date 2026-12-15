# Tasks: queue kind and action kept together in SQL (B224)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/queue.sql`: kind catalog and "action read from the kind" lines, a `exports.build` fixture row, B172/B200 lines moved to the new signature (same assertions); `business_isolation.sql` definer list (red)
- [x] 3. Migration `20261215215000_queue_kinds.sql`: `platform.queue_kinds` with RLS and the `action` index, drop the 5-argument `platform.enqueue`, create the 4-argument one that reads the action, grants (green)
- [x] 4. `platform/queue.test.ts` and `platform/queue.db.test.ts`: enqueue arguments without action, unknown-kind line, fixtures without `action`, DB API test inserts the `exports.build` row as admin (red)
- [x] 5. `platform/queue.ts`: drop `action` from `QueueKind` and `defineQueueKind`, `enqueue` sends 4 arguments (green)
- [x] 6. Docs: `standards/security/permissions.md` queue line; `standards/database/rls.md` adds `platform.queue_kinds`; `architecture.md` slow work lines (kind's action in `platform.queue_kinds`)
- [x] 7. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
