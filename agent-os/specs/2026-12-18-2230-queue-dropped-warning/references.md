# References for B248

- `agent-os/specs/2026-12-15-2320-queue-requester-check/` (B225, #347): `dropped` state, 7-day delete
- `agent-os/specs/2026-12-15-2330-failed-outbox-retention/` (B221): current cleanup body and counts
- `agent-os/specs/2026-12-15-1150-outbox-cleanup/` (B188): the warning, counts only
- `supabase/migrations/20261218170100_failed_outbox_retention.sql`, `20261215232010_queue_requester_check_indexes.sql` (`queue_dropped` index)
- `supabase/tests/outbox_cleanup.sql`, `outbox_retention.sql`, `queue_requester_check.sql`, `apps/api/src/platform/outbox.db.test.ts`
