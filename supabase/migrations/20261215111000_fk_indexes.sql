-- B176: the indexes the schema rules ask for (supabase/tests/schema_rules.sql): each table with
-- business_id has an index that starts with it, and each foreign key has an index on its columns.
-- Spec: agent-os/specs/2026-12-15-1110-db-ci-check
-- Indexes only, in their own file. Not `concurrently`: `supabase db push` runs each file as one
-- implicit transaction, where Postgres refuses it. Tables are pilot size, so the short write lock
-- is fine (standards/database/migrations.md). No index is dropped: some old ones become
-- redundant, dropping them is a later contract step.
-- No `if not exists`: every name here is new, so a clash must stop the migration, not skip an
-- index the rules need.

-- identity
create index role_permissions_permission_key on identity.role_permissions (permission_key);
create index memberships_business_role on identity.memberships (business_id, role_id);
create index invites_business on identity.invites (business_id);
create index invites_invited_by on identity.invites (invited_by);
create index invites_used_by on identity.invites (used_by);

-- jobs
create index jobs_business_customer on jobs.jobs (business_id, customer_id);
create index jobs_business_job_type on jobs.jobs (business_id, job_type_id);
create index jobs_tech on jobs.jobs (tech_id);
create index jobs_created_by on jobs.jobs (created_by);
create index jobs_closed_by on jobs.jobs (closed_by);
create index job_events_user on jobs.job_events (user_id);
-- B141's saved_filters_user is (business_id, user_id); the user_id foreign key needs its own.
create index saved_filters_user_only on jobs.saved_filters (user_id);

-- dispatch
create index job_offers_business_job on dispatch.job_offers (business_id, job_id);
create index job_offers_tech on dispatch.job_offers (tech_id);
create index job_offers_sent_by on dispatch.job_offers (sent_by);
create index availability_tech on dispatch.availability (tech_id);

-- ledger
create index entries_business_job on ledger.entries (business_id, job_id);
create index entries_tech on ledger.entries (tech_id);
create index entries_created_by on ledger.entries (created_by);
create index settlements_tech on ledger.settlements (tech_id);
create index settlements_closed_by on ledger.settlements (closed_by);
create index settlement_entries_business_entry on ledger.settlement_entries (business_id, entry_id);
create index settlement_entries_business_settlement
  on ledger.settlement_entries (business_id, settlement_id);
-- B69's table: its (business_id, job_id) index is partial on open asks, and its answered entry
-- index on `answered_entry_id is not null`; the rule counts only `deleted_at is null`, so plain ones.
create index fix_requests_business_job on ledger.fix_requests (business_id, job_id);
create index fix_requests_answered_entry_all on ledger.fix_requests (answered_entry_id);

-- messaging
create index notifications_business_job on messaging.notifications (business_id, job_id);
create index settings_user on messaging.settings (user_id);
create index quiet_hours_user on messaging.quiet_hours (user_id);

-- platform
create index idempotency_keys_user on platform.idempotency_keys (user_id);
