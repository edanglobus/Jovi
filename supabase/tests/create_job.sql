-- B10 acceptance: create job. Spec: agent-os/specs/2026-12-13-2230-create-job
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000010a0', '+15550001010', now()),
  ('00000000-0000-0000-0000-0000000010a1', '+15550001011', now()),
  ('00000000-0000-0000-0000-0000000010b0', '+15550001020', now()),
  ('00000000-0000-0000-0000-0000000010a2', '+15550001012', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000010a0', '+15550001010', 'Olive'),
  ('00000000-0000-0000-0000-0000000010a1', '+15550001011', 'Ann'),
  ('00000000-0000-0000-0000-0000000010b0', '+15550001020', 'Bob'),
  ('00000000-0000-0000-0000-0000000010a2', '+15550001012', 'Bea');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000100a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000100b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000010ad', '00000000-0000-0000-0000-00000000100a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000010ae', '00000000-0000-0000-0000-00000000100a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000010bd', '00000000-0000-0000-0000-00000000100b', 'owner', 'Owner'),
  -- Roles are per-business action lists: a booker may create jobs but see no customers or jobs.
  ('00000000-0000-0000-0000-0000000010af', '00000000-0000-0000-0000-00000000100a', 'booker', 'Booker');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000100a'::uuid, '00000000-0000-0000-0000-0000000010ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000100b', '00000000-0000-0000-0000-0000000010bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010af', 'job.create';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010a0', '00000000-0000-0000-0000-0000000010ad', null),
  ('00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010a1', '00000000-0000-0000-0000-0000000010ae', 35),
  ('00000000-0000-0000-0000-00000000100b', '00000000-0000-0000-0000-0000000010b0', '00000000-0000-0000-0000-0000000010bd', null),
  ('00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010a2', '00000000-0000-0000-0000-0000000010af', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields, deleted_at) values
  ('00000000-0000-0000-0000-0000000010e1', '00000000-0000-0000-0000-00000000100a', 'car_lockout', 'Car lockout', 'car', 30,
   '[{"key": "car_make", "label": "Car make", "type": "text", "required": true}]', null),
  ('00000000-0000-0000-0000-0000000010e2', '00000000-0000-0000-0000-00000000100a', 'old', 'Old', 'key', 30, '[]', now()),
  ('00000000-0000-0000-0000-0000000010e3', '00000000-0000-0000-0000-00000000100b', 'rekey', 'Rekey', 'key', 60, '[]', null);

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- A job for Key Pro by Olive. Only the id, phone and open-job flag change between calls.
create function pg_temp.olive_job(job uuid, phone text, allow boolean default false,
    job_type uuid default '00000000-0000-0000-0000-0000000010e1') returns jsonb
language sql as $$
  select jobs.create_job(job, '00000000-0000-0000-0000-00000000100a', phone, 'Carla',
    '1 Main St, Austin', job_type, null, true, 15000, 'google', 'Gate 42',
    '{"car_make": "Honda"}', allow)
$$;

-- Creating

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
create temp table first_job as select pg_temp.olive_job('00000000-0000-0000-0000-0000000010c1', '+15551234567') as answer;
select results_eq(
  $$select answer ->> 'outcome', answer #>> '{job,status}', answer #>> '{job,address}',
           answer #>> '{job,job_type_id}', answer #>> '{job,custom_fields,car_make}',
           answer #>> '{customer,phone}', (answer #>> '{customer,job_count}')::int
      from first_job$$,
  $$values ('created', 'new', '1 Main St, Austin', '00000000-0000-0000-0000-0000000010e1', 'Honda',
            '+15551234567', 1)$$,
  'Given an owner, when they create a job, then it is saved as new with the address, job type and custom fields, and its customer is saved by phone with a job count of 1'
);

select results_eq(
  $$select answer ->> 'outcome', answer #>> '{job,id}', (answer #>> '{customer,job_count}')::int
      from (select pg_temp.olive_job('00000000-0000-0000-0000-0000000010c1', '+15551234567') as answer) a$$,
  $$values ('existing', '00000000-0000-0000-0000-0000000010c1', 1)$$,
  'Given the same id sent again by the same business, when the job is created, then the saved job comes back as existing and the customer''s job count stays 1'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010b0');
select is(
  jobs.create_job('00000000-0000-0000-0000-0000000010c1', '00000000-0000-0000-0000-00000000100b',
    '+15550009999', null, '5 Elm St', '00000000-0000-0000-0000-0000000010e3', null, false, null,
    null, null, '{}', false),
  '{"outcome": "id_taken"}'::jsonb,
  'Given an id another business used, when a job is created with it, then the answer is id taken'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
select results_eq(
  $$values (pg_temp.olive_job('00000000-0000-0000-0000-0000000010c2', '+15550002222', false,
                              '00000000-0000-0000-0000-0000000010e3') ->> 'outcome'),
           (pg_temp.olive_job('00000000-0000-0000-0000-0000000010c3', '+15550002222', false,
                              '00000000-0000-0000-0000-0000000010e2') ->> 'outcome')$$,
  $$values ('unknown_job_type'), ('unknown_job_type')$$,
  'Given a job type of another business or a deleted one, when a job is created with it, then the answer is unknown job type'
);

create temp table open_warning as select pg_temp.olive_job('00000000-0000-0000-0000-0000000010c4', '+15551234567') as answer;
reset role;
select results_eq(
  $$select answer, (select count(*)::int from jobs.jobs where id = '00000000-0000-0000-0000-0000000010c4')
      from open_warning$$,
  $$values ('{"outcome": "open_job_exists", "open_job_ids": ["00000000-0000-0000-0000-0000000010c1"]}'::jsonb, 0)$$,
  'Given a phone with an open job, when a job is created without allowing it, then the answer is open job with that job''s id and nothing is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');

select results_eq(
  $$select answer ->> 'outcome', (answer #>> '{customer,job_count}')::int
      from (select pg_temp.olive_job('00000000-0000-0000-0000-0000000010c4', '+15551234567', true) as answer) a$$,
  $$values ('created', 2)$$,
  'Given a phone with an open job, when a job is created allowing it, then the job is saved'
);
reset role;

-- Bea may create jobs but sees no customers and no other jobs.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a2');
select results_eq(
  $$values (pg_temp.olive_job('00000000-0000-0000-0000-0000000010c1', '+15551234567')),
           (pg_temp.olive_job('00000000-0000-0000-0000-0000000010c7', '+15551234567'))$$,
  $$values ('{"outcome": "id_taken"}'::jsonb),
           ('{"outcome": "open_job_exists", "open_job_ids": []}'::jsonb)$$,
  'Given someone who creates jobs but sees no jobs, when they send another person''s job id or a busy phone, then the answer is id taken or open job with no ids'
);
select results_eq(
  $$select answer ->> 'outcome', answer -> 'customer'
      from (select pg_temp.olive_job('00000000-0000-0000-0000-0000000010c7', '+15551234567', true) as answer) a$$,
  $$values ('created', 'null'::jsonb)$$,
  'Given someone who creates jobs but sees no customers, when they create a job, then the customer comes back null'
);
reset role;

select throws_ok(
  $$insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    select '00000000-0000-0000-0000-0000000010c8', '00000000-0000-0000-0000-00000000100b', c.id,
           '00000000-0000-0000-0000-0000000010e3', '5 Elm St', '00000000-0000-0000-0000-0000000010b0'
      from customers.customers c where c.business_id = '00000000-0000-0000-0000-00000000100a' limit 1$$,
  '23503', null,
  'Given a customer of another business, when a job is saved with it, then the database rejects it'
);

-- Only B14/B16 move a job; here the database owner closes the open ones, in legal order.
update jobs.jobs set status = 'accepted' where id = '00000000-0000-0000-0000-0000000010c1';
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000010c1';
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000000010c1';
update jobs.jobs set status = 'done' where id = '00000000-0000-0000-0000-0000000010c1';
update jobs.jobs set status = 'canceled' where id in ('00000000-0000-0000-0000-0000000010c4', '00000000-0000-0000-0000-0000000010c7');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
select is(
  pg_temp.olive_job('00000000-0000-0000-0000-0000000010c5', '+15551234567') ->> 'outcome',
  'created',
  'Given a phone whose only job is done or canceled, when a job is created, then it is saved with no warning'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a1');
select throws_ok(
  $$select pg_temp.olive_job('00000000-0000-0000-0000-0000000010c6', '+15553333333')$$,
  '42501', null,
  'Given a tech, when they create a job, then the database rejects it'
);
reset role;

-- Reading job types for the custom field check

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
select results_eq(
  $$values (jobs.job_type_for_job('00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010e1') #>> '{fields,0,key}'),
           (jobs.job_type_for_job('00000000-0000-0000-0000-00000000100a', '00000000-0000-0000-0000-0000000010e3') ->> 'outcome')$$,
  $$values ('car_make'), ('not_found')$$,
  'Given an owner, when they read a job type for a new job, then they get its fields, and another business''s type is not found'
);
reset role;

-- Reading the table as a signed-in user
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000010a1', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table ann_sees as select count(*)::int as n from jobs.jobs;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000010a0', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table olive_sees as select array_agg(distinct business_id) as ids from jobs.jobs;
reset role;
select results_eq(
  $$select a.n, o.ids from ann_sees a, olive_sees o$$,
  $$values (0, array['00000000-0000-0000-0000-00000000100a'::uuid])$$,
  'Given jobs, when a tech reads the table, then they see none; the owner sees their own business''s only'
);

select results_eq(
  $$select l.actor_user_id, l.after ->> 'address', l.after ->> 'notes', l.after ->> 'custom_fields',
           l.after ->> 'status'
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.action = 'jobs.jobs.insert'
       and l.row_id = '00000000-0000-0000-0000-0000000010c1'$$,
  $$values ('00000000-0000-0000-0000-0000000010a0'::uuid, 'changed', 'changed', 'changed', 'new')$$,
  'Given the jobs table, when the audit log is read, then it keeps no address, notes or custom field value'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['jobs.create_job(uuid,uuid,text,text,text,uuid,timestamp with time zone,boolean,integer,text,text,jsonb,boolean,integer,integer)',
                       'jobs.job_type_for_job(uuid,uuid)', 'jobs.job_answer(jobs.jobs)',
                       'customers.id_for_phone(uuid,text)', 'customers.answer_by_id(uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f like 'jobs.%' and f not like 'jobs.job_answer%')),
  '{}'::text[],
  'Given the job functions, when their grants are checked, then the API role runs create job and job type read only'
);

-- Scheduled time. Spec: agent-os/specs/2026-12-15-0724-past-schedule-refused (B160). The grace is 5 minutes.
create function pg_temp.olive_job_at(job uuid, phone text, at timestamptz, who uuid default null,
    business uuid default '00000000-0000-0000-0000-00000000100a') returns jsonb
language sql as $$
  select jobs.create_job(job, business, phone, 'Carla', '1 Main St, Austin',
    '00000000-0000-0000-0000-0000000010e1', at, true, 15000, 'google', 'Gate 42',
    '{"car_make": "Honda"}', true)
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
create temp table past_job as
  select pg_temp.olive_job_at('00000000-0000-0000-0000-0000000010d1', '+15550004001', now() - interval '6 minutes') as answer;
reset role;
select results_eq(
  $$select answer, (select count(*)::int from jobs.jobs where id = '00000000-0000-0000-0000-0000000010d1') from past_job$$,
  $$values ('{"outcome": "scheduled_in_past"}'::jsonb, 0)$$,
  'Given a new job id with scheduledAt 6 minutes ago, when jobs.create_job runs, then it answers outcome scheduled_in_past and no job is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
create temp table grace_at as select now() - interval '4 minutes' as at;
create temp table grace_job as
  select pg_temp.olive_job_at('00000000-0000-0000-0000-0000000010d2', '+15550004002', (select at from grace_at)) as answer;
reset role;
select results_eq(
  $$select g.answer ->> 'outcome', (g.answer #>> '{job,scheduled_at}')::timestamptz = a.at from grace_job g, grace_at a$$,
  $$values ('created', true)$$,
  'Given a new job id with scheduledAt 4 minutes ago, when jobs.create_job runs, then the job is created with that time (inside the grace)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010a0');
select results_eq(
  $$values (pg_temp.olive_job_at('00000000-0000-0000-0000-0000000010d3', '+15550004003', now() + interval '1 day') ->> 'outcome'),
           (pg_temp.olive_job_at('00000000-0000-0000-0000-0000000010d4', '+15550004004', null) ->> 'outcome')$$,
  $$values ('created'), ('created')$$,
  'Given a new job id with scheduledAt tomorrow, or none (Now), when jobs.create_job runs, then the job is created'
);

select results_eq(
  $$select answer ->> 'outcome', answer #>> '{job,id}'
      from (select pg_temp.olive_job_at('00000000-0000-0000-0000-0000000010d2', '+15550004002', now() - interval '6 minutes') as answer) a$$,
  $$values ('existing', '00000000-0000-0000-0000-0000000010d2')$$,
  'Given a job already saved by the caller with id X, when the same id X is sent again with scheduledAt 6 minutes ago, then it answers existing with the saved job, not scheduled_in_past'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000010b0');
select is(
  pg_temp.olive_job_at('00000000-0000-0000-0000-0000000010d2', '+15550004002', now() - interval '6 minutes',
    null, '00000000-0000-0000-0000-00000000100b'),
  '{"outcome": "id_taken"}'::jsonb,
  'Given a job id saved by someone else, when it is sent with scheduledAt 6 minutes ago, then it still answers id_taken'
);
reset role;

select * from finish();
rollback;
