-- B622: a pack's own "Other" asks what the job is, also in a business made before.
-- Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes. The migration itself runs again over older rows.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000220a', 'Key Pro', 'America/New_York', 40);
insert into jobs.job_types (business_id, key, name, icon, duration_minutes, fields, sort, trade_pack,
                            deleted_at) values
  ('00000000-0000-0000-0000-00000000220a', 'other', 'Pack', 'key', 60, '[]', 0, 'locksmith', null),
  ('00000000-0000-0000-0000-00000000220a', 'other', 'Archived', 'key', 60, '[]', 1, 'locksmith', now()),
  ('00000000-0000-0000-0000-00000000220a', 'rekey', 'Another type', 'key', 60, '[]', 2, 'locksmith', null),
  ('00000000-0000-0000-0000-00000000220a', 'mine', 'Made by the owner', 'key', 60, '[]', 3, null, null);

\ir ../migrations/20261225170000_other_asks_what.sql

select results_eq(
  $$ select name, fields #>> '{0,key}' from jobs.job_types
      where business_id = '00000000-0000-0000-0000-00000000220a' order by sort $$,
  $$ values ('Pack', 'what'), ('Archived', null), ('Another type', null),
            ('Made by the owner', null) $$,
  'only the live Other of a pack asks what the job is');

select * from finish();
rollback;
