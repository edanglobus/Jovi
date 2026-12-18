# Tasks: Dropped queue items in the nightly cleanup warning (B248)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/queue_dropped_warning.sql` and the warning lines in `apps/api/src/platform/outbox.db.test.ts` from every acceptance line (red)
- [x] 3. Migration `20261219010000_queue_dropped_warning.sql`: replaced `platform.clean_outbox_and_queue()` keeping B188, B225 and B221 behaviour, adding `dropped_queue_items` to the answer and the warning; revokes from every app role (green)
- [x] 4. `supabase/AGENTS.md`: pg_cron line says the warning counts `dropped` rows too
- [ ] 5. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
