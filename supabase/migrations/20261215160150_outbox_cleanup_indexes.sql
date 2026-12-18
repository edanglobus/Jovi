-- Indexes for the nightly outbox and queue cleanup (B188), in their own migration because the
-- tables already exist (migrations standard). The function and job are in 20261215160200.
-- Spec: agent-os/specs/2026-12-15-1150-outbox-cleanup

-- So the nightly delete reads only old finished rows, not the whole table.
create index if not exists outbox_delivered on platform.outbox (delivered_at) where state = 'delivered';
create index if not exists queue_done on platform.queue (done_at) where state = 'done';
