# Tasks: Background work queue in Postgres (B172)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/queue.sql` from "Queue table and functions" and "Permissions"; `business_isolation.sql` and `audit_log.sql` lines (red)
- [x] 3. Migration `20261215103300_work_queue.sql`: `platform.queue`, indexes, RLS, the four functions, grants (green)
- [x] 4. `platform/queue.test.ts` and `platform/queue.db.test.ts` (red); `platform/queue.ts` `enqueue`, `createQueueWorker` (green)
- [x] 5. Move the timer loop to one `platform/` helper; outbox and queue use it; outbox tests unchanged
- [x] 6. Wiring in `app.ts` (worker, no handlers) and `server.ts` (timer every 10 s, stop on SIGTERM)
- [x] 7. Docs: `standards/database/audit-and-delete.md` names the queue; `architecture.md` request flow; `glossary.md` "queue item" (never "job")
- [x] 8. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
- [x] 9. Review fixes: claim parks rows whose lease ran out at 5 tries, reports name the item, `last_error` scrubbed, disabled member refused, DB tests stand alone
