-- B244 acceptance: the tech reads their own job the owner canceled. Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job
-- The API calls jobs.canceled_view as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Olive owns Key Pro; Ann and Dan are its techs; Vic only views. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000244a0', '+15550024400', now()),
  ('00000000-0000-0000-0000-0000000244a1', '+15550024401', now()),
  ('00000000-0000-0000-0000-0000000244a3', '+15550024403', now()),
  ('00000000-0000-0000-0000-0000000244a5', '+15550024405', now()),
  ('00000000-0000-0000-0000-0000000244b0', '+15550024410', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000244a0', '+15550024400', 'Olive'),
  ('00000000-0000-0000-0000-0000000244a1', '+15550024401', 'Ann'),
  ('00000000-0000-0000-0000-0000000244a3', '+15550024403', 'Dan'),
  ('00000000-0000-0000-0000-0000000244a5', '+15550024405', 'Vic'),
  ('00000000-0000-0000-0000-0000000244b0', '+15550024410', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000244a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000244b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000244ad', '00000000-0000-0000-0000-00000000244a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000244ae', '00000000-0000-0000-0000-00000000244a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000244af', '00000000-0000-0000-0000-00000000244a', 'viewer', 'Viewer'),
  ('00000000-0000-0000-0000-0000000244bd', '00000000-0000-0000-0000-00000000244b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000244a'::uuid, '00000000-0000-0000-0000-0000000244ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000244b', '00000000-0000-0000-0000-0000000244bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244af', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244a0', '00000000-0000-0000-0000-0000000244ad', true),
  ('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244a1', '00000000-0000-0000-0000-0000000244ae', true),
  ('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244a3', '00000000-0000-0000-0000-0000000244ae', true),
  ('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244a5', '00000000-0000-0000-0000-0000000244af', true),
  ('00000000-0000-0000-0000-00000000244b', '00000000-0000-0000-0000-0000000244b0', '00000000-0000-0000-0000-0000000244bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000244e1', '00000000-0000-0000-0000-00000000244a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000244e3', '00000000-0000-0000-0000-00000000244b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000000244f1', '00000000-0000-0000-0000-00000000244a', '+15551112444', 'Carla', '1 Main St', 6, null),
  ('00000000-0000-0000-0000-0000000244f9', '00000000-0000-0000-0000-00000000244a', '+15551119444', 'Gone', null, 1, now()),
  ('00000000-0000-0000-0000-0000000244f3', '00000000-0000-0000-0000-00000000244b', '+15553335444', null, null, 1, null);
-- c1 scheduled, canceled by Olive with a reason. c2 a now job, canceled. c3 canceled, customer erased
-- (no reason). c4 Ann closed as customer canceled. c5 accepted. c6 done. c7 deleted. c8 Olive held
-- and canceled. c9 Dan's canceled. c10 Bob Locks, canceled.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, scheduled_at, created_by, created_at)
  select ('00000000-0000-0000-0000-0000000244c' || to_hex(n))::uuid, '00000000-0000-0000-0000-00000000244a',
         case when n = 3 then '00000000-0000-0000-0000-0000000244f9'::uuid else '00000000-0000-0000-0000-0000000244f1'::uuid end,
         '00000000-0000-0000-0000-0000000244e1', '1 Main St, Austin', 'Gate 42',
         case when n = 1 then '2026-12-19 19:00+00'::timestamptz end, '00000000-0000-0000-0000-0000000244a0',
         case when n = 2 then '2026-12-19 14:30+00'::timestamptz else now() end
    from generate_series(1, 9) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000244ca', '00000000-0000-0000-0000-00000000244b', '00000000-0000-0000-0000-0000000244f3',
   '00000000-0000-0000-0000-0000000244e3', '9 Elm St', '00000000-0000-0000-0000-0000000244b0');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000244a1'
 where id in (select ('00000000-0000-0000-0000-0000000244c' || to_hex(n))::uuid from generate_series(1, 7) n);
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000244a0'
 where id = '00000000-0000-0000-0000-0000000244c8';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000244a3'
 where id = '00000000-0000-0000-0000-0000000244c9';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000244b0'
 where id = '00000000-0000-0000-0000-0000000244ca';
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000244c6';
update jobs.jobs set status = 'arrived' where id = '00000000-0000-0000-0000-0000000244c6';
update jobs.jobs set status = 'done', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000000244a1'
 where id = '00000000-0000-0000-0000-0000000244c6';
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000244c7';
update jobs.jobs set status = 'canceled', cancel_reason = 'Customer canceled', closed_at = '2026-12-19 15:00+00',
       closed_by = '00000000-0000-0000-0000-0000000244a0'
 where id in ('00000000-0000-0000-0000-0000000244c1', '00000000-0000-0000-0000-0000000244c2',
              '00000000-0000-0000-0000-0000000244c9', '00000000-0000-0000-0000-0000000244ca');
update jobs.jobs set status = 'canceled', cancel_reason = null, closed_at = now(),
       closed_by = '00000000-0000-0000-0000-0000000244a0'
 where id in ('00000000-0000-0000-0000-0000000244c3', '00000000-0000-0000-0000-0000000244c8');
update jobs.jobs set status = 'canceled', cancel_reason = 'Customer left', closed_at = now(),
       closed_by = '00000000-0000-0000-0000-0000000244a1'
 where id = '00000000-0000-0000-0000-0000000244c4';
grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000244a1');
select results_eq(
  $$select w ->> 'outcome', w -> 'canceled_job' ->> 'id', (w -> 'canceled_job' ->> 'number')::int > 0,
           w -> 'canceled_job' ->> 'business_name', w -> 'canceled_job' -> 'job_type' ->> 'name',
           w -> 'canceled_job' -> 'job_type' ->> 'icon', (w -> 'canceled_job' ->> 'start')::timestamptz,
           (w -> 'canceled_job' ->> 'canceled_at')::timestamptz, w -> 'canceled_job' ->> 'reason'
      from jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c1') w$$,
  $$values ('found', '00000000-0000-0000-0000-0000000244c1', true, 'Key Pro', 'Car lockout', 'car',
            '2026-12-19 19:00+00'::timestamptz, '2026-12-19 15:00+00'::timestamptz, 'Customer canceled')$$,
  'Given a tech''s accepted job the owner canceled with a reason, when the tech reads its canceled view, then it answers found with the number, the business name, the job type name and icon, the start, the cancel time and the reason word for word'
);
select is(
  (jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c2') -> 'canceled_job' ->> 'start')::timestamptz,
  '2026-12-19 14:30+00'::timestamptz,
  'Given a canceled now job (no scheduled time), when the tech reads its canceled view, then the start is when the job was made'
);
select results_eq(
  $$select w ->> 'outcome', w -> 'canceled_job' ->> 'reason' is null
      from jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c3') w$$,
  $$values ('found', true)$$,
  'Given a canceled job whose customer was erased, when the tech reads its canceled view, then it answers found with no reason'
);
select is(
  (select array_agg(k order by k) from jsonb_object_keys(
     jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c1') -> 'canceled_job') k),
  array['business_name', 'canceled_at', 'id', 'job_type', 'number', 'reason', 'start'],
  'Given a canceled view, when it is read, then it holds no customer name, phone, address, notes, amount or shares'
);
select is(
  jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c4'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a job the tech closed themselves as customer canceled, when they read its canceled view, then it answers not found'
);
select results_eq(
  $$select jobs.canceled_view('00000000-0000-0000-0000-00000000244a', id)
      from unnest(array['00000000-0000-0000-0000-0000000244c5', '00000000-0000-0000-0000-0000000244c6',
                        '00000000-0000-0000-0000-0000000244c7']::uuid[]) id$$,
  $$select '{"outcome": "not_found"}'::jsonb from generate_series(1, 3)$$,
  'Given an accepted, a done or a deleted job of the tech, when they read its canceled view, then it answers not found'
);
select is(
  jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c9'),
  '{"outcome": "not_found"}'::jsonb,
  'Given the owner of business A canceled tech X''s job, when tech Y of business A asks for it, then the answer is not found'
);
select is(
  jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244ca'),
  '{"outcome": "not_found"}'::jsonb,
  'Given a person of business B, when they ask for business A''s canceled job, then the answer is not found (in the database)'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000244a5');
select ok(
  pg_temp.fails_with($$select jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c1')$$, '42501'),
  'Given someone without job.update_status in the business, when they ask, then it is refused (42501 in the database)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000244a0');
select is(
  jobs.canceled_view('00000000-0000-0000-0000-00000000244a', '00000000-0000-0000-0000-0000000244c8'),
  '{"outcome": "not_found"}'::jsonb,
  'Given an owner who held the job and canceled it, when they ask for its canceled view, then the answer is not found'
);

reset role;
select is(
  (select array_agg(r order by r) from unnest(array['public', 'anon', 'authenticated', 'service_role', 'jovi_api']) r
    where has_function_privilege(r, to_regprocedure('jobs.canceled_view(uuid, uuid)'), 'execute')),
  array['jovi_api'],
  'Given jobs.canceled_view, when its grants are checked, then only jovi_api can run it'
);
select is(
  (select count(*)::int from information_schema.routines
    where routine_schema = 'jobs' and routine_name = 'canceled_view' and security_type = 'DEFINER'),
  1,
  'Given jobs.canceled_view, when it is looked up, then it is one security definer function'
);

select * from finish();
rollback;
