-- B157 acceptance: the owner's job detail (contact and timeline). Spec: agent-os/specs/2026-12-18-2000-web-job-detail
-- B255 acceptance: open offers and customer id. Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras
-- B198 acceptance: why a tech gave the job back. Spec: agent-os/specs/2026-12-19-0410-give-back-reason
-- B297 acceptance: who declined (#525 default). Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
-- B310 acceptance: the job type's price range. Spec: agent-os/specs/2026-12-20-2130-web-price-range-row
-- B273 acceptance: the job's type row and lengths. Spec: agent-os/specs/2026-12-20-2250-owner-job-edit
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech; Vic sees every
-- job but no customer. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', now()),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', now()),
  ('00000000-0000-0000-0000-0000000040a5', '+15550004015', now()),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', now()),
  ('00000000-0000-0000-0000-0000000040a2', '+15550004012', now()),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', now()),
  ('00000000-0000-0000-0000-0000000040a4', '+15550004014', now()),
  ('00000000-0000-0000-0000-0000000040a6', '+15550004016', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a2', '+15550004012', 'Dani'),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', 'Mike'),
  ('00000000-0000-0000-0000-0000000040a4', '+15550004014', 'Carl'),
  ('00000000-0000-0000-0000-0000000040a6', '+15550004016', 'Tess'),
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
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040b0', '00000000-0000-0000-0000-0000000040bd', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a2', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a4', '00000000-0000-0000-0000-0000000040ae', true),
  -- Tess was disabled, so she can no longer accept.
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a6', '00000000-0000-0000-0000-0000000040ae', false);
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
-- c4 (B255): Olive offers it to Dani, Mike, Carl and Tess. Carl declined; Tess was disabled.
-- c1 (accepted) still has an unanswered offer to Mike. c9 (Bob's) is offered to Bob.
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000040c4', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '4 Main St', '00000000-0000-0000-0000-0000000040a0');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000040c4';
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, sent_at, answer, answered_at) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4', '00000000-0000-0000-0000-0000000040a3',
   '00000000-0000-0000-0000-0000000040a0', '2026-12-18 15:05Z', null, null),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4', '00000000-0000-0000-0000-0000000040a2',
   '00000000-0000-0000-0000-0000000040a0', '2026-12-18 15:00Z', null, null),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4', '00000000-0000-0000-0000-0000000040a4',
   '00000000-0000-0000-0000-0000000040a0', '2026-12-18 14:55Z', 'declined', '2026-12-18 15:01Z'),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4', '00000000-0000-0000-0000-0000000040a6',
   '00000000-0000-0000-0000-0000000040a0', '2026-12-18 14:50Z', null, null),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1', '00000000-0000-0000-0000-0000000040a3',
   '00000000-0000-0000-0000-0000000040a0', '2026-12-18 14:50Z', null, null);
select pg_temp.as_person('00000000-0000-0000-0000-0000000040b0');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000040c9';
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040c9', '00000000-0000-0000-0000-0000000040b0',
   '00000000-0000-0000-0000-0000000040b0');
grant usage on schema extensions to jovi_api;

-- Given back (B198). Hand-backs go through jobs.take_back, as dispatch.hand_back does. Events of
-- this transaction are all at now(); a hand-back row's own time is clock time, after now(), unless
-- set. Lou gave a job back and is no longer a member (no membership in Key Pro).
reset role;
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a7', '+15550004017', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a7', '+15550004017', 'Lou');
create function pg_temp.accept_then_give_back(job uuid, tech uuid, reason text, at timestamptz)
returns void language plpgsql as $$
begin
  perform pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
  update jobs.jobs set status = 'offered' where id = job and status = 'new';
  perform pg_temp.as_person(tech);
  update jobs.jobs set status = 'accepted', tech_id = tech where id = job;
  perform jobs.take_back(job, tech, array['accepted', 'on_the_way']);
  insert into dispatch.hand_backs (business_id, job_id, tech_id, reason, from_status, created_at)
    values ('00000000-0000-0000-0000-00000000400a', job, tech, reason, 'accepted', coalesce(at, clock_timestamp()));
end
$$;
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000041c' || n)::uuid, '00000000-0000-0000-0000-00000000400a',
         '00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-0000000040e1', n || ' Oak St',
         '00000000-0000-0000-0000-0000000040a0'
    from generate_series(1, 6) n;
-- 41c1: Dani gave it back. 41c2: Dani gave it back, Mike took it again and gave it back too.
-- 41c3: Dani gave it back, then it was sent to techs again. 41c4: Dani gave it back, Mike accepted
-- it since. 41c5: Dani gave it back, then it was canceled. 41c6: Lou gave it back.
select pg_temp.accept_then_give_back('00000000-0000-0000-0000-0000000041c1', '00000000-0000-0000-0000-0000000040a2',
  'Customer asked to move it to next week.', null);
select pg_temp.accept_then_give_back('00000000-0000-0000-0000-0000000041c2', '00000000-0000-0000-0000-0000000040a2',
  'Car broke down.', now() - interval '1 hour');
select pg_temp.accept_then_give_back('00000000-0000-0000-0000-0000000041c2', '00000000-0000-0000-0000-0000000040a3',
  'Wrong lock brand, need parts.', null);
select pg_temp.accept_then_give_back('00000000-0000-0000-0000-0000000041c3', '00000000-0000-0000-0000-0000000040a2',
  'Too far for me today.', null);
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000041c3';
select pg_temp.accept_then_give_back('00000000-0000-0000-0000-0000000041c4', '00000000-0000-0000-0000-0000000040a2',
  'Too far for me today.', null);
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a3');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040a3'
 where id = '00000000-0000-0000-0000-0000000041c4';
select pg_temp.accept_then_give_back('00000000-0000-0000-0000-0000000041c5', '00000000-0000-0000-0000-0000000040a2',
  'Too far for me today.', null);
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
update jobs.jobs set status = 'canceled', cancel_reason = 'Customer found someone else'
 where id = '00000000-0000-0000-0000-0000000041c5';
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000041c6';
insert into dispatch.hand_backs (business_id, job_id, tech_id, reason, from_status) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c6',
   '00000000-0000-0000-0000-0000000040a7', 'Moving away.', 'accepted');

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

-- Open offers (B255)

select results_eq(
  $$select e ->> 'tech_id', e ->> 'tech_name', (e ->> 'sent_at')::timestamptz
      from jsonb_array_elements(
        jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4')
          -> 'job' -> 'open_offers') with ordinality x(e, n)
     order by n$$,
  $$values ('00000000-0000-0000-0000-0000000040a2', 'Dani', '2026-12-18 15:00Z'::timestamptz),
           ('00000000-0000-0000-0000-0000000040a3', 'Mike', '2026-12-18 15:05Z'::timestamptz)$$,
  'Given a job offered to three techs where one declined, when the owner reads it, then open_offers has the two still waiting, oldest sent_at first, with their names'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4')
    -> 'job' -> 'open_offers' @> '[{"tech_id": "00000000-0000-0000-0000-0000000040a6"}]',
  false,
  'Given an offered job whose open offer belongs to a tech who can no longer accept, when it is read, then that tech is not in open_offers'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') -> 'job' -> 'open_offers',
  '[]'::jsonb,
  'Given an accepted job, when it is read, then open_offers is empty'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') -> 'job' -> 'customer' ->> 'id',
  '00000000-0000-0000-0000-0000000040f1',
  'Given an owner with customer.view, when they read a job, then customer.id is the job''s customer id'
);

-- Who declined (B297, #525 default)

select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4')
    -> 'job' -> 'declined_tech_ids',
  '["00000000-0000-0000-0000-0000000040a4"]'::jsonb,
  'Given a job offered to Dani, Mike and Carl where Carl declined, when the owner reads it, then declined_tech_ids is [Carl]'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')
    -> 'job' -> 'declined_tech_ids',
  '[]'::jsonb,
  'Given an accepted job, when it is read, then declined_tech_ids is []'
);

-- Without customer.view, or without job.view_all

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a5');
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') -> 'job' -> 'customer',
  'null'::jsonb,
  'Given someone with job.view_all but no customer.view, when they read a job, then customer is null'
);
select results_eq(
  $$select d -> 'job' -> 'customer', jsonb_array_length(d -> 'job' -> 'open_offers')
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4') d$$,
  $$values ('null'::jsonb, 2)$$,
  'Given someone with job.view_all but no customer.view, when they read a job, then customer is null, so no customer id'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select ok(
  pg_temp.fails_with($$select jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')$$, '42501'),
  'Given a tech without job.view_all, when they call it, then it is refused'
);

reset role;

-- The dispatch door (B255)

select is(
  (select count(*)::int
     from dispatch.open_offers_of('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c9')),
  0,
  'Given a job of business B, when an owner of A asks with business A, then not_found and no offers are answered'
);
select is(
  (select case when to_regprocedure('dispatch.open_offers_of(uuid, uuid)') is null then 'missing'
               else coalesce(string_agg(r, ',' order by r), '') end
     from unnest(array['anon', 'authenticated', 'jovi_api']) r
    where to_regprocedure('dispatch.open_offers_of(uuid, uuid)') is null
       or has_function_privilege(r, to_regprocedure('dispatch.open_offers_of(uuid, uuid)'), 'EXECUTE')),
  '',
  'Given dispatch.open_offers_of, when jovi_api, authenticated or anon calls it, then it is refused (granted to no one)'
);

select is(
  (select case when to_regprocedure('dispatch.declined_offers_of(uuid, uuid)') is null then 'missing'
               else coalesce(string_agg(r, ',' order by r), '') end
     from unnest(array['anon', 'authenticated', 'jovi_api']) r
    where to_regprocedure('dispatch.declined_offers_of(uuid, uuid)') is null
       or has_function_privilege(r, to_regprocedure('dispatch.declined_offers_of(uuid, uuid)'), 'EXECUTE')),
  '',
  'Given dispatch.declined_offers_of, when jovi_api, authenticated or anon calls it, then it is refused (granted to no one)'
);

-- Given back (B198)

select h.created_at as dani_gave_back_at from dispatch.hand_backs h
 where h.job_id = '00000000-0000-0000-0000-0000000041c1' \gset
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select results_eq(
  $$select d -> 'job' -> 'given_back' ->> 'tech_name', d -> 'job' -> 'given_back' ->> 'reason',
           (d -> 'job' -> 'given_back' ->> 'at')::timestamptz
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c1') d$$,
  format($$values ('Dani', 'Customer asked to move it to next week.', %L::timestamptz)$$, :'dani_gave_back_at'),
  'Given a job a tech gave back, when the owner reads the job detail, then givenBack has the tech''s name, the reason word for word and the hand-back time'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c2') -> 'job' -> 'given_back' ->> 'reason',
  'Wrong lock brand, need parts.',
  'Given a job given back twice (taken again in between), when the owner reads the job detail, then givenBack has the newest reason'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c3') -> 'job' -> 'given_back' ->> 'reason',
  'Too far for me today.',
  'Given a given-back job that was sent to techs again, when the owner reads the job detail, then givenBack is still there'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c4') -> 'job' -> 'given_back',
  'null'::jsonb,
  'Given a given-back job that a tech accepted since, when the owner reads the job detail, then givenBack is null'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c5') -> 'job' -> 'given_back',
  'null'::jsonb,
  'Given a given-back job that was canceled since, when the owner reads the job detail, then givenBack is null'
);
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4') -> 'job' -> 'given_back',
  'null'::jsonb,
  'Given a job never given back, when the owner reads the job detail, then givenBack is null'
);
select results_eq(
  $$select d -> 'job' -> 'given_back' -> 'tech_name', d -> 'job' -> 'given_back' ->> 'reason'
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c6') d$$,
  $$values ('null'::jsonb, 'Moving away.')$$,
  'Given a tech who gave a job back and is no longer a member, when the owner reads the job detail, then givenBack.techName is null and the reason still shows'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a5');
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c1') -> 'job' -> 'given_back' ->> 'reason',
  'Customer asked to move it to next week.',
  'Given an office user with job.view_all but no customer.view, when they read the job detail, then givenBack shows the reason'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a2');
select ok(
  pg_temp.fails_with($$select jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c1')$$, '42501'),
  'Given a tech, when they read a given-back job''s detail, then they get 403 permission_denied and no reason'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040b0');
select is(
  jobs.job_detail('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000041c1'),
  '{"outcome": "not_found"}'::jsonb,
  'Given an owner of business B, when they read business A''s given-back job, then they get 404'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select ok(
  pg_temp.fails_with($$select dispatch.last_hand_back('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000041c1')$$, '42501'),
  'Given a direct call to dispatch.last_hand_back by jovi_api, when it runs, then the database refuses (42501)'
);

reset role;
select is(
  (select case when to_regprocedure('dispatch.last_hand_back(uuid, uuid)') is null then 'missing'
               else coalesce(string_agg(r, ',' order by r), '') end
     from unnest(array['anon', 'authenticated', 'jovi_api']) r
    where to_regprocedure('dispatch.last_hand_back(uuid, uuid)') is null
       or has_function_privilege(r, to_regprocedure('dispatch.last_hand_back(uuid, uuid)'), 'EXECUTE')),
  '',
  'Given a direct call to dispatch.last_hand_back by authenticated or jovi_api, when it runs, then the database refuses (42501)'
);

-- The job type's price range (B310). Lockout (e5) is $180 to $420; c5 is made with it. Rekey
-- (e1, used by c1) has no range.

reset role;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, price_min_cents, price_max_cents) values
  ('00000000-0000-0000-0000-0000000040e5', '00000000-0000-0000-0000-00000000400a', 'lockout', 'Lockout', 'car', 45, 18000, 42000);
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000040c5', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e5', '5 Main St', '00000000-0000-0000-0000-0000000040a0');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select results_eq(
  $$select d -> 'job' -> 'job_type' ->> 'name', d -> 'job' -> 'job_type' ->> 'icon',
           (d -> 'job' -> 'job_type' ->> 'price_min_cents')::int,
           (d -> 'job' -> 'job_type' ->> 'price_max_cents')::int
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c5') d$$,
  $$values ('Lockout', 'car', 18000, 42000)$$,
  'Given a job whose job type has min 18000 and max 42000, when jobs.job_detail reads it, then job_type has price_min_cents 18000 and price_max_cents 42000 with its name and icon'
);
select results_eq(
  $$select d -> 'job' -> 'job_type' -> 'price_min_cents', d -> 'job' -> 'job_type' -> 'price_max_cents'
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') d$$,
  $$values ('null'::jsonb, 'null'::jsonb)$$,
  'Given a job whose job type has no range, when jobs.job_detail reads it, then price_min_cents and price_max_cents are null'
);
-- Olive edits Lockout's range: c5 uses it, so the old row is archived and a new one made (B112).
do $$
begin
  if jobs.edit_job_type('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040e5',
                        '{"price_min_cents": 20000, "price_max_cents": 50000}') ->> 'outcome' <> 'edited' then
    raise exception 'the Lockout range edit was refused';
  end if;
end
$$;
reset role;
do $$
begin
  if not exists (select 1 from jobs.job_types t
                  where t.business_id = '00000000-0000-0000-0000-00000000400a' and t.key = 'lockout'
                    and t.deleted_at is null and t.price_min_cents = 20000
                    and t.id <> '00000000-0000-0000-0000-0000000040e5') then
    raise exception 'the Lockout range edit was not saved as a new type row';
  end if;
end
$$;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select results_eq(
  $$select (d -> 'job' -> 'job_type' ->> 'price_min_cents')::int,
           (d -> 'job' -> 'job_type' ->> 'price_max_cents')::int
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c5') d$$,
  $$values (18000, 42000)$$,
  'Given a job type that jobs use is edited to a new range (B112, new type row), when jobs.job_detail reads the old job, then it still has the old range'
);

-- The job's type row and lengths (B273). c6 is a Rekey job (type 60 min) made with length 90.
-- Then Olive edits the new Lockout row's length to 50; c5 keeps its own row (e5, 45 min).
reset role;
select pg_temp.as_person('00000000-0000-0000-0000-0000000040a0');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, duration_minutes, created_by) values
  ('00000000-0000-0000-0000-0000000040c6', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '6 Main St', 90, '00000000-0000-0000-0000-0000000040a0');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
select results_eq(
  $$select d -> 'job' ->> 'job_type_id', (d -> 'job' ->> 'duration_minutes')::int,
           (d -> 'job' -> 'job_type' ->> 'duration_minutes')::int
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c6') d$$,
  $$values ('00000000-0000-0000-0000-0000000040e1', 90, 60)$$,
  'Given a Rekey job (type 60 min) with length 90, when the owner reads getJobDetail, then the answer has its jobTypeId, durationMinutes 90 and jobType.durationMinutes 60'
);
reset role;
select set_config('test.fresh_lockout', (select t.id::text from jobs.job_types t
   where t.business_id = '00000000-0000-0000-0000-00000000400a' and t.key = 'lockout' and t.deleted_at is null), true);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a0');
do $$
begin
  if jobs.edit_job_type('00000000-0000-0000-0000-00000000400a', current_setting('test.fresh_lockout')::uuid,
                        '{"duration_minutes": 50}') ->> 'outcome' <> 'edited' then
    raise exception 'the Lockout length edit was refused';
  end if;
end
$$;
select results_eq(
  $$select d -> 'job' ->> 'job_type_id', (d -> 'job' -> 'job_type' ->> 'duration_minutes')::int
      from jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c5') d$$,
  $$values ('00000000-0000-0000-0000-0000000040e5', 45)$$,
  'Given a job whose job type was edited later (a new type row, B112), when the owner reads it, then jobTypeId and jobType.durationMinutes are the job''s own type row''s'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select ok(
  pg_temp.fails_with($$select jobs.job_detail('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c6')$$, '42501'),
  'Given a tech, when they call getJobDetail, then they get 403 (no job.view_all), so they never see the new fields'
);

select * from finish();
rollback;
