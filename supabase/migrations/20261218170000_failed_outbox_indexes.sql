-- Indexes for deleting old failed outbox rows and parked queue items (B221), in their own
-- migration because the tables already exist (migrations standard). The function is in
-- 20261218170100. Spec: agent-os/specs/2026-12-15-2330-failed-outbox-retention

-- So the nightly delete and count read only the few stuck rows, by their last try.
create index if not exists outbox_failed on platform.outbox (next_try_at) where state = 'failed';
create index if not exists queue_parked on platform.queue (run_at) where state = 'parked';
