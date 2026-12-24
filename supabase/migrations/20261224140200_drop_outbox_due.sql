-- B526: only platform.claim_events read this index, and it now reads outbox_due_order. No API code
-- names it, so the running version works without it.
-- Undo: recreate it as in 20261215065000_event_outbox.sql.
drop index if exists platform.outbox_due;
