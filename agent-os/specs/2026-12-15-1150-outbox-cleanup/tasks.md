# Tasks: Outbox and queue cleanup in pg_cron (B188)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/outbox_cleanup.sql` from "Cleanup", "Report" (answer lines), "Job"
      and "Permissions"; `apps/api/src/platform/outbox.db.test.ts` from the two warning
      lines (red)
- [x] 3. Migration `20261215160150_outbox_cleanup_indexes.sql`: two partial indexes; migration
      `20261215160200_outbox_cleanup.sql`: `platform.clean_outbox_and_queue()` (revoke from every role), job `clean-outbox-and-queue` (green)
- [x] 4. `supabase/AGENTS.md` pg_cron line names the new job
- [x] 5. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
