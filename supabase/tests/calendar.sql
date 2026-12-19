-- B23 acceptance: the owner's calendar, the overlap check on assign, the 30-minute reminder.
-- Spec: agent-os/specs/2026-12-14-2030-calendar
-- The API calls jobs.calendar and dispatch.assign_job as the role jovi_api with the caller's
-- claims, and the reminder sweep as jovi_api with no claims (a timer is not a person).
-- Calendar days are in January 2031 (no clock needed); reminder jobs sit around now().
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Olive owns Key Pro (New York). Ann, Dan and Mike are its techs; Zed and Ted were techs and are
-- disabled. Bob owns Bob Locks (Chicago), Bo is its tech.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000047a0', '+15550004710', now()),
  ('00000000-0000-0000-0000-0000000047a1', '+15550004711', now()),
  ('00000000-0000-0000-0000-0000000047a2', '+15550004712', now()),
  ('00000000-0000-0000-0000-0000000047a3', '+15550004713', now()),
  ('00000000-0000-0000-0000-0000000047a4', '+15550004714', now()),
  ('00000000-0000-0000-0000-0000000047a5', '+15550004715', now()),
  ('00000000-0000-0000-0000-0000000047b0', '+15550004720', now()),
  ('00000000-0000-0000-0000-0000000047b1', '+15550004721', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000047a0', '+15550004710', 'Olive'),
  ('00000000-0000-0000-0000-0000000047a1', '+15550004711', 'Mike'),
  ('00000000-0000-0000-0000-0000000047a2', '+15550004712', 'Ann'),
  ('00000000-0000-0000-0000-0000000047a3', '+15550004713', 'Dan'),
  ('00000000-0000-0000-0000-0000000047a4', '+15550004714', 'Zed'),
  ('00000000-0000-0000-0000-0000000047a5', '+15550004715', 'Ted'),
  ('00000000-0000-0000-0000-0000000047b0', '+15550004720', 'Bob'),
  ('00000000-0000-0000-0000-0000000047b1', '+15550004721', 'Bo');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000470a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000470b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000047ad', '00000000-0000-0000-0000-00000000470a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000047ae', '00000000-0000-0000-0000-00000000470a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000047bd', '00000000-0000-0000-0000-00000000470b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000047be', '00000000-0000-0000-0000-00000000470b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000470a'::uuid, '00000000-0000-0000-0000-0000000047ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000470b', '00000000-0000-0000-0000-0000000047bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000470b', '00000000-0000-0000-0000-0000000047be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a0', '00000000-0000-0000-0000-0000000047ad', true),
  ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a1', '00000000-0000-0000-0000-0000000047ae', true),
  ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a2', '00000000-0000-0000-0000-0000000047ae', true),
  ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a3', '00000000-0000-0000-0000-0000000047ae', true),
  ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a4', '00000000-0000-0000-0000-0000000047ae', true),
  ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a5', '00000000-0000-0000-0000-0000000047ae', false),
  ('00000000-0000-0000-0000-00000000470b', '00000000-0000-0000-0000-0000000047b0', '00000000-0000-0000-0000-0000000047bd', true),
  ('00000000-0000-0000-0000-00000000470b', '00000000-0000-0000-0000-0000000047b1', '00000000-0000-0000-0000-0000000047be', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000047e1', '00000000-0000-0000-0000-00000000470a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000047e2', '00000000-0000-0000-0000-00000000470a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000047e3', '00000000-0000-0000-0000-00000000470b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000047f1', '00000000-0000-0000-0000-00000000470a', '+15551117777', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000047f3', '00000000-0000-0000-0000-00000000470b', '+15553337777', null, null, 1);

-- A Key Pro job: short id, status, tech, job type (e1 = 30 min, e2 = 60 min), scheduled, made.
create function pg_temp.add_job(n text, status text, tech text, kind text, scheduled timestamptz,
                                made timestamptz default '2031-01-06 12:00Z')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id)
  values (('00000000-0000-0000-0000-0000000047' || n)::uuid, '00000000-0000-0000-0000-00000000470a',
          '00000000-0000-0000-0000-0000000047f1', ('00000000-0000-0000-0000-0000000047' || kind)::uuid,
          '1 Main St', '00000000-0000-0000-0000-0000000047a0', made, scheduled, status,
          case when tech is null then null else ('00000000-0000-0000-0000-0000000047' || tech)::uuid end)
$$;
-- Walks an accepted job to done, as the status trigger asks.
create function pg_temp.finish_job(n text) returns void language sql as $$
  update jobs.jobs set status = 'on_the_way' where id = ('00000000-0000-0000-0000-0000000047' || n)::uuid;
  update jobs.jobs set status = 'arrived' where id = ('00000000-0000-0000-0000-0000000047' || n)::uuid;
  update jobs.jobs set status = 'done', amount_cents = 18000, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = 7200, business_share_cents = 10800,
         closed_at = scheduled_at, closed_by = tech_id
   where id = ('00000000-0000-0000-0000-0000000047' || n)::uuid;
$$;

-- Monday 2031-01-06 in New York runs 05:00Z on the 6th to 05:00Z on the 7th.
-- c1 Mike 10:00 NY; c2 new 12:00 NY; c3 offered 13:00 NY; c4 a "now" job made 11:00 NY;
-- c5 Ann 23:30 NY; c6 canceled; c7 deleted; c8 done by Mike 08:00 NY; c9 Tuesday 10:00 NY;
-- cb Sunday 23:00 NY (Monday in UTC); ca next Monday 10:00 NY; cc Zed (disabled since) Wednesday.
select pg_temp.add_job('c1', 'accepted', 'a1', 'e1', '2031-01-06 15:00Z');
select pg_temp.add_job('c2', 'new', null, 'e2', '2031-01-06 17:00Z');
select pg_temp.add_job('c3', 'offered', null, 'e1', '2031-01-06 18:00Z');
select pg_temp.add_job('c4', 'new', null, 'e1', null, '2031-01-06 16:00Z');
select pg_temp.add_job('c5', 'accepted', 'a2', 'e1', '2031-01-07 04:30Z');
select pg_temp.add_job('c6', 'new', null, 'e1', '2031-01-06 19:00Z');
update jobs.jobs set status = 'canceled', closed_at = '2031-01-06 13:00Z',
       closed_by = '00000000-0000-0000-0000-0000000047a0', cancel_reason = 'Customer called off'
 where id = '00000000-0000-0000-0000-0000000047c6';
select pg_temp.add_job('c7', 'new', null, 'e1', '2031-01-06 20:00Z');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000047c7';
select pg_temp.add_job('c8', 'accepted', 'a1', 'e1', '2031-01-06 13:00Z');
select pg_temp.finish_job('c8');
select pg_temp.add_job('c9', 'accepted', 'a1', 'e1', '2031-01-07 15:00Z');
select pg_temp.add_job('cb', 'accepted', 'a2', 'e1', '2031-01-13 04:00Z');
select pg_temp.add_job('ca', 'accepted', 'a2', 'e1', '2031-01-13 15:00Z');
select pg_temp.add_job('cc', 'accepted', 'a4', 'e1', '2031-01-08 15:00Z');
update identity.memberships set active = false
 where user_id = '00000000-0000-0000-0000-0000000047a4';
-- Bob Locks: Bo holds a job on the same Monday.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       scheduled_at, status, tech_id) values
  ('00000000-0000-0000-0000-0000000047d1', '00000000-0000-0000-0000-00000000470b', '00000000-0000-0000-0000-0000000047f3',
   '00000000-0000-0000-0000-0000000047e3', '9 Elm St', '00000000-0000-0000-0000-0000000047b0', '2031-01-06 12:00Z',
   '2031-01-06 16:00Z', 'accepted', '00000000-0000-0000-0000-0000000047b1');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.as_system() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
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
-- Job ids of a calendar answer, short and sorted.
create function pg_temp.ids(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(right(r->>'id', 2), ',' order by right(r->>'id', 2)), '')
    from jsonb_array_elements(answer->'jobs') r
$$;
-- One job of a calendar answer.
create function pg_temp.row_of(answer jsonb, n text) returns jsonb language sql as $$
  select r from jsonb_array_elements(answer->'jobs') r where right(r->>'id', 2) = n
$$;
-- Tech names of a calendar answer, in the answer's order.
create function pg_temp.techs(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(t->>'name', ',' order by o), '')
    from jsonb_array_elements(answer->'techs') with ordinality as x(t, o)
$$;
create temp table answers (name text primary key, answer jsonb);
grant all on answers to public;

-- Olive asks for Monday, Tuesday and the week, through the granted door.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000047a0');
insert into answers values
  ('monday', jobs.calendar('00000000-0000-0000-0000-00000000470a', '2031-01-06', 1)),
  ('tuesday', jobs.calendar('00000000-0000-0000-0000-00000000470a', '2031-01-07', 1)),
  ('week', jobs.calendar('00000000-0000-0000-0000-00000000470a', '2031-01-06', 7));
reset role;

select is(
  (select (r->>'tech_id') || ' ' || (r->>'start')::timestamptz::text || ' ' || (r->>'minutes') || ' ' || (r->>'status')
     from answers, pg_temp.row_of(answer, 'c1') r where name = 'monday'),
  '00000000-0000-0000-0000-0000000047a1 ' || '2031-01-06 15:00Z'::timestamptz::text || ' 30 accepted',
  'Given a job accepted by a tech and scheduled today at 10:00 business time, when the owner asks the calendar for today, then it is in that tech''s column starting 10:00 with its job type''s length'
);
select is(
  (select (pg_temp.row_of(answer, 'c2')->'tech_id') || (pg_temp.row_of(answer, 'c3')->'tech_id')
     from answers where name = 'monday'),
  '[null, null]'::jsonb,
  'Given a job not taken yet (new or offered) scheduled today, when the owner asks the calendar, then it shows under Unassigned (no tech)'
);
select is(
  (select (pg_temp.row_of(answer, 'c2')->>'minutes')::int from answers where name = 'monday'), 60,
  'a block''s length is its job type''s duration'
);
select is(
  (select (pg_temp.row_of(answer, 'c4')->>'start')::timestamptz from answers where name = 'monday'),
  '2031-01-06 16:00Z'::timestamptz,
  'Given a "now" job (no scheduled time), when the owner asks the calendar for the day it was made, then it starts when it was made'
);
select is(
  (select (pg_temp.ids(answer) like '%c5%')::text from answers where name = 'monday')
    || '/' || (select (pg_temp.ids(answer) like '%c5%')::text from answers where name = 'tuesday'),
  'true/false',
  'Given a job at 23:30 business time, when the owner asks for that day, then it is there, and not in the next day, even when the server''s day differs'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'monday'), 'c1,c2,c3,c4,c5,c8',
  'Given a canceled or deleted job, when the owner asks the calendar, then it does not show; a done job shows'
);
select is(
  (select pg_temp.row_of(answer, 'c8')->>'status' from answers where name = 'monday'), 'done',
  'a done job keeps its status (Closed color)'
);
select is(
  (select pg_temp.ids(answer) from answers where name = 'week'), 'c1,c2,c3,c4,c5,c8,c9,cb,cc',
  'Given `days` 7, when the owner asks from a Monday, then jobs of that Monday to Sunday show and none of the next Monday'
);
select is(
  (select string_agg(right(r->>'id', 2), ',' order by o)
     from answers, jsonb_array_elements(answer->'jobs') with ordinality as j(r, o) where name = 'week'),
  'c8,c1,c4,c2,c3,c5,c9,cc,cb',
  'the jobs come ordered by start'
);
select is(
  (select pg_temp.techs(answer) from answers where name = 'monday'), 'Ann,Dan,Mike,Olive',
  'Given active techs with no jobs, when the owner asks the calendar, then each still has a column, sorted by name'
);
select is(
  (select pg_temp.techs(answer) from answers where name = 'week'), 'Ann,Dan,Mike,Olive,Zed',
  'a disabled tech shows only if they hold a job in those days'
);
select is(
  (select answer->>'time_zone' || ' ' || (answer->>'from') || ' ' || (answer->>'days') from answers where name = 'week'),
  'America/New_York 2031-01-06 7',
  'the answer carries the business time zone, the first day and the number of days'
);
select ok(
  (select pg_temp.row_of(answer, 'c1') ? 'address'
          and not (pg_temp.row_of(answer, 'c1') ?| array['customer_id', 'phone', 'amount_cents'])
     from answers where name = 'monday'),
  'a block carries the address only, no phone, customer id or money'
);
select is(
  (select (pg_temp.ids(answer) like '%d1%')::text || '/' || (pg_temp.techs(answer) like '%Bo%')::text
     from answers where name = 'monday'),
  'false/false',
  'Given two businesses, when the owner of one asks the calendar, then no job or tech of the other shows'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000047a1');
select ok(
  pg_temp.fails_with($$select jobs.calendar('00000000-0000-0000-0000-00000000470a', '2031-01-06', 1)$$, '42501'),
  'Given a person without `job.view_all` (a tech), when they ask the calendar, then the database refuses (42501)'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000047b0');
select ok(
  pg_temp.fails_with($$select jobs.calendar('00000000-0000-0000-0000-00000000470a', '2031-01-06', 1)$$, '42501'),
  'Given someone not in the business, when they ask the calendar, then the database refuses'
);
reset role;

-- Overlap, on February days. Mike holds o1 (60 min) 16:30 to 17:30 NY on Monday 2031-02-03;
-- o2 (60 min) starts 17:00. o3 ends 17:00 NY on Tuesday; o4 starts 17:00. On Wednesday o5 (done),
-- o6 (canceled) and o7 (deleted) all meet o8 at 17:00.
select pg_temp.add_job('01', 'accepted', 'a1', 'e2', '2031-02-03 21:30Z');
select pg_temp.add_job('02', 'new', null, 'e2', '2031-02-03 22:00Z');
select pg_temp.add_job('03', 'accepted', 'a1', 'e2', '2031-02-04 21:00Z');
select pg_temp.add_job('04', 'new', null, 'e2', '2031-02-04 22:00Z');
select pg_temp.add_job('05', 'accepted', 'a1', 'e2', '2031-02-05 21:30Z');
select pg_temp.finish_job('05');
select pg_temp.add_job('06', 'accepted', 'a1', 'e2', '2031-02-05 21:30Z');
update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000000047a0',
       cancel_reason = 'Customer called off'
 where id = '00000000-0000-0000-0000-000000004706';
select pg_temp.add_job('07', 'accepted', 'a1', 'e2', '2031-02-05 21:30Z');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-000000004707';
select pg_temp.add_job('08', 'new', null, 'e2', '2031-02-05 22:00Z');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000047a0');
insert into answers values
  ('busy', dispatch.assign_job('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-000000004702',
                               '00000000-0000-0000-0000-0000000047a1', false));
reset role;
select is(
  (select answer from answers where name = 'busy'),
  '{"outcome": "tech_busy", "busy_job_ids": ["00000000-0000-0000-0000-000000004701"]}'::jsonb,
  'Given Mike holds an accepted job 16:30 to 17:30, when the owner assigns him a job 17:00 for 60 min, then the answer is tech_busy with the busy job id'
);
select is(
  (select status || '/' || coalesce(tech_id::text, 'none') from jobs.jobs where id = '00000000-0000-0000-0000-000000004702'),
  'new/none',
  'and nothing changes'
);
-- A second connection is needed to race two assigns (B63); here we check the assign holds the
-- tech's lock until commit, so a second assign for Mike would wait and then see this one.
select ok(
  (select exists (
     select 1 from pg_locks l,
            pg_catalog.hashtextextended('jobs.tech_time:00000000-0000-0000-0000-00000000470a:'
                                        || '00000000-0000-0000-0000-0000000047a1', 0) k
      where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
        and l.classid::bigint = (k >> 32) & 4294967295 and l.objid::bigint = k & 4294967295)),
  'Given two assigns to one tech at once, when the first checks overlap, then it holds the tech''s lock until commit'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000047a0');
insert into answers values
  ('anyway', dispatch.assign_job('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-000000004702',
                                 '00000000-0000-0000-0000-0000000047a1', true)),
  ('touching', dispatch.assign_job('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-000000004704',
                                   '00000000-0000-0000-0000-0000000047a1', false)),
  ('closed', dispatch.assign_job('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-000000004708',
                                 '00000000-0000-0000-0000-0000000047a1', false));
reset role;
select is(
  (select answer->>'outcome' || '/' || (answer->'job'->>'tech_id') from answers where name = 'anyway'),
  'assigned/00000000-0000-0000-0000-0000000047a1',
  'Given the same, when the owner assigns again with `allowOverlap` true, then the job is assigned to Mike'
);
select is(
  (select answer->>'outcome' from answers where name = 'touching'), 'assigned',
  'Given Mike''s other job ends at 17:00, when the owner assigns him a job starting 17:00, then it is assigned (touching is not overlap)'
);
select is(
  (select answer->>'outcome' from answers where name = 'closed'), 'assigned',
  'Given Mike''s overlapping job is done, canceled or deleted, when the owner assigns him the job, then it is assigned'
);

-- Reminders, around now(). Mike: 11 in 20 min (due), 12 in 45 min, 13 in 10 min but on the way,
-- 18 5 min ago. Not taken: 14 in 10 min. 15 canceled, 16 deleted, 17 a "now" job.
-- Ann turned job_reminder off; 19 is hers in 15 min.
select pg_temp.add_job('11', 'accepted', 'a1', 'e1', now() + interval '20 minutes');
select pg_temp.add_job('12', 'accepted', 'a1', 'e1', now() + interval '45 minutes');
select pg_temp.add_job('13', 'accepted', 'a1', 'e1', now() + interval '10 minutes');
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-000000004713';
select pg_temp.add_job('14', 'new', null, 'e1', now() + interval '10 minutes');
select pg_temp.add_job('15', 'accepted', 'a1', 'e1', now() + interval '10 minutes');
update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = '00000000-0000-0000-0000-0000000047a0',
       cancel_reason = 'Customer called off'
 where id = '00000000-0000-0000-0000-000000004715';
select pg_temp.add_job('16', 'accepted', 'a1', 'e1', now() + interval '10 minutes');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-000000004716';
select pg_temp.add_job('17', 'accepted', 'a1', 'e1', null, now());
select pg_temp.add_job('18', 'accepted', 'a1', 'e1', now() - interval '5 minutes');
select pg_temp.add_job('19', 'accepted', 'a2', 'e1', now() + interval '15 minutes');
-- Zed is disabled but still holds 1a in 10 min.
select pg_temp.add_job('1a', 'accepted', 'a4', 'e1', now() + interval '10 minutes');
insert into messaging.settings (business_id, user_id, category, enabled)
  values ('00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a2', 'job_reminder', false);

-- Who got a job_reminder for a job (reads as the owner of the database).
create function pg_temp.reminded(n text) returns text language sql security definer as $$
  select coalesce(string_agg(u.name, ',' order by u.name), '')
    from messaging.notifications x join identity.users u on u.id = x.user_id
   where x.job_id = ('00000000-0000-0000-0000-0000000047' || n)::uuid and x.category = 'job_reminder'
$$;
create function pg_temp.reminders() returns bigint language sql security definer as $$
  select count(*) from messaging.notifications
   where category = 'job_reminder' and business_id = '00000000-0000-0000-0000-00000000470a'
$$;

select pg_temp.as_system();
insert into answers values ('sweep1', messaging.remind_scheduled_jobs(30, 100));
insert into answers values ('sweep2', messaging.remind_scheduled_jobs(30, 100));
reset role;

select is(
  pg_temp.reminded('11') || '/' || (select jsonb_array_length(answer->'notifications') from answers where name = 'sweep1'),
  'Mike/1',
  'Given an accepted job scheduled 30 minutes from now or less, when the sweep runs, then its tech gets one `job_reminder` notification'
);
select is(
  (select jsonb_array_length(answer->'notifications') from answers where name = 'sweep2')::text
    || '/' || pg_temp.reminders()::text,
  '0/1',
  'Given the sweep runs again, when the reminder was already made, then no second one is made'
);
select ok(
  -- B204: a reminder holds the job time it reminds of; one per job, tech and time.
  pg_temp.fails_with($$insert into messaging.notifications (business_id, user_id, category, job_id, remind_for)
    select '00000000-0000-0000-0000-00000000470a', '00000000-0000-0000-0000-0000000047a1', 'job_reminder',
           j.id, j.scheduled_at from jobs.jobs j where j.id = '00000000-0000-0000-0000-000000004711'$$, '23505'),
  'Given two sweeps run at once, when the reminder was already made, then no second one is made (one per job and tech)'
);
select is(
  pg_temp.reminded('1a'), '',
  'Given a tech was disabled but still holds an accepted job soon, when the sweep runs, then no reminder is made'
);
select is(
  pg_temp.reminded('19'), '',
  'Given the tech turned `job_reminder` off in that business, when the sweep runs, then no reminder is made'
);
select is(
  pg_temp.reminded('12') || '|' || pg_temp.reminded('13') || '|' || pg_temp.reminded('14') || '|'
    || pg_temp.reminded('15') || '|' || pg_temp.reminded('16') || '|' || pg_temp.reminded('17') || '|'
    || pg_temp.reminded('18'),
  '||||||',
  'Given a job scheduled more than 30 minutes ahead, already started, not taken, canceled or deleted, or a "now" job, when the sweep runs, then no reminder is made'
);

select is(
  (select string_agg(r || ':' || f, ',' order by r, f)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r,
          unnest(array['messaging.remind_scheduled_jobs(integer, integer)',
                       'jobs.tech_busy_job_ids(uuid, uuid, uuid)']) f
    where has_function_privilege(r, f, 'EXECUTE')),
  'jovi_api:messaging.remind_scheduled_jobs(integer, integer)',
  'Given a person other than jovi_api, when they call the reminder sweep or the busy check directly, then the database refuses'
);

select * from finish();
rollback;
