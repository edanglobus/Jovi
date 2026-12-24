-- B266 acceptance: the job search gains lead source, weekday, hour and "done in" filters, so a
-- This month bar opens exactly the jobs it counts. Spec: agent-os/specs/2026-12-18-2201-month-drilldown
-- jobs.search_jobs takes the 14 args of job_search.sql, then (B497 adds 3 more, null here, as the
-- API version before it calls it)
--   (lead_sources text[], weekdays int[], hours int[], done_from timestamptz, done_to timestamptz)
-- Weekday (0 Sunday to 6) and hour are of the job start (scheduled, else created) in the time zone
-- of the job's own business. done_from/done_to match done jobs closed in [from, to).
begin;
-- The helpers below call functions the migration makes; check them when called.
set local check_function_bodies = off;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Short ids: u('a','1') is a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-000' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- People: 1 owns A, 2 and 5 are techs in A, 3 owns A and B, 4 owns B.
-- A is Chicago, B is New York.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), now() from unnest(array['1','2','3','4','5']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), nm
    from unnest(array['1','2','3','4','5'], array['Ola','Tim','Max','Ben','Tam']) as t(n, nm);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.u('b', 'a'), 'A Locks', 'America/Chicago', 40),
  (pg_temp.u('b', 'b'), 'B Locks', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.u('f', n || r), pg_temp.u('b', n), k, k
    from unnest(array['a','b']) n, unnest(array['1','2'], array['owner','technician']) as x(r, k);
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.u('b', n), pg_temp.u('f', n || '1'), key from unnest(array['a','b']) n, identity.permissions
  union all
  select pg_temp.u('b', n), pg_temp.u('f', n || '2'), k
    from unnest(array['a','b']) n, unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.u('b', 'a'), pg_temp.u('a', '1'), pg_temp.u('f', 'a1'), true),
  (pg_temp.u('b', 'a'), pg_temp.u('a', '2'), pg_temp.u('f', 'a2'), true),
  (pg_temp.u('b', 'a'), pg_temp.u('a', '5'), pg_temp.u('f', 'a2'), true),
  (pg_temp.u('b', 'a'), pg_temp.u('a', '3'), pg_temp.u('f', 'a1'), true),
  (pg_temp.u('b', 'b'), pg_temp.u('a', '3'), pg_temp.u('f', 'b1'), true),
  (pg_temp.u('b', 'b'), pg_temp.u('a', '4'), pg_temp.u('f', 'b1'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('d', 'a'), pg_temp.u('b', 'a'), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.u('d', 'b'), pg_temp.u('b', 'b'), 'car_lockout', 'Car lockout', 'car', 30);
-- 'e' is the old version of A's type, renamed (B112): archived, replaced_by 'a'.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at, replaced_by)
values (pg_temp.u('d', 'e'), pg_temp.u('b', 'a'), 'car_lockout', 'Car unlock', 'car', 30, now(),
        pg_temp.u('d', 'a'));
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.u('c', 'a'), pg_temp.u('b', 'a'), '+15551110001', 'Cara', '1 Main St', 1),
  (pg_temp.u('c', 'b'), pg_temp.u('b', 'b'), '+15551110002', 'Cory', '1 Main St', 1);

-- Job `code` (two hex digits) in business n, held by user `tech` or nobody, of type `jt` (else n).
create function pg_temp.job(code text, n text, st text, tech text, lead text, scheduled timestamptz,
                            created timestamptz default '2030-10-01 00:00Z', jt text default null)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id, lead_source)
  values (pg_temp.u('e', code), pg_temp.u('b', n), pg_temp.u('c', n),
          pg_temp.u('d', coalesce(jt, n)), '1 Main St',
          pg_temp.u('a', coalesce(tech, '1')), created, scheduled, st,
          case when tech is null then null else pg_temp.u('a', tech) end, lead)
$$;
create function pg_temp.finish(code text, cents bigint, method text, closed timestamptz)
returns void language sql as $$
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'done', amount_cents = cents, payment_method = method,
         paid_to = 'tech', tech_percent = 40, tech_share_cents = cents * 40 / 100,
         business_share_cents = cents - cents * 40 / 100, closed_at = closed, closed_by = tech_id
   where id = pg_temp.u('e', code);
$$;

-- A, January 2031 (Chicago is UTC-6). Jan 4 is a Saturday.
--   01 google new  Sat 23:30 Chicago (Sun 05:30Z)    02 yelp accepted by 2  Mon 10:00
--   03 no source new Tue 10:00                       04 google done by 5 Wed 10:00, closed Jan 8
--   05 other new "now" job: not scheduled, created Sat Jan 11 09:15 Chicago (15:15Z)
select pg_temp.job('01', 'a', 'new', null, 'google', '2031-01-05 05:30Z');
select pg_temp.job('02', 'a', 'accepted', '2', 'yelp', '2031-01-06 16:00Z');
select pg_temp.job('03', 'a', 'new', null, null, '2031-01-07 16:00Z');
select pg_temp.job('04', 'a', 'accepted', '5', 'google', '2031-01-08 16:00Z');
select pg_temp.finish('04', 9000, 'cash', '2031-01-08 18:00Z');
select pg_temp.job('05', 'a', 'new', null, 'other', null, '2031-01-11 15:15Z');
-- B, Mon Jan 6 09:00 New York (14:00Z).
select pg_temp.job('41', 'b', 'new', null, 'google', '2031-01-06 14:00Z');
-- A, November 2030 (Chicago is UTC-6 from Nov 3), all done by 2 and closed in the month:
--   21 google cash $100 Sat 09:00     22 yelp card $200 Sat 09:30
--   23 google cash $50 Mon 09:00      24 no source card $70 Tue 10:00
-- Not in November: 31 done, closed Dec 15; 32 accepted, open.
select pg_temp.job('21', 'a', 'accepted', '2', 'google', '2030-11-09 15:00Z');
select pg_temp.finish('21', 10000, 'cash', '2030-11-10 17:00Z');
select pg_temp.job('22', 'a', 'accepted', '2', 'yelp', '2030-11-09 15:30Z');
select pg_temp.finish('22', 20000, 'card', '2030-11-11 17:00Z');
select pg_temp.job('23', 'a', 'accepted', '2', 'google', '2030-11-11 15:00Z');
select pg_temp.finish('23', 5000, 'cash', '2030-11-12 17:00Z');
select pg_temp.job('24', 'a', 'accepted', '2', null, '2030-11-12 16:00Z');
select pg_temp.finish('24', 7000, 'card', '2030-11-13 17:00Z');
select pg_temp.job('31', 'a', 'accepted', '2', 'google', '2030-12-14 16:00Z');
select pg_temp.finish('31', 4000, 'cash', '2030-12-15 18:00Z');
select pg_temp.job('32', 'a', 'accepted', '2', 'google', '2030-11-16 16:00Z');
-- A, February 2031, done by 2: 26 on the old type version 'e', 27 on the new one 'a'.
select pg_temp.job('26', 'a', 'accepted', '2', 'google', '2031-02-10 16:00Z', jt => 'e');
select pg_temp.finish('26', 6000, 'cash', '2031-02-10 18:00Z');
select pg_temp.job('27', 'a', 'accepted', '2', 'google', '2031-02-11 16:00Z');
select pg_temp.finish('27', 8000, 'cash', '2031-02-11 18:00Z');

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
-- The 19 argument search, every filter left out unless named. plpgsql, so the file loads before
-- the migration exists (red step); a missing function answers { error }.
create function pg_temp.s(biz text default null, leads text[] default null, wd int[] default null,
    hrs int[] default null, done_from timestamptz default null, done_to timestamptz default null,
    methods text[] default null, from_at timestamptz default null, to_at timestamptz default null,
    types text[] default null)
returns jsonb language plpgsql as $$
begin
  return jobs.search_jobs(
    case when biz is null then null else pg_temp.u('b', biz) end, null, null, null,
    case when types is null then null else array(select pg_temp.u('d', x) from unnest(types) x) end, null,
    methods, null, null, from_at, to_at, null, null, 50, leads, wd, hrs, done_from, done_to);
exception when undefined_function then
  return jsonb_build_object('error', sqlerrm);
end
$$;
-- The last two digits of each job id, in list order.
create function pg_temp.ids(answer jsonb) returns text language sql as $$
  select case when answer ? 'error' then 'ERROR ' || (answer ->> 'error')
    else coalesce((select string_agg(right(i.value ->> 'id', 2), ',' order by i.ordinality)
                     from jsonb_array_elements(answer -> 'items') with ordinality i(value, ordinality)), '') end
$$;
-- "jobs|amount_cents" of the first totals line.
create function pg_temp.tot(answer jsonb) returns text language sql as $$
  select coalesce((answer #>> '{totals,0,jobs}') || '|' || (answer #>> '{totals,0,amount_cents}'), 'none')
$$;
-- "jobs_done|revenue_cents" of one line of A's November 2030 breakdowns.
create function pg_temp.line(list text, key text, val text) returns text language plpgsql as $$
begin
  return coalesce((select (e ->> 'jobs_done') || '|' || (e ->> 'revenue_cents')
                     from jsonb_array_elements(analytics.month_breakdowns(pg_temp.u('b', 'a'), '2030-11') -> line.list) e
                    where e ->> line.key = line.val), 'missing');
end
$$;

-- Jan 2031 start range, Chicago November done range.
create function pg_temp.jan() returns timestamptz[] language sql as $$
  select array['2031-01-01 00:00Z', '2031-02-01 00:00Z']::timestamptz[]
$$;

-- Schema (run as the owner of the database).
select is(
  (select case when to_regprocedure('jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz, timestamptz, text[], timestamptz, timestamptz, boolean)') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz, timestamptz, text[], timestamptz, timestamptz, boolean)') is null
       or has_function_privilege(r, to_regprocedure('jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz, timestamptz, text[], timestamptz, timestamptz, boolean)')::oid, 'EXECUTE')),
  'jovi_api',
  'Given the migration, when it ran, then only jovi_api may call the 23 argument jobs.search_jobs (B564), and the older ones are gone'
);

select pg_temp.as_caller(pg_temp.u('a', '1'));

select is(
  pg_temp.ids(pg_temp.s(leads => array['google'], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '04,01',
  '[D1] Given jobs from google, yelp and none, when searched with lead_sources {google}, then only the google jobs come, of any status'
);
select is(
  pg_temp.ids(pg_temp.s(wd => array[6], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2]))
    || '|' || pg_temp.ids(pg_temp.s(wd => array[0], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '05,01|',
  '[D2] Given a Chicago business and a job scheduled Saturday 23:30 Chicago (Sunday 05:30 UTC), when searched with weekdays {6}, then it comes, and with {0} it does not'
);
select is(
  pg_temp.ids(pg_temp.s(hrs => array[23], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2]))
    || '|' || pg_temp.ids(pg_temp.s(hrs => array[5], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '01|',
  '[D3] Given that job, when searched with hours {23}, then it comes, and with {5} it does not'
);
select is(
  pg_temp.ids(pg_temp.s(wd => array[6], hrs => array[9], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '05',
  '[D4] Given a now job (no scheduled time), when searched by weekday and hour, then its created time in the business zone is used'
);
select is(
  pg_temp.ids(pg_temp.s(done_from => '2030-11-01 05:00Z', done_to => '2030-12-01 06:00Z')),
  '24,23,22,21',
  '[D5] Given a done job closed in November and one closed in December, and an open job, when searched with done_from and done_to of November, then only the November done jobs come'
);
select is(
  pg_temp.tot(pg_temp.s(done_from => '2030-11-01 05:00Z', done_to => '2030-12-01 06:00Z', methods => array['cash'])),
  pg_temp.line('by_payment_method', 'method', 'cash'),
  '[D6] Given done jobs of one month with cash and card, when searched with that month''s done range and methods {cash}, then the count and amount equal the cash line of analytics.month_breakdowns'
);
select is(
  pg_temp.tot(pg_temp.s(done_from => '2030-11-01 05:00Z', done_to => '2030-12-01 06:00Z', wd => array[6])),
  pg_temp.line('by_weekday', 'weekday', '6'),
  '[D7] Given the same month, when searched with done range and weekdays {6}, then the count and amount equal that weekday line of analytics.month_breakdowns'
);
select is(
  pg_temp.tot(pg_temp.s(done_from => '2030-11-01 05:00Z', done_to => '2030-12-01 06:00Z', hrs => array[9])),
  pg_temp.line('by_hour', 'hour', '9'),
  '[D7] Given the same month, when searched with done range and hours {9}, then the count and amount equal that hour line of analytics.month_breakdowns'
);
select is(
  pg_temp.tot(pg_temp.s(done_from => '2030-11-01 05:00Z', done_to => '2030-12-01 06:00Z', leads => array['google'])),
  pg_temp.line('by_lead_source', 'lead_source', 'google'),
  '[D7] Given the same month, when searched with done range and lead_sources {google}, then the count and amount equal that source line of analytics.month_breakdowns'
);

select is(
  pg_temp.ids(pg_temp.s(done_from => '2031-02-01 06:00Z', done_to => '2031-03-01 06:00Z', types => array['a']))
    || '|' || pg_temp.ids(pg_temp.s(done_from => '2031-02-01 06:00Z', done_to => '2031-03-01 06:00Z', types => array['e'])),
  '27,26|27,26',
  '[D9] Given a renamed job type with done jobs on its old and new versions, when searched with job_type_ids of either version, then the jobs of every version come'
);
select is(
  pg_temp.s(done_from => '2031-02-01 06:00Z', done_to => '2031-03-01 06:00Z', types => array['a'])
    #>> '{totals,0,jobs}',
  (select e ->> 'jobs_done'
     from jsonb_array_elements(analytics.month_breakdowns(pg_temp.u('b', 'a'), '2031-02') -> 'profit_by_job_type') e
    where e ->> 'job_type_id' = pg_temp.u('d', 'a')::text),
  '[D9] Given the same month, when searched with the profit by job type bar''s id, then the count equals that bar''s jobs_done in analytics.month_breakdowns'
);

select pg_temp.as_caller(pg_temp.u('a', '3'));
select is(
  pg_temp.ids(pg_temp.s(hrs => array[9], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '05,41',
  '[D8] Given two businesses in different zones, when searched across both with hours {9}, then each job is matched by its own business''s zone'
);

select pg_temp.as_caller(pg_temp.u('a', '2'));
select is(
  pg_temp.ids(pg_temp.s(hrs => array[10], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '02',
  '[P1] Given a tech in business A, when they search with the new filters, then only their own jobs come'
);

select pg_temp.as_caller(pg_temp.u('a', '1'));
select is(
  pg_temp.ids(pg_temp.s(hrs => array[9], from_at => (pg_temp.jan())[1], to_at => (pg_temp.jan())[2])),
  '05',
  '[P2] Given an owner of A only, when they search with the new filters across their businesses, then no job of B comes'
);
select ok(
  pg_temp.fails_with(format('select pg_temp.s(biz => %L, hrs => array[9])', 'b'), '42501'),
  '[P2] Given an owner of A only, when they search with the new filters and business B, then the database refuses (42501)'
);

select * from finish();
rollback;
