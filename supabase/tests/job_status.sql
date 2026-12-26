-- B14 acceptance: job statuses. Spec: agent-os/specs/2026-12-14-0300-job-status
-- The API calls jobs.move_status as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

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
  ('00000000-0000-0000-0000-00000000300a', '00000000-0000-0000-0000-0000000030a4', '00000000-0000-0000-0000-0000000030ae', true),
  ('00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030b0', '00000000-0000-0000-0000-0000000030bd', true);
-- Where a tech tapped is kept only when the owner turned location on (B802, location_per_tech.sql).
update identity.memberships set location_on = true;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000030e1', '00000000-0000-0000-0000-00000000300a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000030e3', '00000000-0000-0000-0000-00000000300b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-00000000300a', '+15551112222', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000030f3', '00000000-0000-0000-0000-00000000300b', '+15553334444', null, null, 1);
-- Key Pro jobs c1-c9 and d1-d5, all new. Bob Locks job c0.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000030' || n)::uuid, '00000000-0000-0000-0000-00000000300a',
         '00000000-0000-0000-0000-0000000030f1', '00000000-0000-0000-0000-0000000030e1', '1 Main St',
         '00000000-0000-0000-0000-0000000030a0'
    from unnest(array['c1', 'c2', 'c3', 'c5', 'c6', 'c7', 'c8', 'c9', 'd1', 'd2', 'd3', 'd4', 'd5', 'e1']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000030c0', '00000000-0000-0000-0000-00000000300b', '00000000-0000-0000-0000-0000000030f3',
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

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000030' || n)::uuid
$$;

-- Reads as the database owner, for checks while running as the API.
create function pg_temp.status_of(n text) returns text language sql security definer as $$
  select status from jobs.jobs where id = pg_temp.job(n)
$$;
create function pg_temp.event_user(n text, to_status text) returns uuid language sql security definer as $$
  select e.user_id from jobs.job_events e where e.job_id = pg_temp.job(n) and e.to_status = event_user.to_status
$$;
create function pg_temp.event_count(n text) returns int language sql security definer as $$
  select count(*)::int from jobs.job_events where job_id = pg_temp.job(n)
$$;

-- Moves a job of Key Pro as the current caller.
create function pg_temp.move(n text, to_status text, lat float8 default null, lng float8 default null,
                             accuracy float8 default null) returns jsonb language sql as $$
  select jobs.move_status('00000000-0000-0000-0000-00000000300a', pg_temp.job(n), to_status, lat, lng, accuracy)
$$;

-- The database owner walks a job along legal moves (only the status function and close move jobs).
create function pg_temp.walk(n text, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.job(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.job(n);
  end loop;
end
$$;

-- Olive gives c1 to Ann directly; c2 goes to Dan through an offer he accepts.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a0');
select dispatch.assign_job('00000000-0000-0000-0000-00000000300a', pg_temp.job('c1'), '00000000-0000-0000-0000-0000000030a1');
select dispatch.send_offers('00000000-0000-0000-0000-00000000300a', pg_temp.job('c2'), array['00000000-0000-0000-0000-0000000030a3']::uuid[], null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a3');
select dispatch.accept_offer('00000000-0000-0000-0000-00000000300a', pg_temp.job('c2'));
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.walk('c3', '00000000-0000-0000-0000-0000000030a4', array['accepted']);
select pg_temp.walk('c5', '00000000-0000-0000-0000-0000000030a1', array['accepted']);
select pg_temp.walk('c6', '00000000-0000-0000-0000-0000000030a1', array['accepted', 'on_the_way']);
select pg_temp.walk('c7', '00000000-0000-0000-0000-0000000030a1', array['accepted', 'on_the_way', 'arrived', 'done']);
select pg_temp.walk('c8', '00000000-0000-0000-0000-0000000030a1', array['accepted', 'on_the_way']);
select pg_temp.walk('c9', '00000000-0000-0000-0000-0000000030a1', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.walk('e1', null, array['canceled']);
update identity.memberships set active = false where user_id = '00000000-0000-0000-0000-0000000030a4';

-- Moving

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select results_eq(
  $$select a ->> 'outcome', a #>> '{job,status}', b ->> 'outcome', b #>> '{job,status}',
           pg_temp.status_of('c1')
      from (select pg_temp.move('c1', 'on_the_way', 30.2672, -97.7431, 12) a) x,
           lateral (select pg_temp.move('c1', 'arrived') b) y$$,
  $$values ('moved', 'on_the_way', 'moved', 'arrived', 'arrived')$$,
  'Given an accepted job of the tech, when they move it to on the way and then arrived, then each move is saved'
);

select set_config('test.illegal_move', pg_temp.move('c1', 'on_the_way') ->> 'outcome', true);
reset role;
select results_eq(
  $$values (pg_temp.fails_with($q$update jobs.jobs set status = 'arrived' where id = pg_temp.job('c5')$q$, '23514'),
            pg_temp.fails_with($q$update jobs.jobs set status = 'done' where id = pg_temp.job('d1')$q$, '23514'),
            pg_temp.fails_with($q$update jobs.jobs set status = 'accepted' where id = pg_temp.job('c8')$q$, '23514'),
            pg_temp.fails_with($q$update jobs.jobs set status = 'canceled' where id = pg_temp.job('c7')$q$, '23514'),
            pg_temp.fails_with($q$update jobs.jobs set status = 'new' where id = pg_temp.job('c7')$q$, '23514'),
            pg_temp.fails_with($q$update jobs.jobs set status = 'new' where id = pg_temp.job('e1')$q$, '23514'),
            pg_temp.fails_with($q$update jobs.jobs set status = 'accepted' where id = pg_temp.job('e1')$q$, '23514'),
            current_setting('test.illegal_move'), pg_temp.status_of('c1'))$$,
  $$values (true, true, true, true, true, true, true, 'illegal', 'arrived')$$,
  'Given a job, when it jumps out of order (accepted to arrived, new to done, on the way back to accepted, done or canceled to anything), then the database rejects it with 23514 and the status function answers illegal'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');

select results_eq(
  $$values (pg_temp.fails_with($q$select pg_temp.move('c5', 'done')$q$, '22023'),
            pg_temp.fails_with($q$select pg_temp.move('c5', 'canceled')$q$, '22023'),
            pg_temp.fails_with($q$select pg_temp.move('c5', 'offered')$q$, '22023'),
            pg_temp.status_of('c5'))$$,
  $$values (true, true, true, 'accepted')$$,
  'Given done, canceled or any status but on the way and arrived, when the tech sends it to the status function, then the database rejects it'
);
reset role;

select lives_ok(
  $$select pg_temp.walk('d2', null, array['offered']), pg_temp.walk('d3', null, array['accepted']),
           pg_temp.walk('d4', null, array['accepted', 'on_the_way']),
           pg_temp.walk('d5', null, array['accepted', 'on_the_way', 'arrived']);
    update jobs.jobs set status = 'canceled'
     where id in (pg_temp.job('d1'), pg_temp.job('d2'), pg_temp.job('d3'), pg_temp.job('d4'), pg_temp.job('d5'));
    update jobs.jobs set status = 'canceled' where id = pg_temp.job('d1')$$,
  'Given a job in any open status, when it is canceled, then the move is allowed'
);

-- Events

select results_eq(
  $$select job_id, from_status, to_status, user_id, occurred_at is not null
      from jobs.job_events where job_id in (pg_temp.job('c1'), pg_temp.job('c2'))
     order by job_id, occurred_at$$,
  $$values (pg_temp.job('c1'), null, 'new', null, true),
           (pg_temp.job('c1'), 'new', 'accepted', '00000000-0000-0000-0000-0000000030a0'::uuid, true),
           (pg_temp.job('c1'), 'accepted', 'on_the_way', '00000000-0000-0000-0000-0000000030a1'::uuid, true),
           (pg_temp.job('c1'), 'on_the_way', 'arrived', '00000000-0000-0000-0000-0000000030a1'::uuid, true),
           (pg_temp.job('c2'), null, 'new', null, true),
           (pg_temp.job('c2'), 'new', 'offered', '00000000-0000-0000-0000-0000000030a0'::uuid, true),
           (pg_temp.job('c2'), 'offered', 'accepted', '00000000-0000-0000-0000-0000000030a3'::uuid, true)$$,
  'Given a job, when it is created, offered, accepted and moved, then each change has one event row with old and new status, user and time'
);

select results_eq(
  $$select to_status, lat, lng, accuracy_m from jobs.job_events
     where job_id = pg_temp.job('c1') and from_status is not null and from_status <> 'new'
     order by occurred_at$$,
  $$values ('on_the_way', 30.2672::float8, -97.7431::float8, 12::float8),
           ('arrived', null, null, null)$$,
  'Given a move with a GPS point, when it is saved, then its event row has that point; a move without one has none'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select results_eq(
  $$select a ->> 'outcome', a #>> '{job,status}', pg_temp.event_count('c1')
      from (select pg_temp.move('c1', 'arrived') a) s$$,
  $$values ('moved', 'arrived', 4)$$,
  'Given the job''s own status again, when the tech sends it, then the job comes back and no event is added'
);

-- Who may move

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a3');
select results_eq(
  $$select pg_temp.move('c5', 'on_the_way') ->> 'outcome', pg_temp.status_of('c5')$$,
  $$values ('not_found', 'accepted')$$,
  'Given a job given to another tech, when a tech moves it, then the answer is not found'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a0');
select results_eq(
  $$select a ->> 'outcome', pg_temp.status_of('c2'),
           pg_temp.event_user('c2', 'on_the_way')
      from (select pg_temp.move('c2', 'on_the_way', 40.7, -74.0) a) s$$,
  $$values ('moved', 'on_the_way', '00000000-0000-0000-0000-0000000030a0'::uuid)$$,
  'Given the owner and a job given to a tech, when the owner moves it, then the move is saved with the owner as its user'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a4');
select throws_ok(
  $$select pg_temp.move('c3', 'on_the_way')$$,
  '42501', null,
  'Given a disabled tech, when they move their job, then the database rejects it'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000030a1');
select is(
  pg_temp.move('c0', 'on_the_way') ->> 'outcome',
  'not_found',
  'Given a job of another business, when the tech names it under their own business, then the answer is not found'
);
reset role;

-- Stuck

update jobs.jobs set status_changed_at = now() - interval '61 minutes' where id in (pg_temp.job('c6'), pg_temp.job('c9'));
update jobs.jobs set status_changed_at = now() - interval '59 minutes' where id = pg_temp.job('c8');
select results_eq(
  $$select j.status, (jobs.job_answer(j) ->> 'stuck')::boolean from jobs.jobs j
     where j.id in (pg_temp.job('c6'), pg_temp.job('c8'), pg_temp.job('c9')) order by j.id$$,
  $$values ('on_the_way', true), ('on_the_way', false), ('arrived', false)$$,
  'Given a job on the way for 61 minutes, when it is read, then it is stuck; on the way for 59 minutes, or arrived, it is not'
);

-- The table

select results_eq(
  $$values (pg_temp.fails_with($q$update jobs.job_events set lat = 0, lng = 0$q$, 'P0001'),
            pg_temp.fails_with($q$delete from jobs.job_events$q$, 'P0001'),
            pg_temp.fails_with($q$truncate jobs.job_events$q$, 'P0001'),
            pg_temp.fails_with($q$update jobs.job_events set lat = null, lng = null, accuracy_m = null, to_status = 'done'$q$, 'P0001'),
            pg_temp.fails_with($q$update jobs.job_events set lat = null, lng = null, accuracy_m = null, user_id = null$q$, 'P0001'))$$,
  $$values (true, true, true, true, true)$$,
  'Given an event row, when anyone updates or deletes it, then the database rejects it'
);

select set_config('test.erased', jobs.erase_event_points('00000000-0000-0000-0000-0000000030a1')::text, true);
select results_eq(
  $$select current_setting('test.erased')::int,
           (select count(*)::int from jobs.job_events where lat is not null and user_id = '00000000-0000-0000-0000-0000000030a1'),
           (select count(*)::int from jobs.job_events where lat is not null and user_id = '00000000-0000-0000-0000-0000000030a0'),
           (select count(*)::int from jobs.job_events where job_id = pg_temp.job('c1'))$$,
  $$values (1, 0, 1, 4)$$,
  'Given a person''s events with a point, when their points are erased, then each of their points is cleared, every event stays and other people''s points stay'
);

update jobs.jobs set deleted_at = now() where id = pg_temp.job('c9');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000030a1', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table ann_sees as select count(*)::int as n from jobs.job_events;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000030a0', 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table olive_sees as select array_agg(distinct business_id) as ids, count(*)::int as n,
  count(*) filter (where job_id = pg_temp.job('c9'))::int as deleted_n from jobs.job_events;
reset role;
select results_eq(
  $$select a.n, o.ids, o.n, o.deleted_n from ann_sees a, olive_sees o$$,
  $$values (0, array['00000000-0000-0000-0000-00000000300a'::uuid],
            (select count(*)::int from jobs.job_events
              where business_id = '00000000-0000-0000-0000-00000000300a' and job_id <> pg_temp.job('c9')), 0)$$,
  'Given events, when a tech reads the table, then they see none; the owner sees the business''s events, except those of a deleted job'
);

select is(
  (select array_agg(a.attname::text order by a.attname)
     from pg_attribute a
     left join audit.columns c on c.table_name = 'jobs.job_events' and c.column_name = a.attname
    where a.attrelid = 'jobs.job_events'::regclass and a.attnum > 0 and not a.attisdropped
      and (c.personal is null or c.personal)),
  array['accuracy_m', 'lat', 'lng'],
  'Given the events table, when its audit is checked, then every column is listed and only the point is personal'
);

select is(
  (select array_agg(a.attname::text order by a.attname)
     from pg_attribute a
    where a.attrelid = 'jobs.jobs'::regclass and a.attnum > 0 and not a.attisdropped
      and not exists (select 1 from audit.columns c
                       where c.table_name = 'jobs.jobs' and c.column_name = a.attname)),
  null,
  'Given the jobs table, when its audit is checked, then the new status time column is listed'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['jobs.move_status(uuid,uuid,text,double precision,double precision,double precision)',
                       'jobs.is_legal_move(text,text)', 'jobs.erase_event_points(uuid)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f like 'jobs.move_status%')),
  '{}'::text[],
  'Given the status function, when its grants are checked, then only the API role runs it'
);

select * from finish();
rollback;
