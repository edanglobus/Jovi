-- B24: indexes for the job list (F10), in their own file (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-14-2130-search-filters
-- Not `concurrently`: `supabase db push` runs each file as one implicit transaction, where
-- Postgres refuses it. jobs.jobs is pilot size, so the short write lock is fine.

create extension if not exists pg_trgm with schema extensions;

-- Text search on the job's own address and notes. Not used by today's plan (it starts from the
-- business and filters); kept for when search starts from trigram matches (shape.md).
create index if not exists jobs_address_trgm on jobs.jobs using gin (address extensions.gin_trgm_ops)
  where deleted_at is null;
create index if not exists jobs_notes_trgm on jobs.jobs using gin (notes extensions.gin_trgm_ops)
  where deleted_at is null;
-- A tech's own list, and a customer's history (B25), newest first.
create index if not exists jobs_business_tech_start
  on jobs.jobs (business_id, tech_id, jobs.job_start(scheduled_at, created_at) desc)
  where deleted_at is null;
create index if not exists jobs_customer_start
  on jobs.jobs (customer_id, jobs.job_start(scheduled_at, created_at) desc)
  where deleted_at is null;
