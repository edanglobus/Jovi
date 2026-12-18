-- Validates the key and the state check added `not valid` in 20261215232000 (B225). Its own
-- migration, so the add takes only a short lock and this scan holds a lock that still lets rows be
-- read and written.
-- Spec: agent-os/specs/2026-12-15-2320-queue-requester-check
alter table platform.queue validate constraint queue_requested_by_fkey;
alter table platform.queue validate constraint queue_state_check;
