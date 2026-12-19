-- B24: indexes for the job list (F10), in their own file (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-14-2130-search-filters
-- Not `concurrently`: `supabase db push` runs each file as one implicit transaction, where
-- Postgres refuses it. jobs.jobs is pilot size, so the short write lock is fine.

-- No trigram indexes yet: today's plan starts from the business's jobs and filters text on
-- them. Add pg_trgm and GIN indexes with the query that uses them (shape.md).
-- A tech's own list, and a customer's history (B25), newest first.
create index if not exists jobs_business_tech_start
  on jobs.jobs (business_id, tech_id, jobs.job_start(scheduled_at, created_at) desc)
  where deleted_at is null;
create index if not exists jobs_customer_start
  on jobs.jobs (customer_id, jobs.job_start(scheduled_at, created_at) desc)
  where deleted_at is null;
