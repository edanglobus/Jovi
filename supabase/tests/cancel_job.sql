-- B66 acceptance: owner cancels a job before it is taken. Spec: agent-os/specs/2026-12-14-1420-owner-cancel-job
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (disabled) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000020a0', '+15550002010', now()),
  ('00000000-0000-0000-0000-0000000020a1', '+15550002011', now()),
  ('00000000-0000-0000-0000-0000000020a3', '+15550002013', now()),
  ('00000000-0000-0000-0000-0000000020a4', '+15550002014', now()),
  ('00000000-0000-0000-0000-0000000020b0', '+15550002020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000020a0', '+15550002010', 'Olive'),
  ('00000000-0000-0000-0000-0000000020a1', '+15550002011', 'Ann'),
  ('00000000-0000-0000-0000-0000000020a3', '+15550002013', 'Dan'),
  ('00000000-0000-0000-0000-0000000020a4', '+15550002014', 'Eve'),
  ('00000000-0000-0000-0000-0000000020b0', '+15550002020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000200a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000200b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000020ad', '00000000-0000-0000-0000-00000000200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000020ae', '00000000-0000-0000-0000-00000000200a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000020bd', '00000000-0000-0000-0000-00000000200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000200a'::uuid, '00000000-0000-0000-0000-0000000020ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a0', '00000000-0000-0000-0000-0000000020ad', true),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020ae', true),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a3', '00000000-0000-0000-0000-0000000020ae', true),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a4', '00000000-0000-0000-0000-0000000020ae', false),
  ('00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020b0', '00000000-0000-0000-0000-0000000020bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000020e1', '00000000-0000-0000-0000-00000000200a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000020e3', '00000000-0000-0000-0000-00000000200b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000020f1', '00000000-0000-0000-0000-00000000200a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000020f3', '00000000-0000-0000-0000-00000000200b', '+15553334444', null, null, 1);
-- Jobs c1-c6 in Key Pro, c9 in Bob Locks. All start new.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, urgent, created_by)
  select ('00000000-0000-0000-0000-0000000020c' || n)::uuid, '00000000-0000-0000-0000-00000000200a',
         '00000000-0000-0000-0000-0000000020f1', '00000000-0000-0000-0000-0000000020e1',
         '1 Main St, Austin', 'Gate 42', '{"car_make": "Honda"}', true, '00000000-0000-0000-0000-0000000020a0'
    from generate_series(1, 6) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000020c9', '00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020f3',
   '00000000-0000-0000-0000-0000000020e3', '9 Elm St', '00000000-0000-0000-0000-0000000020b0');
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

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.status_of(job uuid) returns text language sql security definer as $$
  select status from jobs.jobs where id = job
$$;
create function pg_temp.answer_of(job uuid, tech uuid) returns text language sql security definer as $$
  select answer from dispatch.job_offers o where o.job_id = job and o.tech_id = tech
$$;
create function pg_temp.reason_of(job uuid) returns text language sql security definer as $$
  select cancel_reason from jobs.jobs where id = job
$$;
create function pg_temp.event_count(job uuid) returns int language sql security definer as $$
  select count(*)::int from jobs.job_events e where e.job_id = job and e.to_status = 'canceled'
$$;

-- Cal holds a custom role that cancels but can't see every job.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000020a5', '+15550002015', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000020a5', '+15550002015', 'Cal');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000020af', '00000000-0000-0000-0000-00000000200a', 'canceler', 'Canceler');
insert into identity.role_permissions (business_id, role_id, permission_key) values
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020af', 'job.cancel');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020a5', '00000000-0000-0000-0000-0000000020af', true);

-- c1 is new. c2 is offered to Ann, Eve and Dan; Dan declined. c3 is accepted by Ann. c5 was taken
-- by Ann, then closed as customer canceled (B16).
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2', '00000000-0000-0000-0000-0000000020a4', '00000000-0000-0000-0000-0000000020a0'),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2', '00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-0000000020a0'),
  ('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2', '00000000-0000-0000-0000-0000000020a3', '00000000-0000-0000-0000-0000000020a0');
update dispatch.job_offers set answer = 'declined', answered_at = now()
 where job_id = '00000000-0000-0000-0000-0000000020c2' and tech_id = '00000000-0000-0000-0000-0000000020a3';
update jobs.jobs set status = 'offered' where id = '00000000-0000-0000-0000-0000000020c2';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000020a1'
 where id in ('00000000-0000-0000-0000-0000000020c3', '00000000-0000-0000-0000-0000000020c5');
update jobs.jobs set status = 'canceled', cancel_reason = 'Customer left', closed_at = now(),
       closed_by = '00000000-0000-0000-0000-0000000020a1'
 where id = '00000000-0000-0000-0000-0000000020c5';

-- Cancel a new job

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a0');
create temp table c1_canceled as
  select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c1', '  Customer found keys ') as answer;
reset role;
select results_eq(
  $$select c.answer ->> 'outcome', c.answer -> 'job' ->> 'status', j.status, j.cancel_reason,
           j.closed_at is not null, j.closed_by
      from c1_canceled c, jobs.jobs j where j.id = '00000000-0000-0000-0000-0000000020c1'$$,
  $$values ('canceled', 'canceled', 'canceled', 'Customer found keys', true,
            '00000000-0000-0000-0000-0000000020a0'::uuid)$$,
  'Given a new job, when the owner cancels it with a reason, then it is canceled with the trimmed reason, closed at and closed by'
);
select results_eq(
  $$select from_status, user_id from jobs.job_events
     where job_id = '00000000-0000-0000-0000-0000000020c1' and to_status = 'canceled'$$,
  $$values ('new', '00000000-0000-0000-0000-0000000020a0'::uuid)$$,
  'Given a canceled job, when its events are read, then one status event names the owner'
);

-- Cancel an offered job: open offers close, the declined one stays

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a0');
create temp table c2_canceled as
  select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2', 'Duplicate') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from c2_canceled),
           pg_temp.answer_of('00000000-0000-0000-0000-0000000020c2', '00000000-0000-0000-0000-0000000020a1'),
           pg_temp.answer_of('00000000-0000-0000-0000-0000000020c2', '00000000-0000-0000-0000-0000000020a4'),
           pg_temp.answer_of('00000000-0000-0000-0000-0000000020c2', '00000000-0000-0000-0000-0000000020a3'),
           (select answered_at is not null from dispatch.job_offers
             where job_id = '00000000-0000-0000-0000-0000000020c2' and tech_id = '00000000-0000-0000-0000-0000000020a1')$$,
  $$values ('canceled', 'canceled', 'canceled', 'declined', true)$$,
  'Given an offered job with two open offers and a declined one, when it is canceled, then the open offers are answered canceled and the declined one stays'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a1');
select is(
  dispatch.accept_offer('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2') ->> 'outcome',
  'not_found',
  'Given a canceled job, when an offered tech accepts it, then the answer is not found'
);
select is(
  dispatch.offer_view('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2') -> 'offer' ->> 'state',
  'canceled',
  'Given a canceled job, when the offered tech reads their offer, then its state is canceled'
);
select is(
  dispatch.decline_offer('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c2') ->> 'outcome',
  'answered',
  'Given a canceled job, when an offered tech declines it, then the answer is already answered'
);
reset role;
select is(pg_temp.status_of('00000000-0000-0000-0000-0000000020c2'), 'canceled',
  'Given a canceled job, when an offered tech tries to accept, then it stays canceled');

-- Refused moves

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a0');
select results_eq(
  $$select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c3', 'Late') ->> 'outcome',
           pg_temp.status_of('00000000-0000-0000-0000-0000000020c3')$$,
  $$values ('canceled', 'canceled')$$,
  'Given an accepted job, when the owner cancels it, then it is canceled (B108 opens cancel to taken jobs)'
);
select results_eq(
  $$select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c1', 'Again') -> 'job' ->> 'status',
           pg_temp.event_count('00000000-0000-0000-0000-0000000020c1'),
           pg_temp.reason_of('00000000-0000-0000-0000-0000000020c1')$$,
  $$values ('canceled', 1, 'Customer found keys')$$,
  'Given a canceled job, when the same cancel is sent again, then the job comes back with no second event and the first reason'
);
select results_eq(
  $$select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c5', 'Again') ->> 'outcome',
           pg_temp.reason_of('00000000-0000-0000-0000-0000000020c5')$$,
  $$values ('canceled', 'Customer left')$$,
  'Given a taken job closed as customer canceled, when the owner cancels it here, then the job comes back unchanged and its reason stays (B108)'
);
select is(
  jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c9', 'Not mine') ->> 'outcome',
  'not_found',
  'Given a job of another business, when the owner names it under their business, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a1');
select ok(
  pg_temp.fails_with($$select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c4', 'Tech')$$, '42501'),
  'Given a tech without job.cancel, when they cancel a job, then it is refused (42501)'
);
reset role;
select is(pg_temp.status_of('00000000-0000-0000-0000-0000000020c4'), 'new',
  'Given a refused cancel, when the job is read, then it is still new');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a5');
select ok(
  pg_temp.fails_with($$select jobs.cancel_job('00000000-0000-0000-0000-00000000200a', '00000000-0000-0000-0000-0000000020c4', 'Cal')$$, '42501'),
  'Given someone with job.cancel but not job.view_all, when they cancel a job, then it is refused (42501), so the answer never shows them its address and notes'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000020a0');
select ok(
  pg_temp.fails_with($$select jobs.cancel_job('00000000-0000-0000-0000-00000000200b', '00000000-0000-0000-0000-0000000020c9', 'Other')$$, '42501'),
  'Given an owner of another business, when they cancel its job, then it is refused (42501)'
);
reset role;

-- Audit (ADR 0011: the reason is personal, kept as "changed")

select results_eq(
  $$select l.before ->> 'status', l.after ->> 'status', l.after ->> 'cancel_reason'
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.row_id = '00000000-0000-0000-0000-0000000020c1'
       and l.after ->> 'status' = 'canceled'$$,
  $$values ('new', 'canceled', 'changed')$$,
  'Given a cancel, when the audit log is read, then it has the status before and after and the reason as changed'
);

select * from finish();
rollback;
