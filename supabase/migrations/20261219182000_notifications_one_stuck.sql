-- Stuck job alert (B201): once per job and person, like notifications_one_not_taken (B22), so
-- a queue item run twice never alerts twice. Index on an existing table: its own file.
-- Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
create unique index if not exists notifications_one_stuck on messaging.notifications (job_id, user_id)
  where category = 'job_stuck';
