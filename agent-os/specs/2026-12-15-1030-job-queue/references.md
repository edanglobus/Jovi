# References for B172

- `agent-os/product/scale-1000.md`: why (B172, B173), shared rules (ids only, idempotent handlers)
- `agent-os/specs/2026-12-15-0450-event-outbox/`: the pattern this copies (claim, lease, backoff, give up)
- `apps/api/src/platform/outbox.ts`, `supabase/migrations/20261215065000_event_outbox.sql`, `supabase/tests/outbox.sql`
- `agent-os/product/reference/product-spec.md` 8 and 8.5; `agent-os/decisions/0018-timer-jobs-in-pg-cron.md`
