-- The notice of a job a tech added (B435): once per job and person, like notifications_one_stuck, so
-- a queue item run twice never tells twice. Index on an existing table: its own file.
-- Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
create unique index if not exists notifications_one_added on messaging.notifications (job_id, user_id)
  where category = 'job_added';
