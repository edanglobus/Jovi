# Tasks: Idempotency key cleanup and two sends at once (B68)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/idempotency_cleanup.sql` from "Cleanup" and "Permissions" (red)
- [x] 3. `cron` stub in `scripts/db/supabase-stub.sql`; migration: pg_cron when no `cron` schema,
      `platform.delete_old_idempotency_keys()` (revoke from public), job `delete-old-idempotency-keys` (green)
- [x] 4. Move B63's gate helpers into `platform/testing`; dispatch test imports them, still green
- [x] 5. `job-close.routes.db.test.ts` from "Two sends of one key" (red, or green at once if B16
      holds; then show the gate holds both sends). A real bug: fix in a new migration, add a learning
- [x] 6. `supabase/AGENTS.md` Timers note (first pg_cron job, the stub, check `cron.job` on dev)
- [x] 7. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
