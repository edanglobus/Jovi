-- B270 acceptance: jobs.job_id_state(business, job) answers free, here or taken before the API pays
-- for a place, and only to someone with job.create in that business.
-- Spec: agent-os/specs/2026-12-19-0615-picked-places-hardening (Job id state, Permissions)
-- Every call goes through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech; Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000027000a0', '+15552700010', now()),
  ('00000000-0000-0000-0000-0000027000a1', '+15552700011', now()),
  ('00000000-0000-0000-0000-0000027000b0', '+15552700020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000027000a0', '+15552700010', 'Olive'),
  ('00000000-0000-0000-0000-0000027000a1', '+15552700011', 'Ann'),
  ('00000000-0000-0000-0000-0000027000b0', '+15552700020', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000270000a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000270000b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000027000ad', '00000000-0000-0000-0000-00000270000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000027000ae', '00000000-0000-0000-0000-00000270000a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000027000bd', '00000000-0000-0000-0000-00000270000b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000270000a'::uuid, '00000000-0000-0000-0000-0000027000ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000270000b', '00000000-0000-0000-0000-0000027000bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000270000a', '00000000-0000-0000-0000-0000027000ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000270000a', '00000000-0000-0000-0000-0000027000a0', '00000000-0000-0000-0000-0000027000ad', true),
  ('00000000-0000-0000-0000-00000270000a', '00000000-0000-0000-0000-0000027000a1', '00000000-0000-0000-0000-0000027000ae', true),
  ('00000000-0000-0000-0000-00000270000b', '00000000-0000-0000-0000-0000027000b0', '00000000-0000-0000-0000-0000027000bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000027000e1', '00000000-0000-0000-0000-00000270000a', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000027000c1', '00000000-0000-0000-0000-00000270000a', '+15552700050', 'Cara', '1 Main St', 2);
-- Key Pro: one live job (...0f1) and one soft deleted job (...0f2).
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000027000f1', '00000000-0000-0000-0000-00000270000a', '00000000-0000-0000-0000-0000027000c1',
   '00000000-0000-0000-0000-0000027000e1', '1 Main St', '00000000-0000-0000-0000-0000027000a0'),
  ('00000000-0000-0000-0000-0000027000f2', '00000000-0000-0000-0000-00000270000a', '00000000-0000-0000-0000-0000027000c1',
   '00000000-0000-0000-0000-0000027000e1', '1 Main St', '00000000-0000-0000-0000-0000027000a0');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000027000f2';

grant usage on schema extensions to jovi_api;

-- Asks jobs.job_id_state as the API for one caller, like the API's transaction does. A failure
-- answers its sqlstate and rolls back only itself.
create function pg_temp.state(person uuid, business uuid, job uuid) returns text
language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute format('select jobs.job_id_state(%L, %L)', business, job) into answer;
  exception when others then
    answer := sqlstate;
  end;
  reset role;
  return answer;
end
$$;

-- Job id state -------------------------------------------------------------------------------------

select is(
  pg_temp.state('00000000-0000-0000-0000-0000027000a0', '00000000-0000-0000-0000-00000270000a',
                '00000000-0000-0000-0000-0000027000ff'),
  'free',
  'Given no job has that id, when business A''s owner calls `jobs.job_id_state`, then the answer is `free`'
);

select is(
  pg_temp.state('00000000-0000-0000-0000-0000027000a0', '00000000-0000-0000-0000-00000270000a',
                '00000000-0000-0000-0000-0000027000f1'),
  'here',
  'Given a live job of business A, when business A''s owner calls `jobs.job_id_state` with its id, then the answer is `here`'
);

select is(
  pg_temp.state('00000000-0000-0000-0000-0000027000a0', '00000000-0000-0000-0000-00000270000a',
                '00000000-0000-0000-0000-0000027000f2'),
  'taken',
  'Given a soft deleted job of business A, when business A''s owner calls `jobs.job_id_state` with its id, then the answer is `taken`'
);

select is(
  pg_temp.state('00000000-0000-0000-0000-0000027000b0', '00000000-0000-0000-0000-00000270000b',
                '00000000-0000-0000-0000-0000027000f1'),
  'taken',
  'Given a live job of business A, when business B''s owner calls `jobs.job_id_state` for business B with its id, then the answer is `taken`, never `here`'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  pg_temp.state('00000000-0000-0000-0000-0000027000a1', '00000000-0000-0000-0000-00000270000a',
                '00000000-0000-0000-0000-0000027000f1'),
  '42501',
  'Given a tech of business A (no `job.create`), when they call `jobs.job_id_state`, then it is refused with 42501'
);

select is(
  pg_temp.state('00000000-0000-0000-0000-0000027000b0', '00000000-0000-0000-0000-00000270000a',
                '00000000-0000-0000-0000-0000027000f1'),
  '42501',
  'Given business B''s owner, when they call `jobs.job_id_state` for business A, then it is refused with 42501'
);

select * from finish();
rollback;
