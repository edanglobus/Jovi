-- B12: the job types list the New job screen reads. Spec: agent-os/specs/2026-12-14-1150-create-job-screen
-- The API calls jobs.list_job_types as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000012a0', '+15550001210', now()),
  ('00000000-0000-0000-0000-0000000012a1', '+15550001211', now()),
  ('00000000-0000-0000-0000-0000000012b0', '+15550001220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000012a0', '+15550001210', 'Olive'),
  ('00000000-0000-0000-0000-0000000012a1', '+15550001211', 'Ann'),
  ('00000000-0000-0000-0000-0000000012b0', '+15550001220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000120a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000120b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000012ad', '00000000-0000-0000-0000-00000000120a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000012ae', '00000000-0000-0000-0000-00000000120a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000012bd', '00000000-0000-0000-0000-00000000120b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000120a'::uuid, '00000000-0000-0000-0000-0000000012ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000120b', '00000000-0000-0000-0000-0000000012bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000120a', '00000000-0000-0000-0000-0000000012ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000120a', '00000000-0000-0000-0000-0000000012a0', '00000000-0000-0000-0000-0000000012ad', null),
  ('00000000-0000-0000-0000-00000000120a', '00000000-0000-0000-0000-0000000012a1', '00000000-0000-0000-0000-0000000012ae', 35),
  ('00000000-0000-0000-0000-00000000120b', '00000000-0000-0000-0000-0000000012b0', '00000000-0000-0000-0000-0000000012bd', null);
-- Sort puts Car lockout first although House lockout was added first; Old is deleted.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, price_min_cents,
                            price_max_cents, fields, sort, deleted_at) values
  ('00000000-0000-0000-0000-0000000012e1', '00000000-0000-0000-0000-00000000120a', 'house_lockout', 'House lockout', 'home', 30,
   9500, 18500, '[]', 1, null),
  ('00000000-0000-0000-0000-0000000012e2', '00000000-0000-0000-0000-00000000120a', 'car_lockout', 'Car lockout', 'car', 30,
   null, null, '[{"key": "vehicle_make", "label": "Vehicle make", "type": "text", "required": true}]', 0, null),
  ('00000000-0000-0000-0000-0000000012e3', '00000000-0000-0000-0000-00000000120a', 'old', 'Old', 'key', 30,
   null, null, '[]', 2, now()),
  ('00000000-0000-0000-0000-0000000012e4', '00000000-0000-0000-0000-00000000120b', 'rekey', 'Rekey', 'key', 60,
   null, null, '[]', 0, null);

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000012a0');
create temp table olive_list as
  select jobs.list_job_types('00000000-0000-0000-0000-00000000120a') as answer;
reset role;

select results_eq(
  $$select t ->> 'key' from olive_list, jsonb_array_elements(answer) with ordinality as e(t, ord) order by ord$$,
  $$values ('car_lockout'), ('house_lockout')$$,
  'Given a member, when they list job types, then they get the live ones in pack order, deleted ones left out'
);

select results_eq(
  $$select t ->> 'id', t ->> 'name', t ->> 'icon', (t ->> 'duration_minutes')::int,
           (t ->> 'price_min_cents')::int, (t ->> 'price_max_cents')::int, t -> 'fields'
      from olive_list, jsonb_array_elements(answer) t where t ->> 'key' = 'house_lockout'$$,
  $$values ('00000000-0000-0000-0000-0000000012e1', 'House lockout', 'home', 30, 9500, 18500, '[]'::jsonb)$$,
  'Given a job type, when it is listed, then it carries its id, name, icon, duration, price range and fields'
);

select is(
  (select t -> 'fields' -> 0 ->> 'key' from olive_list, jsonb_array_elements(answer) t
    where t ->> 'key' = 'car_lockout'),
  'vehicle_make',
  'Given a job type with custom fields, when it is listed, then its fields come with it'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000012a1');
select is(
  jsonb_array_length(jobs.list_job_types('00000000-0000-0000-0000-00000000120a')),
  2,
  'Given a tech of the business, when they list job types, then they get them too (offers show job types)'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000012b0');
select throws_ok(
  $$select jobs.list_job_types('00000000-0000-0000-0000-00000000120a')$$,
  '42501', null,
  'Given someone not in the business, when they list its job types, then they are refused'
);
reset role;

select ok(
  not has_function_privilege('authenticated', 'jobs.list_job_types(uuid)', 'execute'),
  'Given the app''s own role, when it calls list_job_types, then it may not: only the API may'
);

select * from finish();
rollback;
