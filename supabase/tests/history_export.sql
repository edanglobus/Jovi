-- B27: the export's doors in the database: analytics.business_time_zone and audit.record_export
-- for jovi_api. Spec: agent-os/specs/2026-12-15-0200-history-export
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Olive owns Key Pro, Bob owns Bob Locks, Eve was a tech of Key Pro and is disabled.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000027a0', '+15550002710', now()),
  ('00000000-0000-0000-0000-0000000027a4', '+15550002714', now()),
  ('00000000-0000-0000-0000-0000000027b0', '+15550002720', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000027a0', '+15550002710', 'Olive'),
  ('00000000-0000-0000-0000-0000000027a4', '+15550002714', 'Eve'),
  ('00000000-0000-0000-0000-0000000027b0', '+15550002720', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000270a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000270b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000027ad', '00000000-0000-0000-0000-00000000270a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000027ae', '00000000-0000-0000-0000-00000000270a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000027bd', '00000000-0000-0000-0000-00000000270b', 'owner', 'Owner');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000270a', '00000000-0000-0000-0000-0000000027a0', '00000000-0000-0000-0000-0000000027ad', true),
  ('00000000-0000-0000-0000-00000000270a', '00000000-0000-0000-0000-0000000027a4', '00000000-0000-0000-0000-0000000027ae', false),
  ('00000000-0000-0000-0000-00000000270b', '00000000-0000-0000-0000-0000000027b0', '00000000-0000-0000-0000-0000000027bd', true);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid, role_name text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute format('set local role %I', role_name);
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000027a0', 'jovi_api');
select is(analytics.business_time_zone('00000000-0000-0000-0000-00000000270a'), 'America/New_York',
  'a member reads the time zone of their business');
select is(analytics.business_time_zone('00000000-0000-0000-0000-00000000270b'), null,
  'a member of business A gets null for business B');
select is(analytics.business_time_zone(null), null, 'a null business reads nothing');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000027a4', 'jovi_api');
select is(analytics.business_time_zone('00000000-0000-0000-0000-00000000270a'), null,
  'a disabled member gets null');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000027a0', 'authenticated');
select throws_ok(
  $$ select analytics.business_time_zone('00000000-0000-0000-0000-00000000270a') $$,
  '42501', null, 'the app may not call it');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000027a0', 'jovi_api');
select lives_ok(
  $$ select audit.record_export('00000000-0000-0000-0000-00000000270a', 3) $$,
  'the API records an export for a member');
select throws_ok(
  $$ select audit.record_export('00000000-0000-0000-0000-00000000270b', 3) $$,
  '42501', null, 'a non-member may not record an export for another business');
select throws_ok(
  $$ select audit.record_export('00000000-0000-0000-0000-00000000270a', -1) $$,
  '22023', null, 'the count is never negative');
select throws_ok(
  $$ select audit.record('00000000-0000-0000-0000-00000000270a', '00000000-0000-0000-0000-0000000027a0',
       'export.run', 'jobs.jobs', gen_random_uuid(), null, '{"jobs": 3}', null) $$,
  '42501', null, 'the API may not call raw audit.record');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000027a4', 'jovi_api');
select throws_ok(
  $$ select audit.record_export('00000000-0000-0000-0000-00000000270a', 1) $$,
  '42501', null, 'a disabled member may not record an export');

reset role;
select results_eq(
  $$ select actor_user_id, action, table_name, after from audit.log
      where business_id in ('00000000-0000-0000-0000-00000000270a', '00000000-0000-0000-0000-00000000270b')
        and action = 'export.run' $$,
  $$ values ('00000000-0000-0000-0000-0000000027a0'::uuid, 'export.run', 'jobs.jobs',
             '{"jobs": "changed"}'::jsonb) $$,
  'one entry, the caller as actor, and no value kept');

select * from finish();
rollback;
