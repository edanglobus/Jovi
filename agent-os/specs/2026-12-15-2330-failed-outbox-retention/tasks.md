# Tasks: Failed outbox rows and parked queue items, retention and re-run (B221)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. pgTAP `supabase/tests/outbox_retention.sql` from every acceptance line (red)
- [ ] 3. Migration `20261215233000_failed_outbox_indexes.sql`: `outbox_failed` and
      `queue_parked` partial indexes; migration `20261215233100_failed_outbox_retention.sql`:
      replaced `platform.clean_outbox_and_queue()`, `platform.rerun_event(uuid)`,
      `platform.rerun_queue_item(uuid)`, revokes from every role (green)
- [ ] 4. `supabase/AGENTS.md`: pg_cron line says failed and parked rows go after 30 days; one
      line on how ops re-runs a row
- [ ] 5. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
- [ ] 6. needs-edan issue (run): owner re-run or ops only; is 30 days right
