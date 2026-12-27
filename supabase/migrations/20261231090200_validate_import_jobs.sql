-- Validates what 20261231090000_import_jobs added not valid (B855), in its own file so the scan never
-- holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
alter table jobs.jobs validate constraint jobs_import_fkey;
alter table jobs.jobs validate constraint jobs_import_columns;
alter table jobs.jobs validate constraint jobs_imported_names;
alter table jobs.jobs validate constraint jobs_done_money;
alter table analytics.monthly_stats validate constraint monthly_stats_share_unknown;
