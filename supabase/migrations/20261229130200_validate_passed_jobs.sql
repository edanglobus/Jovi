-- Validates the constraints 20261229130000_passed_jobs added not valid (B661), in its own file so the
-- scan never holds the add's lock (standards/database/migrations.md).
-- Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md)
alter table customers.customers validate constraint customers_passed_no_email;
alter table identity.outside_techs validate constraint outside_techs_partner_fkey;
alter table identity.outside_techs validate constraint outside_techs_partner_other;
alter table dispatch.job_links validate constraint job_links_pass_code_hash_check;
alter table dispatch.job_links validate constraint job_links_pass_code_ends;
