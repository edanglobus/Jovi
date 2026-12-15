-- B64 acceptance: a deletion request also clears the GPS points on the customer's job events.
-- Spec: agent-os/specs/2026-12-15-0628-erase-job-gps
-- The API calls customers.erase as the role jovi_api, with the caller's token claims set. Rows and
-- the audit log are read as the database owner or the service role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000161a0', '+15550016110', now()),
  ('00000000-0000-0000-0000-0000000161a1', '+15550016111', now()),
  ('00000000-0000-0000-0000-0000000161b0', '+15550016120', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000161a0', '+15550016110', 'Olive'),
  ('00000000-0000-0000-0000-0000000161a1', '+15550016111', 'Ann'),
  ('00000000-0000-0000-0000-0000000161b0', '+15550016120', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000610a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000610b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000161ad', '00000000-0000-0000-0000-00000000610a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000161ae', '00000000-0000-0000-0000-00000000610a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000161bd', '00000000-0000-0000-0000-00000000610b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000610a'::uuid, '00000000-0000-0000-0000-0000000161ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000610b', '00000000-0000-0000-0000-0000000161bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161a0', '00000000-0000-0000-0000-0000000161ad', null),
  ('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161a1', '00000000-0000-0000-0000-0000000161ae', 40),
  ('00000000-0000-0000-0000-00000000610b', '00000000-0000-0000-0000-0000000161b0', '00000000-0000-0000-0000-0000000161bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000161e1', '00000000-0000-0000-0000-00000000610a', 'car_lockout', 'Car lockout', 'car', 30);

-- Carla (f1) has a done job (c1) and a canceled job that is soft deleted (c2). Dana (f2) is another
-- customer of Key Pro with a done job (d1). Eve (f3) is for the tech, Zed (f4) is for Bob. Each job
-- has an "On the way" and an "Arrived" event with a point, by Ann, plus the event the job's own
-- insert wrote (no point).
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000164f1', '00000000-0000-0000-0000-00000000610a', '+15550641001', 'Carla Ruiz', '1 Main St, Austin', 2),
  ('00000000-0000-0000-0000-0000000164f2', '00000000-0000-0000-0000-00000000610a', '+15550641002', 'Dana Ray', '2 Pine St, Austin', 1),
  ('00000000-0000-0000-0000-0000000164f3', '00000000-0000-0000-0000-00000000610a', '+15550641003', 'Eve Stone', '3 Lake Rd, Austin', 1),
  ('00000000-0000-0000-0000-0000000164f4', '00000000-0000-0000-0000-00000000610a', '+15550641004', 'Zed Park', '4 Elm St, Austin', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by,
                       status, tech_id, amount_cents, payment_method, paid_to, tech_percent,
                       tech_share_cents, business_share_cents, closed_at, closed_by) values
  ('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f1',
   '00000000-0000-0000-0000-0000000161e1', '1 Main St, Austin', 'Carla Ruiz was away', '{"gate_code": "4512"}',
   '00000000-0000-0000-0000-0000000161a0', 'done', '00000000-0000-0000-0000-0000000161a1',
   5000, 'card', 'business', 40, 2000, 3000, now(), '00000000-0000-0000-0000-0000000161a1'),
  ('00000000-0000-0000-0000-0000000164d1', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f2',
   '00000000-0000-0000-0000-0000000161e1', '2 Pine St, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'done', '00000000-0000-0000-0000-0000000161a1',
   5000, 'card', 'business', 40, 2000, 3000, now(), '00000000-0000-0000-0000-0000000161a1');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by,
                       status, tech_id, closed_at, closed_by, cancel_reason, deleted_at) values
  ('00000000-0000-0000-0000-0000000164c2', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f1',
   '00000000-0000-0000-0000-0000000161e1', '1 Main St, Austin', 'Carla Ruiz was away', '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', '00000000-0000-0000-0000-0000000161a1', now() - interval '40 days',
   '00000000-0000-0000-0000-0000000161a1', 'Carla Ruiz was away', now() - interval '35 days'),
  ('00000000-0000-0000-0000-0000000164d3', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f3',
   '00000000-0000-0000-0000-0000000161e1', '3 Lake Rd, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Eve Stone called back', null),
  ('00000000-0000-0000-0000-0000000164d4', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f4',
   '00000000-0000-0000-0000-0000000161e1', '4 Elm St, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Zed Park changed his mind', null);

-- Every audited column of the points starts at a real value (never null).
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m)
select '00000000-0000-0000-0000-00000000610a', j.id, s.from_status, s.to_status,
       '00000000-0000-0000-0000-0000000161a1', 30.2672 + n, -97.7431 - n, 5 + n
  from (values ('00000000-0000-0000-0000-0000000164c1'::uuid, 1), ('00000000-0000-0000-0000-0000000164c2', 2),
               ('00000000-0000-0000-0000-0000000164d1', 3), ('00000000-0000-0000-0000-0000000164d3', 4),
               ('00000000-0000-0000-0000-0000000164d4', 5)) j(id, n)
 cross join (values ('assigned', 'on_the_way'), ('on_the_way', 'arrived')) s(from_status, to_status);

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- customers.erase as the current role. A refusal (or a missing function) comes back as its
-- SQLSTATE, so one red line does not stop the rest of the plan.
create function pg_temp.erase(business uuid, customer uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select customers.erase($1, $2)' into answer using business, customer;
  return answer;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- The SQLSTATE a statement fails with, or null when it works.
create function pg_temp.fails_with_state(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- How many events of the given jobs still hold a point, and how many events they have.
create function pg_temp.points_of(variadic jobs uuid[]) returns int language sql as $$
  select count(*)::int from jobs.job_events where job_id = any (jobs) and lat is not null
$$;
create function pg_temp.events_of(variadic jobs uuid[]) returns int language sql as $$
  select count(*)::int from jobs.job_events where job_id = any (jobs)
$$;

-- The events of the given jobs as text, without the point, to compare before and after.
create function pg_temp.kept_events(variadic jobs uuid[]) returns text language sql as $$
  select string_agg((to_jsonb(e) - 'lat' - 'lng' - 'accuracy_m')::text, '|' order by e.id)
    from jobs.job_events e where e.job_id = any (jobs)
$$;

-- Permissions, each in its own statement

select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a1');
create temp table tech_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f3') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'sqlstate' from tech_erase),
           pg_temp.points_of('00000000-0000-0000-0000-0000000164d3')$$,
  $$values ('42501', 2)$$,
  'Given a tech, when they call `customers.erase` in the database directly, then it is refused and the points are unchanged'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000161b0');
create temp table other_business_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610b', '00000000-0000-0000-0000-0000000164f4') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from other_business_erase),
           pg_temp.points_of('00000000-0000-0000-0000-0000000164d4')$$,
  $$values ('not_found', 2)$$,
  'Given the owner of business B, when they erase a customer id of business A, then the answer is not found and A''s points are unchanged'
);

select is(
  pg_temp.runners('jobs.erase_customer_details(uuid,uuid)'),
  '{}'::text[],
  'Given the API role, when it calls `jobs.erase_customer_details` directly, then it is refused (granted to no one)'
);

set local role service_role;
create temp table service_clear as
  select pg_temp.fails_with_state(format('update jobs.job_events set lat = null, lng = null, accuracy_m = null where job_id = %L',
           '00000000-0000-0000-0000-0000000164d1')) as state;
reset role;
set local role jovi_api;
create temp table api_clear as
  select pg_temp.fails_with_state(format('update jobs.job_events set lat = null, lng = null, accuracy_m = null where job_id = %L',
           '00000000-0000-0000-0000-0000000164d1')) as state;
reset role;
select results_eq(
  $$select (select state from service_clear), (select state from api_clear),
           pg_temp.points_of('00000000-0000-0000-0000-0000000164d1')$$,
  $$values ('42501', '42501', 2)$$,
  'Given the service role or the API role, when it clears a point of `jobs.job_events` directly, then it is refused'
);

-- Hard delete stays refused

set local role service_role;
create temp table job_delete_svc as
  select pg_temp.fails_with_state(format('delete from jobs.jobs where id = %L',
           '00000000-0000-0000-0000-0000000164c1')) as state;
reset role;
select results_eq(
  $$select (select state from job_delete_svc), (select count(*)::int from jobs.jobs where id = '00000000-0000-0000-0000-0000000164c1'),
           pg_temp.events_of('00000000-0000-0000-0000-0000000164c1')$$,
  $$values ('23503', 1, 3)$$,
  'Given a job with events, when the service role hard deletes the job, then the database refuses and the job and its events stay'
);

create temp table job_delete_own as
  select pg_temp.fails_with_state(format('delete from jobs.jobs where id = %L',
           '00000000-0000-0000-0000-0000000164c1')) as state;
select results_eq(
  $$select (select state from job_delete_own), (select count(*)::int from jobs.jobs where id = '00000000-0000-0000-0000-0000000164c1'),
           pg_temp.events_of('00000000-0000-0000-0000-0000000164c1')$$,
  $$values ('23503', 1, 3)$$,
  'Given a job with events, when the owner hard deletes the job, then the database refuses (events keep it) and the job and its events stay'
);

set local role service_role;
create temp table event_delete_svc as
  select pg_temp.fails_with_state(format('delete from jobs.job_events where job_id = %L',
           '00000000-0000-0000-0000-0000000164c2')) as state;
reset role;
select results_eq(
  $$select (select state from event_delete_svc), pg_temp.events_of('00000000-0000-0000-0000-0000000164c2')$$,
  $$values ('42501', 3)$$,
  'Given a soft-deleted job older than 30 days with events, when the service role deletes its events, then the database refuses (append-only)'
);

create temp table event_delete_own as
  select pg_temp.fails_with_state(format('delete from jobs.job_events where job_id = %L',
           '00000000-0000-0000-0000-0000000164c2')) as state;
select results_eq(
  $$select (select state from event_delete_own), pg_temp.events_of('00000000-0000-0000-0000-0000000164c2')$$,
  $$values ('P0001', 3)$$,
  'Given a soft-deleted job older than 30 days with events, when the owner deletes its events, then the append-only trigger refuses'
);

-- Erase: snapshots, then the owner erases Carla in her own statement

create temp table events_before as
  select pg_temp.kept_events('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2') as events,
         pg_temp.events_of('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2') as n,
         pg_temp.points_of('00000000-0000-0000-0000-0000000164d1') as dana_points;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a0');
create temp table first_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f1') as answer;
reset role;

select results_eq(
  $$select (select answer ->> 'outcome' from first_erase),
           pg_temp.points_of('00000000-0000-0000-0000-0000000164c1'),
           (select count(*)::int from jobs.job_events
             where job_id = '00000000-0000-0000-0000-0000000164c1'
               and lat is null and lng is null and accuracy_m is null)$$,
  $$values ('erased', 0, 3)$$,
  'Given a customer with a done job whose "On the way" and "Arrived" events have GPS points, when the owner erases them, then every event of that job has a null lat, lng and accuracy'
);

grant select on events_before, first_erase to service_role;
set local role service_role;
select results_eq(
  $$select (select answer ->> 'outcome' from first_erase),
           b.events = pg_temp.kept_events('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2'),
           b.n = pg_temp.events_of('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2')
      from events_before b$$,
  $$values ('erased', true, true)$$,
  'Given that erase, when the job''s events are read with the service role, then each event''s job, statuses, user and time are the same as before and no event was added or removed'
);
reset role;

select results_eq(
  $$select pg_temp.points_of('00000000-0000-0000-0000-0000000164c1'),
           pg_temp.points_of('00000000-0000-0000-0000-0000000164c2')$$,
  $$values (0, 0)$$,
  'Given a customer with a done job and a canceled job (the canceled one soft deleted), each with points, when the owner erases them, then the points of both jobs are null'
);

select results_eq(
  $$select (select answer ->> 'outcome' from first_erase),
           pg_temp.points_of('00000000-0000-0000-0000-0000000164d1'),
           (select dana_points from events_before)$$,
  $$values ('erased', 2, 2)$$,
  'Given another customer of the same business with a job that has points, when the owner erases the first customer, then the other customer''s points are unchanged'
);

select results_eq(
  $$select pg_temp.points_of('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2'),
           (select count(*)::int from jobs.job_events
             where user_id = '00000000-0000-0000-0000-0000000161a1' and lat is not null)$$,
  $$values (0, 6)$$,
  'Given a tech with points on the erased customer''s job and on another customer''s job, when the owner erases the first customer, then only the points of the first customer''s job are null'
);

-- Audit log (ADR 0011)

select results_eq(
  $$select count(*)::int,
           bool_and(l.changed_columns @> array['lat', 'lng', 'accuracy_m']),
           bool_and(l.before ->> 'lat' = 'changed' and l.after ->> 'lat' = 'changed'
                    and l.before ->> 'lng' = 'changed' and l.after ->> 'lng' = 'changed'
                    and l.before ->> 'accuracy_m' = 'changed' and l.after ->> 'accuracy_m' = 'changed'),
           (select count(*)::int from audit.log x
             where x.table_name = 'jobs.job_events' and x.action = 'jobs.job_events.update'
               and x.row_id in (select e.id from jobs.job_events e
                                 where e.job_id in ('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2')
                                   and e.to_status in ('done', 'canceled')))
      from audit.log l
     where l.table_name = 'jobs.job_events' and l.action = 'jobs.job_events.update'
       and l.row_id in (select e.id from jobs.job_events e
                         where e.job_id in ('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2'))$$,
  $$values (4, true, true, 0)$$,
  'Given an erase, when the audit log of the customer''s job events is read, then one update row per event that had a point names `lat`, `lng` and `accuracy_m`, all "changed" before and after, and events with no point get no row'
);

select is(
  (select count(*)::int
     from audit.log l
     cross join lateral (
       select value from jsonb_each_text(coalesce(l.before, '{}')) where key in ('lat', 'lng', 'accuracy_m')
       union all select value from jsonb_each_text(coalesce(l.after, '{}')) where key in ('lat', 'lng', 'accuracy_m')) kv
    where l.table_name = 'jobs.job_events'
      and l.row_id in (select e.id from jobs.job_events e
                        where e.job_id in ('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2'))
      and kv.value is distinct from 'changed'),
  0,
  'Given an erased customer, when every audit row of their job events is read, then none holds a lat, lng or accuracy value'
);

-- Erase Carla again, in its own statement, then count
create temp table audit_before_second as
  select count(*)::int as n from audit.log
   where table_name = 'jobs.job_events'
     and row_id in (select e.id from jobs.job_events e
                     where e.job_id in ('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2'));
select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a0');
create temp table second_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000164f1') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from second_erase),
           (select count(*)::int from audit.log
             where table_name = 'jobs.job_events'
               and row_id in (select e.id from jobs.job_events e
                               where e.job_id in ('00000000-0000-0000-0000-0000000164c1', '00000000-0000-0000-0000-0000000164c2')))
             = (select n from audit_before_second)$$,
  $$values ('erased', true)$$,
  'Given an erased customer, when the owner erases them again, then no new audit row of their job events is written'
);

select * from finish();
rollback;
