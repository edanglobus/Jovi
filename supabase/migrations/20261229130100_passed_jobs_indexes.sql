-- Indexes for 20261229130000_passed_jobs (B661), in their own file (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md)
set local lock_timeout = '5s';

create unique index if not exists job_links_pass_code_hash_key on dispatch.job_links (pass_code_hash);
-- One person per linked business: a second phone of the sender is refused, not merged.
create unique index if not exists outside_techs_live_partner on identity.outside_techs (business_id, partner_business_id)
  where deleted_at is null;
create index if not exists outside_techs_partner on identity.outside_techs (partner_business_id);
