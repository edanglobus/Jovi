-- B526: the index for platform.claim_events in its new order (next migration), in its own migration
-- because the table already exists (migrations standard).
-- Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
create index if not exists outbox_due_order on platform.outbox (next_try_at, created_at, id)
  where state = 'waiting';
