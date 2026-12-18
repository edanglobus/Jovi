-- B157 acceptance: the owner's job detail (contact and timeline). Spec: agent-os/specs/2026-12-18-2000-web-job-detail
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech; Vic sees every
-- job but no customer. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', now()),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', now()),
  ('00000000-0000-0000-0000-0000000040a5', '+15550004015', now()),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', 'Olive'),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', 'Ann'),
  ('00000000-0000-0000-0000-0000000040a5', '+15550004015', 'Vic'),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000400a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000400b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000040ad', '00000000-0000-0000-0000-00000000400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000040ae', '00000000-0000-0000-0000-00000000400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000040af', '00000000-0000-0000-0000-00000000400a', 'viewer', 'Viewer'),
  ('00000000-0000-0000-0000-0000000040bd', '00000000-0000-0000-0000-00000000400b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000400a'::uuid, '00000000-0000-0000-0000-0000000040ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040af', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a0', '00000000-0000-0000-0000-0000000040ad', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a5', '00000000-0000-0000-0000-0000000040af', true),
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040b0', '00000000-0000-0000-0000-0000000040bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000040e1', '00000000-0000-0000-0000-00000000400a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000040e3', '00000000-0000-0000-0000-00000000400b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-00000000400a', '+15551114444', 'Carla', '1 Main St', 2),
  ('00000000-0000-0000-0000-0000000040f3', '00000000-0000-0000-0000-00000000400b', '+15553336666', null, null, 1);

-- Each change is made as a person, so the events hold who made it.
create function pg_temp.as_person(person uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', person)::text, true)
$$;

-- c1: Olive creates it (source Google) and offers it, Ann accepts and goes on the way with a
-- GPS point. c2 is deleted. c9 is Bob's.
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, lead_source, created_by) values
  ('00000000-0000-0000-0000-0000000040c1', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '1 Main St, Austin', 'Gate 42', 'google', '00000000-0000-0000-0000-0000000040a0'),
  ('00000000-0000-0000-0000-0000000040c2', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '2 Main St', null, null, '00000000-0000-0000-0000-0000000040a0');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000040c1';
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a1');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040a1'
 where id = '00000000-0000-0000-0000-0000000040c1';
select set_config('jobs.event_point', '{"lat": 30.27, "lng": -97.74, "accuracy_m": 12}', true);
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000040c1';
select set_config('jobs.event_point', '', true);
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000040c2';
-- c3 is for a customer whose record was erased.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000000040f9', '00000000-0000-0000-0000-00000000400a', '+15551119998', 'Gone', null, 1, now());
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000040c3', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f9',
   '00000000-0000-0000-0000-0000000040e1', '3 Main St', '00000000-0000-0000-0000-0000000040a0');
select pg_temp.as_person('00000000-0000-0000-0000-0000000040b0');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000040c9', '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040f3',
   '00000000-0000-0000-0000-0000000040e3', '9 Elm St', '00000000-0000-0000-0000-0000000040b0');
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- The owner reads the job

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select results_eq(
  $$select d ->> 'outcome', d -> 'job' ->> 'status', d -> 'job' ->> 'lead_source',
           d -> 'job' -> 'job_type' ->> 'name', d -> 'job' ->> 'tech_name',
           d -> 'job' -> 'customer' ->> 'name', d -> 'job' -> 'customer' ->> 'phone',
           d -> 'job' -> 'customer' ->> 'address', d -> 'job' -> 'customer' ->> 'notes'
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') d$$,
  $$values ('found', 'on_the_way', 'google', 'Rekey', 'Ann', 'Carla', '+15551114444',
            '1 Main St, Austin', 'Gate 42')$$,
  'Given an owner with job.view_all and customer.view, when they read a job, then they get its job type, tech and customer contact'
);
select results_eq(
  $$select e ->> 'from_status', e ->> 'to_status', e ->> 'by_name'
      from jsonb_array_elements(
        jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')
          -> 'job' -> 'timeline') e$$,
  $$values (null, 'new', 'Olive'), ('new', 'offered', 'Olive'), ('offered', 'accepted', 'Ann'),
           ('accepted', 'on_the_way', 'Ann')$$,
  'Given a job that was created, offered and accepted, when the owner reads it, then the timeline lists the changes oldest first with who made each'
);
select ok(
  (select bool_and((e ->> 'at')::timestamptz is not null)
     from jsonb_array_elements(
       jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')
         -> 'job' -> 'timeline') e),
  'Given the timeline, when it is read, then each change has its time'
);
select is(
  (select array_agg(distinct k order by k)
     from jsonb_array_elements(
       jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')
         -> 'job' -> 'timeline') e, jsonb_object_keys(e) k),
  array['at', 'by_name', 'from_status', 'to_status'],
  'Given a move with a GPS point, when the timeline is read, then no point is in the answer'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c3') -> 'job' -> 'customer',
  'null'::jsonb,
  'Given the customer''s record was erased, when the owner reads the job, then customer is null (no address or notes either)'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c2'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a deleted job, when it is read, then not_found'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c9'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a job of business B, when an owner of A asks with business A, then not_found'
);
select ok(
  pg_temp.fails_with($$select jobs.job_detail('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040c9')$$, '42501'),
  'Given Olive is not in Bob Locks, when she reads its job, then the database refuses'
);

-- Without customer.view, or without job.view_all

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a5');
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') -> 'job' -> 'customer',
  'null'::jsonb,
  'Given someone with job.view_all but no customer.view, when they read a job, then customer is null'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select ok(
  pg_temp.fails_with($$select jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')$$, '42501'),
  'Given a tech without job.view_all, when they call it, then it is refused'
);

reset role;
select * from finish();
rollback;
