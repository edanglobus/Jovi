-- B284: a person erased in a business may join it again and be erased again, so the business
-- lists them once per erase. Own file: the new key builds an index on an existing table
-- (migrations.md). No row changes; the append-only triggers stay (a key change is not a row
-- change). Still starts with business_id (schema_rules.sql).
-- Spec: agent-os/specs/2026-12-19-0937-rejoin-after-erase
alter table identity.erased_members
  drop constraint erased_members_pkey,
  add primary key (business_id, user_id, erased_at);
