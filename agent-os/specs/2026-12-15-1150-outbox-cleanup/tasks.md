# Tasks: Outbox and queue cleanup in pg_cron (B188)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. pgTAP `supabase/tests/outbox_cleanup.sql` from "Cleanup", "Report" (answer lines), "Job"
      and "Permissions"; `apps/api/src/platform/outbox-cleanup.db.test.ts` from the two warning
      lines (red)
- [ ] 3. Migration `20261215115200_outbox_cleanup.sql`: two partial indexes,
      `platform.clean_outbox_and_queue()` (revoke from every role), job `clean-outbox-and-queue` (green)
- [ ] 4. `supabase/AGENTS.md` pg_cron line names the new job
- [ ] 5. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
