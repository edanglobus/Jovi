-- Index for 20261231090000_import_jobs (B855), in its own file (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
set local lock_timeout = '5s';

create index if not exists jobs_business_import on jobs.jobs (business_id, import_id);
