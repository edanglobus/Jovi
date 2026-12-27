-- B242 acceptance: one month's done jobs and revenue by area (the job's picked place: city, else
-- ZIP), in the business time zone. Spec: agent-os/specs/2026-12-19-0105-month-by-area
-- The API calls analytics.month_by_area as the role jovi_api, with the caller's token claims set.
-- analytics reads done jobs only through the jobs door jobs.done_areas_in (granted to no one).
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

select has_function('analytics', 'month_by_area', array['uuid', 'text'],
  'analytics.month_by_area(business, month) exists');
select has_function('jobs', 'done_areas_in', array['uuid', 'timestamp with time zone', 'timestamp with time zone'],
  'jobs.done_areas_in(business, from, to) exists');

-- Olive owns Key Pro (Chicago, Austin area). Ann and Dan are its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-000000242a00', '+15550242100', now()),
  ('00000000-0000-0000-0000-000000242a01', '+15550242101', now()),
  ('00000000-0000-0000-0000-000000242a03', '+15550242103', now()),
  ('00000000-0000-0000-0000-000000242b00', '+15550242200', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-000000242a00', '+15550242100', 'Olive'),
  ('00000000-0000-0000-0000-000000242a01', '+15550242101', 'Ann'),
  ('00000000-0000-0000-0000-000000242a03', '+15550242103', 'Dan'),
  ('00000000-0000-0000-0000-000000242b00', '+15550242200', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-000000242a0a', 'Key Pro', 'America/Chicago', 40),
  ('00000000-0000-0000-0000-000000242b0b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-000000242ad0', '00000000-0000-0000-0000-000000242a0a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-000000242ae0', '00000000-0000-0000-0000-000000242a0a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-000000242bd0', '00000000-0000-0000-0000-000000242b0b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-000000242a0a'::uuid, '00000000-0000-0000-0000-000000242ad0'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-000000242b0b', '00000000-0000-0000-0000-000000242bd0', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-000000242a0a', '00000000-0000-0000-0000-000000242ae0', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-000000242a0a', '00000000-0000-0000-0000-000000242a00', '00000000-0000-0000-0000-000000242ad0', true),
  ('00000000-0000-0000-0000-000000242a0a', '00000000-0000-0000-0000-000000242a01', '00000000-0000-0000-0000-000000242ae0', true),
  ('00000000-0000-0000-0000-000000242a0a', '00000000-0000-0000-0000-000000242a03', '00000000-0000-0000-0000-000000242ae0', true),
  ('00000000-0000-0000-0000-000000242b0b', '00000000-0000-0000-0000-000000242b00', '00000000-0000-0000-0000-000000242bd0', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-000000242e01', '00000000-0000-0000-0000-000000242a0a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-000000242e09', '00000000-0000-0000-0000-000000242b0b', 'rekey', 'Rekey', 'key', 60);
-- f01 Carla (Key Pro), f02 Erin (Key Pro, erased below), f03 (Bob Locks).
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-000000242f01', '00000000-0000-0000-0000-000000242a0a', '+15551242001', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-000000242f02', '00000000-0000-0000-0000-000000242a0a', '+15551242002', 'Erin', '9 Elm St', 1),
  ('00000000-0000-0000-0000-000000242f03', '00000000-0000-0000-0000-000000242b0b', '+15551242003', null, null, 1);

-- Fixture helpers, as the database owner. A done job walks the legal order first.
create function pg_temp.id(tail text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000242' || tail)::uuid
$$;

create function pg_temp.new_job(job uuid, customer text default 'f01',
                                business uuid default '00000000-0000-0000-0000-000000242a0a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at)
  select new_job.job, new_job.business, pg_temp.id(new_job.customer),
         case when new_job.business = pg_temp.id('a0a') then pg_temp.id('e01') else pg_temp.id('e09') end,
         '1 Main St, Austin, TX 78701',
         case when new_job.business = pg_temp.id('a0a') then pg_temp.id('a00') else pg_temp.id('b00') end,
         '2025-01-01 12:00Z', '2025-01-02 15:00Z'
$$;

create function pg_temp.done(job uuid, tech text, amount bigint, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where jobs.id = done.job;
  update jobs.jobs set status = 'on_the_way' where jobs.id = done.job;
  update jobs.jobs set status = 'arrived' where jobs.id = done.job;
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'cash',
         paid_to = 'business', tech_percent = 40, tech_share_cents = done.amount * 40 / 100,
         business_share_cents = done.amount - done.amount * 40 / 100,
         closed_at = done.closed, closed_by = pg_temp.id(done.tech)
   where jobs.id = done.job;
end
$$;

create function pg_temp.place(job uuid, city text, zip text,
                              business uuid default '00000000-0000-0000-0000-000000242a0a')
returns void language sql as $$
  insert into jobs.job_places (job_id, business_id, city, postal_code, lat, lng)
  values (place.job, place.business, place.city, place.zip, 30.2672, -97.7431)
$$;

-- Key Pro, November 2026 (Chicago is UTC-6 after Nov 1), every job done unless said:
--   d01 Ann  $300            Austin, ZIP 78701       (city wins over ZIP)
--   d02 Dan  $200            Round Rock
--   d03 Ann  $150 -> $250    Austin, no ZIP          (amount corrected)
--   d04 Dan  $100            no city, ZIP 78701      ("78701" line)
--   d05 Ann  $120            typed address, no place (null line)
--   d06 Dan  $80             place with no city or ZIP (null line)
--   d07 Ann  $90             Austin, edited to Round Rock
--   d09 Ann  $60             Pflugerville, closed Nov 30 23:30 Chicago (Dec 1 05:30Z)
--   d10 Dan  $50             Cedar Park
--   So: Austin 2 $550, Round Rock 2 $290, 78701 1 $100, Pflugerville 1 $60, Cedar Park 1 $50,
--   null 2 $200; total 9 jobs $1,250.
--   Nowhere: x1 Leander canceled; x2 Leander $999 done then deleted; x3 Leander $77 closed
--   Oct 31 23:30 Chicago (Nov 1 04:30Z); d11 Hutto $40 closed Oct 15 2026.
-- Key Pro, 2025: March Round Rock $100 (Ann) and Austin $100 (Dan), a tie. May: nothing.
--   June: d08 Dan $70 Georgetown for Erin, whose details are erased (her places go).
-- Bob Locks, November 2026: b01 Bob $123.45 Austin.
select pg_temp.new_job(pg_temp.id(n)) from unnest(array['d01', 'd02', 'd03', 'd04', 'd05', 'd06', 'd07',
  'd09', 'd10', 'd11', 'c01', 'c02', 'c03', 'd21', 'd22']) n;
select pg_temp.new_job(pg_temp.id('d08'), 'f02');
select pg_temp.new_job(pg_temp.id('b01'), 'f03', pg_temp.id('b0b'));

select pg_temp.done(pg_temp.id('d01'), 'a01', 30000, '2026-11-05 16:00Z');
select pg_temp.done(pg_temp.id('d02'), 'a03', 20000, '2026-11-06 16:00Z');
select pg_temp.done(pg_temp.id('d03'), 'a01', 15000, '2026-11-07 16:00Z');
select pg_temp.done(pg_temp.id('d04'), 'a03', 10000, '2026-11-08 16:00Z');
select pg_temp.done(pg_temp.id('d05'), 'a01', 12000, '2026-11-09 16:00Z');
select pg_temp.done(pg_temp.id('d06'), 'a03', 8000, '2026-11-10 16:00Z');
select pg_temp.done(pg_temp.id('d07'), 'a01', 9000, '2026-11-11 16:00Z');
select pg_temp.done(pg_temp.id('d09'), 'a01', 6000, '2026-12-01 05:30Z');
select pg_temp.done(pg_temp.id('d10'), 'a03', 5000, '2026-11-12 16:00Z');
select pg_temp.done(pg_temp.id('d11'), 'a01', 4000, '2026-10-15 16:00Z');
select pg_temp.done(pg_temp.id('c02'), 'a01', 99900, '2026-11-13 16:00Z');
select pg_temp.done(pg_temp.id('c03'), 'a03', 7700, '2026-11-01 04:30Z');
select pg_temp.done(pg_temp.id('d21'), 'a01', 10000, '2025-03-10 16:00Z');
select pg_temp.done(pg_temp.id('d22'), 'a03', 10000, '2025-03-11 16:00Z');
select pg_temp.done(pg_temp.id('d08'), 'a03', 7000, '2025-06-10 16:00Z');
select pg_temp.done(pg_temp.id('b01'), 'b00', 12345, '2026-11-05 16:00Z');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01') where id = pg_temp.id('c01');
update jobs.jobs set status = 'canceled', closed_at = '2026-11-09 16:00Z', closed_by = pg_temp.id('a00'),
       cancel_reason = 'Customer called off'
 where id = pg_temp.id('c01');

select pg_temp.place(pg_temp.id('d01'), 'Austin', '78701');
select pg_temp.place(pg_temp.id('d02'), 'Round Rock', '78664');
select pg_temp.place(pg_temp.id('d03'), 'Austin', null);
select pg_temp.place(pg_temp.id('d04'), null, '78701');
select pg_temp.place(pg_temp.id('d06'), null, null);
select pg_temp.place(pg_temp.id('d07'), 'Austin', '78702');
select pg_temp.place(pg_temp.id('d09'), 'Pflugerville', '78660');
select pg_temp.place(pg_temp.id('d10'), 'Cedar Park', '78613');
select pg_temp.place(pg_temp.id('d11'), 'Hutto', '78634');
select pg_temp.place(pg_temp.id(n), 'Leander', '78641') from unnest(array['c01', 'c02', 'c03']) n;
select pg_temp.place(pg_temp.id('d21'), 'Round Rock', '78664');
select pg_temp.place(pg_temp.id('d22'), 'Austin', '78701');
select pg_temp.place(pg_temp.id('d08'), 'Georgetown', '78626');
select pg_temp.place(pg_temp.id('b01'), 'Austin', '78701', pg_temp.id('b0b'));

-- The edit moves d07 from Austin to Round Rock (save_place's upsert).
update jobs.job_places set city = 'Round Rock', postal_code = '78664' where job_id = pg_temp.id('d07');
-- The correction updates the job in place (as jobs.correct_amount's owner, like a real correction).
select platform.open_mark('jobs.correcting', pg_temp.id('d03'));
update jobs.jobs set amount_cents = 25000, tech_share_cents = 10000, business_share_cents = 15000
 where id = pg_temp.id('d03');
select platform.close_mark('jobs.correcting');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('c02');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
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

-- Erin's details are erased the real way (her places are deleted with them, B62).
select pg_temp.as_caller('a00');
do $$
begin
  if customers.erase('00000000-0000-0000-0000-000000242a0a', '00000000-0000-0000-0000-000000242f02') ->> 'outcome'
     <> 'erased' then
    raise exception 'fixture: Erin was not erased';
  end if;
end
$$;
reset role;

-- plpgsql, so the file loads before the function exists (red step).
create function pg_temp.kp(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_by_area('00000000-0000-0000-0000-000000242a0a', kp.month);
end
$$;
create function pg_temp.bob(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_by_area('00000000-0000-0000-0000-000000242b0b', bob.month);
end
$$;
-- The line of one area ('null' text picks the null line), or null when there is none.
create function pg_temp.line(answer jsonb, area text) returns jsonb language sql as $$
  select x from jsonb_array_elements(answer -> 'by_area') x
   where case when line.area = 'null' then x -> 'area' = 'null'::jsonb else x ->> 'area' = line.area end
$$;
create function pg_temp.sums(answer jsonb) returns bigint[] language sql as $$
  select array[coalesce(sum((x ->> 'revenue_cents')::bigint), -1), coalesce(sum((x ->> 'jobs_done')::bigint), -1)]
    from jsonb_array_elements(coalesce(answer -> 'by_area', '[]'::jsonb)) x
$$;
create function pg_temp.totals(month text) returns bigint[] language plpgsql as $$
declare
  current jsonb := analytics.month_numbers('00000000-0000-0000-0000-000000242a0a', totals.month) -> 'current';
begin
  return array[(current ->> 'revenue_cents')::bigint, (current ->> 'jobs_done')::bigint];
end
$$;
-- Missing functions answer null instead of an error (red step).
create function pg_temp.runs(role text, fn text) returns boolean language sql as $$
  select has_function_privilege(runs.role, to_regprocedure(runs.fn), 'execute')
$$;

-- Who may run the doors, as the database owner.
select ok(coalesce(pg_temp.runs('jovi_api', 'analytics.month_by_area(uuid,text)'), false)
          and not coalesce(pg_temp.runs('authenticated', 'analytics.month_by_area(uuid,text)'), true)
          and not coalesce(pg_temp.runs('anon', 'analytics.month_by_area(uuid,text)'), true),
  'given the database door, when roles are checked, then only jovi_api can run analytics.month_by_area');
select ok(not coalesce(pg_temp.runs('jovi_api', 'jobs.done_areas_in(uuid,timestamptz,timestamptz)'), true)
          and not coalesce(pg_temp.runs('authenticated', 'jobs.done_areas_in(uuid,timestamptz,timestamptz)'), true)
          and not coalesce(pg_temp.runs('anon', 'jobs.done_areas_in(uuid,timestamptz,timestamptz)'), true),
  'given the database door, when roles are checked, then no one can run jobs.done_areas_in');

-- Owner (analytics.view_all), November 2026.
select pg_temp.as_caller('a00');

-- By area (F9 city/area, F2 city or ZIP).
select is(pg_temp.kp('2026-11') -> 'by_area',
  '[{"area": "Austin", "jobs_done": 2, "revenue_cents": 55000},
    {"area": "Round Rock", "jobs_done": 2, "revenue_cents": 29000},
    {"area": "78701", "jobs_done": 1, "revenue_cents": 10000},
    {"area": "Pflugerville", "jobs_done": 1, "revenue_cents": 6000},
    {"area": "Cedar Park", "jobs_done": 1, "revenue_cents": 5000},
    {"area": null, "jobs_done": 2, "revenue_cents": 20000}]'::jsonb,
  'given done jobs in November 2026 picked in Austin, Round Rock and Austin, when the owner asks 2026-11, then byArea has one line per city with its jobs done and revenue, most revenue first');
select is(pg_temp.line(pg_temp.kp('2026-11'), '78701'),
  '{"area": "78701", "jobs_done": 1, "revenue_cents": 10000}'::jsonb,
  'given a done job whose place has no city and ZIP 78701, when the month is read, then it counts on a line with area "78701"');
select ok(pg_temp.line(pg_temp.kp('2026-11'), 'Austin') = '{"area": "Austin", "jobs_done": 2, "revenue_cents": 55000}'::jsonb
          and pg_temp.line(pg_temp.kp('2026-11'), '78701') -> 'jobs_done' = '1'::jsonb,
  'given a done job whose place has both city Austin and ZIP 78701, when the month is read, then it counts only on the Austin line');
select is(pg_temp.kp('2025-03') -> 'by_area',
  '[{"area": "Austin", "jobs_done": 1, "revenue_cents": 10000},
    {"area": "Round Rock", "jobs_done": 1, "revenue_cents": 10000}]'::jsonb,
  'given two areas with the same revenue, when the lines are read, then they are in area A to Z order');
select is(pg_temp.kp('2026-11') #> '{by_area,-1}',
  '{"area": null, "jobs_done": 2, "revenue_cents": 20000}'::jsonb,
  'given done jobs with a typed address (no place) and jobs whose place has neither city nor ZIP, when the month is read, then one line with area null holds them and comes last');
select ok(pg_temp.kp('2026-11') -> 'by_area' is not null
          and pg_temp.line(pg_temp.kp('2026-11'), 'Hutto') is null
          and pg_temp.kp('2025-05') -> 'by_area' = '[]'::jsonb,
  'given an area with no done job that month, when the month is read, then it has no line; a month with no done jobs answers byArea empty');
select ok(pg_temp.line(pg_temp.kp('2026-11'), 'Round Rock') = '{"area": "Round Rock", "jobs_done": 2, "revenue_cents": 29000}'::jsonb
          and pg_temp.line(pg_temp.kp('2026-11'), 'Austin') -> 'jobs_done' = '2'::jsonb,
  'given a done job whose place was changed from Austin to Round Rock by an edit, when the month is read, then it counts under Round Rock');
select is(pg_temp.kp('2025-06') -> 'by_area',
  '[{"area": null, "jobs_done": 1, "revenue_cents": 7000}]'::jsonb,
  'given a customer whose details were erased, when the month is read, then their done jobs count on the null line');
select ok(pg_temp.sums(pg_temp.kp('2026-11')) = pg_temp.totals('2026-11')
          and pg_temp.sums(pg_temp.kp('2026-11')) = array[125000, 9]::bigint[],
  'given the area lines, when they are added, then revenue equals getMonthInsights current.revenueCents and jobs equal the month''s done jobs');

-- Same rules as B191 (v0-acceptance F9).
select ok(pg_temp.line(pg_temp.kp('2026-11'), 'Pflugerville') = '{"area": "Pflugerville", "jobs_done": 1, "revenue_cents": 6000}'::jsonb
          and pg_temp.kp('2026-12') -> 'by_area' is not null
          and pg_temp.line(pg_temp.kp('2026-12'), 'Pflugerville') is null,
  'given a done job closed at 23:30 on November 30 in the business time zone (December in UTC), when November is read, then it counts in November');
select ok(pg_temp.kp('2026-11') -> 'by_area' is not null
          and pg_temp.line(pg_temp.kp('2026-11'), 'Leander') is null
          and (pg_temp.kp('2026-11') -> 'by_area')::text not like '%99900%'
          and (pg_temp.kp('2026-11') -> 'by_area')::text not like '%7700%',
  'given a canceled job, a deleted job and a done job closed in October, when November is read, then none of them counts in byArea');
select is(pg_temp.line(pg_temp.kp('2026-11'), 'Austin') -> 'revenue_cents', '55000'::jsonb,
  'given a done job whose amount the owner corrected, when the month is read, then byArea uses the corrected amount');
select ok(pg_temp.kp(null) ->> 'month' = to_char(now() at time zone 'America/Chicago', 'YYYY-MM')
          and pg_temp.kp(null) ->> 'time_zone' = 'America/Chicago',
  'given no month, when the owner asks, then the answer is the business''s current month with its timeZone');

-- Privacy (F2 "general area").
select ok((select array_agg(k order by k) from jsonb_object_keys(pg_temp.kp('2026-11')) k)
            = array['by_area', 'month', 'scope', 'time_zone']
          and (select bool_and((select array_agg(k order by k) from jsonb_object_keys(x) k)
                               = array['area', 'jobs_done', 'revenue_cents'])
                 from jsonb_array_elements(pg_temp.kp('2026-11') -> 'by_area') x)
          and pg_temp.kp('2026-11')::text !~ '(Main St|30\.26|97\.74|Carla|\+1555)',
  'given done jobs with a street address and a saved point, when the month is read, then the answer holds only timeZone, month, scope and byArea lines of area, jobsDone, revenueCents (no street, point, customer or phone)');

-- Who sees what (8.6).
select ok(pg_temp.kp('2026-11') ->> 'scope' = 'business'
          and pg_temp.line(pg_temp.kp('2026-11'), 'Cedar Park') is not null
          and pg_temp.line(pg_temp.kp('2026-11'), 'Pflugerville') is not null,
  'given the owner, when they ask a month, then scope is business and every tech''s jobs count');
select ok((pg_temp.kp('2026-11') -> 'by_area')::text not like '%12345%'
          and pg_temp.line(pg_temp.kp('2026-11'), 'Austin') -> 'jobs_done' = '2'::jsonb,
  'given two businesses, when the owner of Key Pro asks, then no job of the other counts');
select pg_temp.as_caller('b00');
select is(pg_temp.bob('2026-11') -> 'by_area',
  '[{"area": "Austin", "jobs_done": 1, "revenue_cents": 12345}]'::jsonb,
  'given two businesses, when the owner of one asks, then no job of the other counts');
select ok(pg_temp.fails_with($$select analytics.month_by_area('00000000-0000-0000-0000-000000242a0a', '2026-11')$$, '42501'),
  'given someone not in the business, when they ask, then the database refuses (42501, the API answers 404 not_found)');
select ok(pg_temp.fails_with($$select analytics.month_by_area('00000000-0000-0000-0000-000000242b0b', '2026-13')$$, '22023'),
  'given a month 2026-13, when someone asks, then the database refuses (22023, the API answers 400 validation_failed)');

-- Ann, a tech: only her own jobs; Dan's Cedar Park and 78701 have no line.
select pg_temp.as_caller('a01');
select ok(pg_temp.kp('2026-11') ->> 'scope' = 'own'
          and pg_temp.kp('2026-11') -> 'by_area' =
  '[{"area": "Austin", "jobs_done": 2, "revenue_cents": 55000},
    {"area": "Round Rock", "jobs_done": 1, "revenue_cents": 9000},
    {"area": "Pflugerville", "jobs_done": 1, "revenue_cents": 6000},
    {"area": null, "jobs_done": 1, "revenue_cents": 12000}]'::jsonb,
  'given a tech and another tech''s jobs in another city, when the first asks a month, then scope is own and only the caller''s jobs count (no line for the other city)');

select * from finish();
rollback;
