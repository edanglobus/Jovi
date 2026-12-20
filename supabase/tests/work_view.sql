-- B15 acceptance: the tech reads their own active job. Spec: agent-os/specs/2026-12-14-1520-tech-job-screens
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (disabled) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000030a0', '+15550003010', now()),
  ('00000000-0000-0000-0000-0000000030a1', '+15550003011', now()),
  ('00000000-0000-0000-0000-0000000030a3', '+15550003013', now()),
  ('00000000-0000-0000-0000-0000000030a4', '+15550003014', now()),
  ('00000000-0000-0000-0000-0000000030b0', '+15550003020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000030a0', '+15550003010', 'Olive'),
  ('00000000-0000-0000-0000-0000000030a1', '+15550003011', 'Ann'),
  ('00000000-0000-0000-0000-0000000030a3', '+15550003013', 'Dan'),
  ('00000000-0000-0000-0000-0000000030a4', '+15550003014', 'Eve'),
  ('00000000-0000-0000-0000-0000000030b0', '+15550003020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000300a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000300b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000030ad', '00000000-0000-0000-0000-00000000300a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000030ae', '00000000-0000-0000-0000-00000000300a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000030bd', '00000000-0000-0000-0000-00000000300b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000300a'::uuid, '00000000-0000-0000-0000-0000000030ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a0', '00000000-0000-0000-0000-0000000030ad', true),
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a1', '00000000-0000-0000-0000-0000000030ae', true),
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a3', '00000000-0000-0000-0000-0000000030ae', true),
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a4', '00000000-0000-0000-0000-0000000030ae', false),
  ('00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030b0', '00000000-0000-0000-0000-0000000030bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000030e1', '00000000-0000-0000-0000-00000000300a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000030e3', '00000000-0000-0000-0000-00000000300b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-00000000300a', '+15551113333', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000030f3', '00000000-0000-0000-0000-00000000300b', '+15553335555', null, null, 1);
-- Jobs c1-c6 in Key Pro, c9 in Bob Locks. All start new.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, urgent, created_by)
  select ('00000000-0000-0000-0000-0000000030c' || n)::uuid, '00000000-0000-0000-0000-00000000300a',
         '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1',
         '1 Main St, Austin', 'Gate 42', '{"car_make": "Honda"}', true, '00000000-0000-0000-0000-0000000030a0'
    from generate_series(1, 6) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000030c9', '00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030f3',
   '00000000-0000-0000-0000-0000000030e3', '9 Elm St', '00000000-0000-0000-0000-0000000030b0');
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

-- Vic holds a custom role that sees every job but can't move statuses.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000030a5', '+15550003015', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000030a5', '+15550003015', 'Vic');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000030af', '00000000-0000-0000-0000-00000000300a', 'viewer', 'Viewer');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030af', 'job.view_all');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a5', '00000000-0000-0000-0000-0000000030af', true);

-- c1 Ann accepted through an offer. c2 was assigned to Ann (no offer) and is on the way. c3 Ann
-- arrived. c4 is Dan's. c5 Ann took, then the customer canceled. c6 was Eve's before she was
-- disabled. c9 is Bob's.
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c1', '00000000-0000-0000-0000-0000000030a1', '00000000-0000-0000-0000-0000000030a0', 'accepted', now());
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000030a1'
 where id in ('00000000-0000-0000-0000-0000000030c1', '00000000-0000-0000-0000-0000000030c2',
              '00000000-0000-0000-0000-0000000030c3', '00000000-0000-0000-0000-0000000030c5');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000030a3'
 where id = '00000000-0000-0000-0000-0000000030c4';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000030a4'
 where id = '00000000-0000-0000-0000-0000000030c6';
update jobs.jobs set status = 'on_the_way'
 where id in ('00000000-0000-0000-0000-0000000030c2', '00000000-0000-0000-0000-0000000030c3');
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000000030c3';
update jobs.jobs set status = 'canceled', cancel_reason = 'Customer left', closed_at = now(),
       closed_by = '00000000-0000-0000-0000-0000000030a1'
 where id = '00000000-0000-0000-0000-0000000030c5';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000030b0'
 where id = '00000000-0000-0000-0000-0000000030c9';

-- c7 Ann finished (done). c8 is Ann's, accepted, then deleted. c10 is Ann's for a customer
-- whose record was erased.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000000030f9', '00000000-0000-0000-0000-00000000300a', '+15551119999', 'Gone', null, 1, now());
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000030c7', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1',
   '00000000-0000-0000-0000-0000000030e1', '7 Oak St', '00000000-0000-0000-0000-0000000030a0'),
  ('00000000-0000-0000-0000-0000000030c8', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f1',
   '00000000-0000-0000-0000-0000000030e1', '8 Oak St', '00000000-0000-0000-0000-0000000030a0'),
  ('00000000-0000-0000-0000-0000000030d0', '00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030f9',
   '00000000-0000-0000-0000-0000000030e1', '10 Oak St', '00000000-0000-0000-0000-0000000030a0');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000030a1'
 where id in ('00000000-0000-0000-0000-0000000030c7', '00000000-0000-0000-0000-0000000030c8',
              '00000000-0000-0000-0000-0000000030d0');
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000030c7';
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000000030c7';
update jobs.jobs set status = 'done', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000000030a1'
 where id = '00000000-0000-0000-0000-0000000030c7';
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000030c8';

-- The tech's own active job

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select results_eq(
  $$select w ->> 'outcome', w -> 'job' ->> 'id', w -> 'job' ->> 'status', w -> 'job' ->> 'address',
           w -> 'job_type' ->> 'name', w -> 'job_type' ->> 'icon',
           w -> 'customer' ->> 'name', w -> 'customer' ->> 'phone'
      from jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c1') w$$,
  $$values ('found', '00000000-0000-0000-0000-0000000030c1', 'accepted', '1 Main St, Austin',
            'Car lockout', 'car', 'Carla', '+15551113333')$$,
  'Given Ann accepted an offer, when she reads the job she works, then she gets the job, its job type and who to call'
);
select is(
  (select array_agg(k order by k) from jsonb_object_keys(
     jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c1') -> 'customer') k),
  -- B133 added email: null unless the caller created the job (work_view_email.sql).
  array['email', 'name', 'phone'],
  'Given the work view, when its customer is read, then it holds only name, phone and email'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c2') -> 'job' ->> 'status',
  'on_the_way',
  'Given a job assigned to Ann with no offer, when she reads it, then she gets it'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c3') -> 'job' ->> 'status',
  'arrived',
  'Given Ann arrived, when she reads the job, then she gets it'
);

-- Not hers, not active, not in the business

select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c4'),
  '{"outcome": "not_found"}'::jsonb,
  'Given Dan''s job, when Ann reads it, then the answer is not found'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c5'),
  '{"outcome": "not_found"}'::jsonb,
  'Given Ann''s job closed as customer canceled, when she reads it, then the answer is not found'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c9'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a job of another business asked under Ann''s business, when she reads it, then the answer is not found'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c7'),
  '{"outcome": "not_found"}'::jsonb,
  'Given Ann''s job is done, when she reads it, then the answer is not found'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c8'),
  '{"outcome": "not_found"}'::jsonb,
  'Given Ann''s job was deleted, when she reads it, then the answer is not found'
);
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030d0'),
  '{"outcome": "not_found"}'::jsonb,
  'Given the customer''s record was erased, when Ann reads her job, then the answer is not found, not a broken answer'
);
select ok(
  pg_temp.fails_with($$select jobs.work_view('00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030c9')$$, '42501'),
  'Given Ann is not in Bob Locks, when she reads its job, then the database refuses'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a4');
select ok(
  pg_temp.fails_with($$select jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c6')$$, '42501'),
  'Given Eve was disabled, when she reads the job she held, then the database refuses'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a5');
select ok(
  pg_temp.fails_with($$select jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c1')$$, '42501'),
  'Given Vic sees every job but can''t move statuses, when they read a work view, then the database refuses'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a0');
select is(
  jobs.work_view('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030c1'),
  '{"outcome": "not_found"}'::jsonb,
  'Given the owner, when they read a job Ann works, then the answer is not found (the work view is the tech''s own)'
);

reset role;
select * from finish();
rollback;
