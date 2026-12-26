-- B764 acceptance: a taken job's planned time becomes now.
-- Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

create function pg_temp.u(short text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-000000764' || lpad(short, 3, '0'))::uuid $$;

-- Seed without triggers: jobs are written straight in their state.
set local session_replication_role = replica;
-- Olive owns Key Pro (0a), Bob owns Bob Locks (0b). Hal sees every job but changes none. Cass only adds jobs.
insert into identity.users (id, phone, name) values
  (pg_temp.u('0a0'), '+15557640010', 'Olive'), (pg_temp.u('0a1'), '+15557640011', 'Ann'),
  (pg_temp.u('0a2'), '+15557640012', 'Dan'), (pg_temp.u('0a8'), '+15557640018', 'Hal'),
  (pg_temp.u('0a9'), '+15557640019', 'Cass'), (pg_temp.u('0b0'), '+15557640020', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.u('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.u('00b'), 'Bob Locks', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.u('1a0'), pg_temp.u('00a'), 'owner', 'Owner'),
  (pg_temp.u('1a1'), pg_temp.u('00a'), 'technician', 'Technician'),
  (pg_temp.u('1a8'), pg_temp.u('00a'), 'helper', 'Helper'),
  (pg_temp.u('1a9'), pg_temp.u('00a'), 'caller', 'Caller'),
  (pg_temp.u('1b0'), pg_temp.u('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key from identity.roles r cross join identity.permissions p
   where r.id in (pg_temp.u('1a0'), pg_temp.u('1b0'))
  union all
  select pg_temp.u('00a'), pg_temp.u('1a1'), k from unnest(array['job.accept', 'job.update_status']) k
  union all
  select pg_temp.u('00a'), pg_temp.u('1a8'), 'job.view_all'
  union all
  select pg_temp.u('00a'), pg_temp.u('1a9'), 'job.create';
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.u('00a'), pg_temp.u('0a0'), pg_temp.u('1a0')),
  (pg_temp.u('00a'), pg_temp.u('0a1'), pg_temp.u('1a1')),
  (pg_temp.u('00a'), pg_temp.u('0a2'), pg_temp.u('1a1')),
  (pg_temp.u('00a'), pg_temp.u('0a8'), pg_temp.u('1a8')),
  (pg_temp.u('00a'), pg_temp.u('0a9'), pg_temp.u('1a9')),
  (pg_temp.u('00b'), pg_temp.u('0b0'), pg_temp.u('1b0'));
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('2a0'), pg_temp.u('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.u('2b0'), pg_temp.u('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, job_count) values
  (pg_temp.u('3a0'), pg_temp.u('00a'), '+15551110764', 'Kevin Brooks', 1),
  (pg_temp.u('3b0'), pg_temp.u('00b'), '+15551110764', 'Other Kevin', 1);


create function pg_temp.add_job(id text, status text, tech text, start timestamptz, n int) returns void
language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         number, duration_minutes, scheduled_at, status, status_changed_at, tech_id)
  values (pg_temp.u(id), pg_temp.u('00a'), pg_temp.u('3a0'), pg_temp.u('2a0'), '1 Main St',
          pg_temp.u('0a0'), now() - interval '3 days', n, 60, start, status, now(), pg_temp.u(tech))
$$;
-- c1 and c3 are Dan's (0a2), c2 and c5 Ann's (0a1), all later. c4 began 5 minutes ago and holds Ann's time.
select pg_temp.add_job(v.id, v.status, v.tech, now() + v.away, v.n)
  from (values
    ('0c1', 'accepted', '0a2', interval '1 day', 1001),
    ('0c2', 'accepted', '0a1', interval '2 days', 1002),
    ('0c3', 'accepted', '0a2', interval '3 days', 1003),
    ('0c4', 'accepted', '0a1', interval '-5 minutes', 1004),
    ('0c5', 'on_the_way', '0a1', interval '1 day', 1005),
    ('0c6', 'new', null, interval '1 day', 1006)
  ) v(id, status, tech, away, n);
set local session_replication_role = origin;
grant usage on schema extensions to jovi_api;

create function pg_temp.sign_in(person text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.u(person), 'role', 'authenticated')::text, true)
$$;
-- Until the function exists each test fails on its own, not the whole file.
create function pg_temp.do_now(person text, job text, tech text, overlap boolean default false,
                               business text default '00a') returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.sign_in(person);
  execute 'select jobs.do_job_now($1, $2, $3, $4)' into answer
    using pg_temp.u(business), pg_temp.u(job), pg_temp.u(tech), overlap;
  return answer;
exception
  when undefined_function then return '{"outcome": "jobs.do_job_now is missing"}';
  when insufficient_privilege then return '{"outcome": "forbidden"}';
end
$$;
create function pg_temp.away(job text) returns interval language sql as
  $$ select scheduled_at - now() from jobs.jobs where id = pg_temp.u(job) $$;
create function pg_temp.told(job text) returns text language sql as $$
  select coalesce(string_agg(right(user_id::text, 2) || ' ' || category, ', '), '')
    from messaging.notifications where job_id = pg_temp.u(job)
$$;

select is(pg_temp.do_now('0a2', '0c1', '0a2'),
  '{"outcome": "saved", "tech_notified": false}'::jsonb,
  'Given the job''s tech and an accepted job tomorrow, when they do it now, then it is saved');
select ok(pg_temp.away('0c1') between interval '-1 minute' and interval '0',
  'and it is planned for now');
select is((select status from jobs.jobs where id = pg_temp.u('0c1')), 'accepted', 'and still accepted');
select is(pg_temp.told('0c1'), '', 'and no one is told');
update jobs.jobs set scheduled_at = now() - interval '10 minutes' where id = pg_temp.u('0c1');
select is(pg_temp.do_now('0a0', '0c1', '0a2') ->> 'tech_notified', 'false',
  'Given a job whose start passed, when it is done now, then no one is told');
select is(pg_temp.away('0c1'), interval '-10 minutes', 'and nothing changes');

select is(pg_temp.do_now('0a0', '0c2', '0a1'),
  jsonb_build_object('outcome', 'tech_busy', 'busy_job_ids', jsonb_build_array(pg_temp.u('0c4'))),
  'Given the tech has another job at this time, then tech_busy with its id');
select is(pg_temp.away('0c2'), interval '2 days', 'and nothing changes');
select is(pg_temp.do_now('0a0', '0c2', '0a1', true) ->> 'tech_notified', 'true',
  'with allow_overlap it is saved, and Ann is told');
select is(pg_temp.told('0c2'), 'a1 job_changed', 'Given an owner and Ann''s job, then Ann gets one job_changed notice');

select is(pg_temp.do_now('0a1', '0c5', '0a1') ->> 'outcome', 'illegal', 'Given a job on the way, then illegal');
select is(pg_temp.do_now('0a0', '0c6', null) ->> 'outcome', 'illegal', 'Given a job with no tech, then illegal');
select is(pg_temp.do_now('0a0', '0c3', '0a1') ->> 'outcome', 'job_tech_changed',
  'Given another tech holds the job now than the one sent, then job_tech_changed');
select is(pg_temp.away('0c3'), interval '3 days', 'and nothing changes');
select is(pg_temp.do_now('0a1', '0c3', '0a2') ->> 'outcome', 'not_found',
  'Given a tech, when they ask for another tech''s job, then not_found');
select is(pg_temp.do_now('0b0', '0c3', '0a2', false, '00b') ->> 'outcome', 'not_found',
  'Given another business''s job, then not_found');
select is(pg_temp.do_now('0a8', '0c3', '0a2') ->> 'outcome', 'forbidden',
  'Given neither job.update_status nor job.create with job.view_all, then refused');
select is(pg_temp.do_now('0a9', '0c3', '0a2') ->> 'outcome', 'forbidden',
  'Given job.create without job.view_all, then refused');
select ok(has_function_privilege('jovi_api', 'jobs.do_job_now(uuid,uuid,uuid,boolean)', 'execute')
      and not has_function_privilege('authenticated', 'jobs.do_job_now(uuid,uuid,uuid,boolean)', 'execute'),
  'only the API runs it');

select * from finish();
rollback;
