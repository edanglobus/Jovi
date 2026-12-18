# References for B221

- `agent-os/specs/2026-12-15-1150-outbox-cleanup/` (B188): Out of scope "Deleting or re-running `failed` outbox rows and `parked` queue items"
- `agent-os/specs/2026-12-15-1030-job-queue/` (B172): Out of scope "a screen or tool to re-run parked items"
- `agent-os/specs/2026-12-15-0450-event-outbox/` (B76): listeners are idempotent
- `supabase/migrations/20261215065000_event_outbox.sql`, `20261215103300_work_queue.sql`, `20261215160150_outbox_cleanup_indexes.sql`, `20261215160200_outbox_cleanup.sql`
- `supabase/tests/outbox_cleanup.sql`, `apps/api/src/platform/outbox.db.test.ts`
- `agent-os/product/reference/product-spec.md` section 8 and `infrastructure.md` Backups (30-day windows); `agent-os/product/scale-1000.md` (queue jobs idempotent)
- ADR 0018
