-- Indexes for B225, in their own migration because platform.queue already exists (migrations
-- standard). The column and functions are in 20261215232000.
-- Spec: agent-os/specs/2026-12-15-2320-queue-requester-check

-- Every foreign key has an index (schema_rules.sql).
create index if not exists queue_requested_by on platform.queue (requested_by);
-- So the nightly cleanup reads only old dropped rows, like queue_done for done rows.
create index if not exists queue_dropped on platform.queue (done_at) where state = 'dropped';
