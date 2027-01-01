-- B993: what a job_changed notice is about. Spec: agent-os/specs/2027-01-01-2030-qa-new-look
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000099300' || s)::uuid
$$;
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'jovi_api', true);
  perform set_config('request.jwt.claims',
                     json_build_object('sub', person, 'role', 'authenticated')::text, true);
end $$;

-- Olive owns Key Pro; Ann Lee and Dan are its techs. d3 is new. d1 is Dan's from before.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a0'), '+15559930010', now()), (pg_temp.id('a1'), '+15559930011', now()),
  (pg_temp.id('a2'), '+15559930012', now()), (pg_temp.id('a3'), '+15559930013', now()),
  (pg_temp.id('a4'), '+15559930014', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a0'), '+15559930010', 'Olive'), (pg_temp.id('a1'), '+15559930011', 'Ann Lee'),
  (pg_temp.id('a2'), '+15559930012', 'Dan'), (pg_temp.id('a3'), '+15559930013', 'Gil'),
  (pg_temp.id('a4'), '+15559930014', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('0a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('0b'), 'Bob Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad'), pg_temp.id('0a'), 'owner', 'Owner'),
  (pg_temp.id('ae'), pg_temp.id('0a'), 'technician', 'Technician'),
  (pg_temp.id('bd'), pg_temp.id('0b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('0a'), pg_temp.id('ad'), key from identity.permissions
  union all select pg_temp.id('0b'), pg_temp.id('bd'), key from identity.permissions
  union all select pg_temp.id('0a'), pg_temp.id('ae'), 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('0a'), pg_temp.id('a0'), pg_temp.id('ad'), true),
  (pg_temp.id('0a'), pg_temp.id('a1'), pg_temp.id('ae'), true),
  (pg_temp.id('0a'), pg_temp.id('a2'), pg_temp.id('ae'), true),
  (pg_temp.id('0a'), pg_temp.id('a3'), pg_temp.id('ad'), false),
  (pg_temp.id('0b'), pg_temp.id('a4'), pg_temp.id('bd'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e1'), pg_temp.id('0a'), 'rekey', 'Rekey', 'key', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f1'), pg_temp.id('0a'), '+15551112222', 'Carla', '1 Main St', 1);
-- No triggers: Dan got d1 long before, so this transaction writes no event for it.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address, urgent,
                       scheduled_at, quoted_price_cents, created_by, number, duration_minutes) values
  (pg_temp.id('d1'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), 'accepted',
   pg_temp.id('a2'), '1 Main St, Austin', true, '2031-01-06 21:00+00', 18000, pg_temp.id('a0'), 1001, 30);
set local session_replication_role = origin;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('d3'), pg_temp.id('0a'), pg_temp.id('f1'), pg_temp.id('e1'), '3 Main St', pg_temp.id('a0'));
insert into messaging.notifications (id, business_id, user_id, category, job_id, created_at) values
  (pg_temp.id('b0'), pg_temp.id('0a'), pg_temp.id('a2'), 'job_changed', pg_temp.id('d1'), '2026-01-05 14:00+00');

create temp table steps (name text, outcome text);
create temp table answers (name text, notices jsonb);
grant all on steps, answers to public;
create function pg_temp.look(step text, person text) returns void language plpgsql as $$
begin
  perform pg_temp.as_caller(pg_temp.id(person));
  insert into answers select look.step || ' ' || look.person,
    messaging.notifications_page(pg_temp.id('0a'), null, null, 20) -> 'notifications';
  reset role;
end $$;
create function pg_temp.says(what text, job text) returns text[] language sql as $$
  select array_agg(coalesce(n ->> 'job_change', '-') order by n ->> 'created_at')
    from answers a, jsonb_array_elements(a.notices) n
   where a.name = says.what and n ->> 'job_id' = pg_temp.id(says.job)::text
$$;

select pg_temp.as_caller(pg_temp.id('a0'));
insert into steps values ('give', dispatch.assign_job(pg_temp.id('0a'), pg_temp.id('d3'), pg_temp.id('a1'), true) ->> 'outcome');
select pg_temp.look('given', 'a1');
select pg_temp.as_caller(pg_temp.id('a0'));
insert into steps values ('move', dispatch.take_back_job(pg_temp.id('0a'), pg_temp.id('d3'), pg_temp.id('a2'), true) ->> 'outcome');
insert into steps values ('edit', jobs.edit_job(pg_temp.id('0a'), pg_temp.id('d1'), '{"urgent": false}', true) ->> 'outcome');
insert into steps values ('pull', dispatch.take_back_job(pg_temp.id('0a'), pg_temp.id('d1'), null, true) ->> 'outcome');
insert into steps values ('cancel', jobs.cancel_job(pg_temp.id('0a'), pg_temp.id('d3'), 'Customer canceled') ->> 'outcome');
select pg_temp.look('end', 'a1');
select pg_temp.look('end', 'a2');

select is((select array_agg(name || ' ' || outcome order by name) from steps),
  array['cancel canceled', 'edit edited', 'give assigned', 'move taken_back', 'pull taken_back'], 'The steps went through');
select is(pg_temp.says('given a1', 'd3'), array['assigned'],
  'Given a job given to a tech, when they read the notice, then it says it is theirs now');
select is(pg_temp.says('end a1', 'd3'), array['assigned', 'moved'],
  'Given the job went to someone else, then the old tech''s new notice says so, and the first stays as it was');
select is(pg_temp.says('end a2', 'd3'), array['assigned', 'canceled'],
  'Given the job is canceled, then its new tech''s notices say given, then canceled');
select is(pg_temp.says('end a2', 'd1'), array['-', 'changed', 'moved'],
  'Given an edit of a tech''s job, then taken back with no tech yet, then the notices say changed and off their list, and one from before this says nothing');

select pg_temp.as_caller(pg_temp.id('a1'));
insert into answers select 'facts', messaging.notice_facts((n ->> 'id')::uuid)
  from answers a, jsonb_array_elements(a.notices) n
 where a.name = 'end a1' and n ->> 'job_change' = 'moved';
reset role;
select is((select notices - 'time_zone' from answers where name = 'facts'), '{"facts": null, "job_change": "moved"}'::jsonb,
  'Given a tech who lost the job, when a push asks for its words, then it knows the job moved, and nothing else of it');
select is(has_function_privilege('jovi_api', 'jobs.change_for_tech(uuid, uuid, uuid)', 'execute'), false,
  'Given the API role, then it can''t ask what happened to a job by itself');

select * from finish();
rollback;
