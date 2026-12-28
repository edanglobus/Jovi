-- Index for 20270103020000_offer_money_and_undo (B898), in its own file (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-28-1400-servlex-look
set local lock_timeout = '5s';

create index if not exists jobs_done_by_type on jobs.jobs (business_id, job_type_id, closed_at desc)
  where status = 'done' and deleted_at is null;
