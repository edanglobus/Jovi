-- B82: the API's live check before an address lookup. Spec: agent-os/specs/2026-12-15-0156-address-autocomplete
-- The API calls jobs.check_job_create as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

-- Olive owns Key Pro, Ann is its tech (job.accept only), Rex was its owner and is disabled.
-- Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000082a0', '+15550008210', now()),
  ('00000000-0000-0000-0000-0000000082a1', '+15550008211', now()),
  ('00000000-0000-0000-0000-0000000082a2', '+15550008212', now()),
  ('00000000-0000-0000-0000-0000000082b0', '+15550008220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000082a0', '+15550008210', 'Olive'),
  ('00000000-0000-0000-0000-0000000082a1', '+15550008211', 'Ann'),
  ('00000000-0000-0000-0000-0000000082a2', '+15550008212', 'Rex'),
  ('00000000-0000-0000-0000-0000000082b0', '+15550008220', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000000820a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000000820b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000082ad', '00000000-0000-0000-0000-00000000820a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000082ae', '00000000-0000-0000-0000-00000000820a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000082bd', '00000000-0000-0000-0000-00000000820b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000820a'::uuid, '00000000-0000-0000-0000-0000000082ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000820b', '00000000-0000-0000-0000-0000000082bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000820a', '00000000-0000-0000-0000-0000000082ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000820a', '00000000-0000-0000-0000-0000000082a0', '00000000-0000-0000-0000-0000000082ad', true),
  ('00000000-0000-0000-0000-00000000820a', '00000000-0000-0000-0000-0000000082a1', '00000000-0000-0000-0000-0000000082ae', true),
  ('00000000-0000-0000-0000-00000000820a', '00000000-0000-0000-0000-0000000082a2', '00000000-0000-0000-0000-0000000082ad', false),
  ('00000000-0000-0000-0000-00000000820b', '00000000-0000-0000-0000-0000000082b0', '00000000-0000-0000-0000-0000000082bd', true);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000082a0');
select lives_ok(
  $$ select jobs.check_job_create('00000000-0000-0000-0000-00000000820a') $$,
  'Given an owner of business A, when the API checks job.create live, then it passes'
);
select throws_ok(
  $$ select jobs.check_job_create('00000000-0000-0000-0000-00000000820b') $$,
  '42501', null,
  'Given an owner of business A, when the API checks job.create in business B, then it is 42501'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000082a1');
select throws_ok(
  $$ select jobs.check_job_create('00000000-0000-0000-0000-00000000820a') $$,
  '42501', null,
  'Given a tech without job.create, when the API checks it live, then it is 42501'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000082a2');
select throws_ok(
  $$ select jobs.check_job_create('00000000-0000-0000-0000-00000000820a') $$,
  '42501', null,
  'Given a disabled owner whose token still says job.create, when the API checks it live, then it is 42501'
);
reset role;

select * from finish();
rollback;
