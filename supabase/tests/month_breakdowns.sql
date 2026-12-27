-- B191 acceptance: one month broken down by the business time zone: 6-month revenue, profit by job
-- type, revenue by tech and rule-based highlights. Spec: agent-os/specs/2026-12-15-1125-month-breakdowns
-- The API calls analytics.month_breakdowns as the role jovi_api, with the caller's token claims set.
-- analytics reads done jobs only through the jobs door jobs.done_in (granted to no one).
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

select has_function('analytics', 'month_breakdowns', array['uuid', 'text'],
  'analytics.month_breakdowns(business, month) exists');
select has_function('jobs', 'done_in', array['uuid', 'timestamp with time zone', 'timestamp with time zone'],
  'jobs.done_in(business, from, to) exists');

-- Olive owns Key Pro (New York). Ann and Dan are its techs. Bob owns Bob Locks (Chicago).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000091a0', '+15550009110', now()),
  ('00000000-0000-0000-0000-0000000091a1', '+15550009111', now()),
  ('00000000-0000-0000-0000-0000000091a3', '+15550009113', now()),
  ('00000000-0000-0000-0000-0000000091a5', '+15550009115', now()),
  ('00000000-0000-0000-0000-0000000091b0', '+15550009120', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000091a0', '+15550009110', 'Olive'),
  ('00000000-0000-0000-0000-0000000091a1', '+15550009111', 'Ann'),
  ('00000000-0000-0000-0000-0000000091a3', '+15550009113', 'Dan'),
  ('00000000-0000-0000-0000-0000000091a5', '+15550009115', 'Ann'),
  ('00000000-0000-0000-0000-0000000091b0', '+15550009120', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000900a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000900b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000091ad', '00000000-0000-0000-0000-00000000900a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000091ae', '00000000-0000-0000-0000-00000000900a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000091bd', '00000000-0000-0000-0000-00000000900b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000900a'::uuid, '00000000-0000-0000-0000-0000000091ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000900b', '00000000-0000-0000-0000-0000000091bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000091ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000091a0', '00000000-0000-0000-0000-0000000091ad', true),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000091a1', '00000000-0000-0000-0000-0000000091ae', true),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000091a3', '00000000-0000-0000-0000-0000000091ae', true),
  ('00000000-0000-0000-0000-00000000900a', '00000000-0000-0000-0000-0000000091a5', '00000000-0000-0000-0000-0000000091ae', true),
  ('00000000-0000-0000-0000-00000000900b', '00000000-0000-0000-0000-0000000091b0', '00000000-0000-0000-0000-0000000091bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000091e1', '00000000-0000-0000-0000-00000000900a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000091e2', '00000000-0000-0000-0000-00000000900a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000091e3', '00000000-0000-0000-0000-00000000900a', 'safe', 'Safe', 'key', 60),
  ('00000000-0000-0000-0000-0000000091e4', '00000000-0000-0000-0000-00000000900a', 'alarm', 'Alarm', 'key', 60),
  ('00000000-0000-0000-0000-0000000091e5', '00000000-0000-0000-0000-00000000900a', 'gate', 'Gate', 'key', 60),
  ('00000000-0000-0000-0000-0000000091e6', '00000000-0000-0000-0000-00000000900a', 'unused', 'Unused', 'key', 60),
  ('00000000-0000-0000-0000-0000000091e8', '00000000-0000-0000-0000-00000000900b', 'lockout', 'Lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000091e9', '00000000-0000-0000-0000-00000000900b', 'rekey', 'Rekey', 'key', 60);
-- e7 is an archived Rekey (B112: one live type per name), so two types named Rekey still tie.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at) values
  ('00000000-0000-0000-0000-0000000091e7', '00000000-0000-0000-0000-00000000900a', 'rekey_home', 'Rekey', 'key', 60, '2025-01-01');
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000091f1', '00000000-0000-0000-0000-00000000900a', '+15551119999', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000091f3', '00000000-0000-0000-0000-00000000900b', '+15553339999', null, null, 1);

-- Fixture helpers, as the database owner. A done job walks the legal order first.
create function pg_temp.id(tail text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000091' || tail)::uuid
$$;

create function pg_temp.new_job(tail text, job_type text, business uuid default '00000000-0000-0000-0000-00000000900a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  select pg_temp.id(new_job.tail), new_job.business,
         case when new_job.business = '00000000-0000-0000-0000-00000000900a'::uuid
              then pg_temp.id('f1') else pg_temp.id('f3') end,
         pg_temp.id(new_job.job_type), '1 Main St',
         case when new_job.business = '00000000-0000-0000-0000-00000000900a'::uuid
              then pg_temp.id('a0') else pg_temp.id('b0') end,
         '2026-01-01 12:00Z'
$$;

create function pg_temp.done(tail text, tech text, amount bigint, tech_share bigint, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where jobs.id = pg_temp.id(done.tail);
  update jobs.jobs set status = 'on_the_way' where jobs.id = pg_temp.id(done.tail);
  update jobs.jobs set status = 'arrived' where jobs.id = pg_temp.id(done.tail);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = done.tech_share, business_share_cents = done.amount - done.tech_share,
         closed_at = done.closed, closed_by = pg_temp.id(done.tech)
   where jobs.id = pg_temp.id(done.tail);
end
$$;

create function pg_temp.part(business uuid, tail text, line int, cost bigint, paid_by text)
returns void language sql as $$
  insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  values (part.business, pg_temp.id(part.tail), part.line, 'Part', 1, part.cost, part.paid_by)
$$;

-- Key Pro, every job done unless said (amount / tech share, business profit after parts):
-- June 2026: nothing (the first job is in July).
-- July: d1 Ann Car lockout $100.               August: d2 Ann Car lockout $200.
-- September: d3 Dan Car lockout $200, d4 Ann Car lockout $100 (Dan has 2/3 of revenue).
-- October: d5 Dan Rekey $70 at 23:30 on Oct 31 in New York (03:30Z Nov 1); d6 Ann Car lockout $400.
-- November (revenue $1,000, business profit $590):
--   c1 Ann Car lockout $300 / $120; parts: business paid $10, Ann paid $5      -> profit $170
--   c2 Ann Rekey $200 / $80, corrected to $250 / $100                           -> profit $150
--   c3 Dan Rekey $100 / $40                                                     -> profit  $60
--   c4 Dan Safe $50 / $20; the business paid $40 of parts                       -> profit −$10
--   c5 Ann Gate, canceled; c6 Ann Gate $999, then deleted                       -> nowhere
--   c8 Dan Alarm $250 / $80                                                     -> profit $170
--   c9 Rekey $50 / $0, no tech                                                  -> profit  $50
--   So Rekey $260 (3 jobs), Alarm $170, Car lockout $170, Safe −$10; Ann $550, Dan $400, none $50.
-- 2025 months, before every trend read above (each tech and type $100 / $40, profit $60 unless said):
-- June 2025, ties: 7c Ann (a5, a second Ann) Alarm, 7b Dan Rekey (e2), 7a Ann (a1) Rekey (e7, a
--   second Rekey); so Rekey and Rekey tie on profit and name, Ann and Ann on revenue and name.
-- September 2025: 8a Ann Car lockout $10 / $5 -> +$5; 8b Dan Safe $5 / $2, business parts $5 -> -$2
--   (the top type's share of $3 would be 16667 basis points).
-- November 2025: 8c Ann Car lockout $5 / $3 -> +$2; 8d Dan Safe $5 / $2, business parts $5 -> -$2 (total 0).
-- Bob Locks: August b3 Rekey $10 / $10 (the business paid $5 of parts), b4 Lockout $10 / $10;
-- September b1 Rekey $123.45; October b2 Rekey $123.45 (ties September).
select pg_temp.new_job(tail, job_type) from (values
  ('d1', 'e1'), ('d2', 'e1'), ('d3', 'e1'), ('d4', 'e1'), ('d5', 'e2'), ('d6', 'e1'),
  ('c1', 'e1'), ('c2', 'e2'), ('c3', 'e2'), ('c4', 'e3'), ('c5', 'e5'), ('c6', 'e5'), ('c8', 'e4'),
  ('c9', 'e2'), ('7c', 'e4'), ('7b', 'e2'), ('7a', 'e7'), ('8a', 'e1'), ('8b', 'e3'), ('8c', 'e1'),
  ('8d', 'e3')) j(tail, job_type);
select pg_temp.new_job(tail, job_type, '00000000-0000-0000-0000-00000000900b') from (values
  ('b1', 'e9'), ('b2', 'e9'), ('b3', 'e9'), ('b4', 'e8')) j(tail, job_type);

select pg_temp.done('d1', 'a1', 10000, 4000, '2026-07-10 15:00Z');
select pg_temp.done('d2', 'a1', 20000, 8000, '2026-08-10 15:00Z');
select pg_temp.done('d3', 'a3', 20000, 8000, '2026-09-10 15:00Z');
select pg_temp.done('d4', 'a1', 10000, 4000, '2026-09-11 15:00Z');
select pg_temp.done('d5', 'a3', 7000, 2800, '2026-11-01 03:30Z');
select pg_temp.done('d6', 'a1', 40000, 16000, '2026-10-15 15:00Z');
select pg_temp.done('c1', 'a1', 30000, 12000, '2026-11-05 15:00Z');
select pg_temp.done('c2', 'a1', 20000, 8000, '2026-11-06 15:00Z');
select pg_temp.done('c3', 'a3', 10000, 4000, '2026-11-07 15:00Z');
select pg_temp.done('c4', 'a3', 5000, 2000, '2026-11-08 15:00Z');
select pg_temp.done('c6', 'a1', 99900, 39960, '2026-11-10 15:00Z');
select pg_temp.done('c8', 'a3', 25000, 8000, '2026-11-11 15:00Z');
select pg_temp.done('c9', 'a3', 5000, 0, '2026-11-12 15:00Z');
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a1') where id = pg_temp.id('c5');
update jobs.jobs set status = 'canceled', closed_at = '2026-11-09 15:00Z', closed_by = pg_temp.id('a0'),
       cancel_reason = 'Customer called off'
 where id = pg_temp.id('c5');
select pg_temp.done('7c', 'a5', 10000, 4000, '2025-06-10 15:00Z');
select pg_temp.done('7b', 'a3', 10000, 4000, '2025-06-11 15:00Z');
select pg_temp.done('7a', 'a1', 10000, 4000, '2025-06-12 15:00Z');
select pg_temp.done('8a', 'a1', 1000, 500, '2025-09-10 15:00Z');
select pg_temp.done('8b', 'a3', 500, 200, '2025-09-11 15:00Z');
select pg_temp.done('8c', 'a1', 500, 300, '2025-11-10 15:00Z');
select pg_temp.done('8d', 'a3', 500, 200, '2025-11-11 15:00Z');
select pg_temp.done('b1', 'b0', 12345, 0, '2026-09-15 15:00Z');
select pg_temp.done('b2', 'b0', 12345, 0, '2026-10-15 15:00Z');
select pg_temp.done('b3', 'b0', 1000, 1000, '2026-08-15 15:00Z');
select pg_temp.done('b4', 'b0', 1000, 1000, '2026-08-16 15:00Z');
-- The correction updates the job in place (as jobs.correct_amount's owner, like a real correction).
select platform.open_mark('jobs.correcting', pg_temp.id('c2'));
update jobs.jobs set amount_cents = 25000, tech_share_cents = 10000, business_share_cents = 15000
 where id = pg_temp.id('c2');
select platform.close_mark('jobs.correcting');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('c6');
-- A done job with no tech: the column allows it, no app path makes it today (triggers off for this).
set local session_replication_role = replica;
update jobs.jobs set tech_id = null where id = pg_temp.id('c9');
set local session_replication_role = origin;
select pg_temp.part('00000000-0000-0000-0000-00000000900a', 'c1', 1, 1000, 'business');
select pg_temp.part('00000000-0000-0000-0000-00000000900a', 'c1', 2, 500, 'tech');
select pg_temp.part('00000000-0000-0000-0000-00000000900a', 'c4', 1, 4000, 'business');
select pg_temp.part('00000000-0000-0000-0000-00000000900b', 'b3', 1, 500, 'business');
select pg_temp.part('00000000-0000-0000-0000-00000000900a', '8b', 1, 500, 'business');
select pg_temp.part('00000000-0000-0000-0000-00000000900a', '8d', 1, 500, 'business');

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

-- plpgsql, so the file loads before the function exists (red step).
create function pg_temp.kp(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_breakdowns('00000000-0000-0000-0000-00000000900a', kp.month);
end
$$;
create function pg_temp.bob(month text) returns jsonb language plpgsql as $$
begin
  return analytics.month_breakdowns('00000000-0000-0000-0000-00000000900b', bob.month);
end
$$;
create function pg_temp.kinds(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(h ->> 'kind', ',' order by n), '')
    from jsonb_array_elements(answer -> 'highlights') with ordinality x(h, n)
$$;

-- The jobs door, as the database owner (granted to no one).
select ok(not has_function_privilege('jovi_api', 'jobs.done_in(uuid, timestamptz, timestamptz)', 'execute'),
  'jobs.done_in is granted to no one');
select ok(has_function_privilege('jovi_api', 'analytics.month_breakdowns(uuid, text)', 'execute')
          and not has_function_privilege('authenticated', 'analytics.month_breakdowns(uuid, text)', 'execute')
          and not has_function_privilege('anon', 'analytics.month_breakdowns(uuid, text)', 'execute'),
  'analytics.month_breakdowns is granted to jovi_api only');

-- Owner (analytics.view_all), November.
select pg_temp.as_caller('a0');
select is(pg_temp.kp('2026-11') ->> 'time_zone', 'America/New_York', 'the answer carries the business time zone');
select is(pg_temp.kp('2026-11') ->> 'month', '2026-11', 'the answer carries the month asked');
select is(pg_temp.kp('2026-11') -> 'revenue_by_month',
  '[{"month": "2026-06", "revenue_cents": 0}, {"month": "2026-07", "revenue_cents": 10000},
    {"month": "2026-08", "revenue_cents": 20000}, {"month": "2026-09", "revenue_cents": 30000},
    {"month": "2026-10", "revenue_cents": 47000}, {"month": "2026-11", "revenue_cents": 100000}]'::jsonb,
  'given done jobs in November 2026 and the 5 months before, when the owner asks 2026-11, then revenueByMonth is June to November 2026, oldest first, each the sum of its done jobs'' amounts');
select ok(pg_temp.kp('2026-11') #> '{revenue_by_month,4,revenue_cents}' = '47000'::jsonb
          and pg_temp.kp('2026-11') #> '{revenue_by_month,5,revenue_cents}' = '100000'::jsonb,
  'given a job closed at 23:30 on October 31 in the business time zone, when the owner asks 2026-11, then it counts in October, not November, even when UTC is already November');
select is(pg_temp.kp('2026-11') ->> 'scope', 'business',
  'given an owner (analytics.view_all), when they ask, then scope is business');
select is(pg_temp.kp('2026-11') -> 'profit_by_job_type',
  '[{"job_type_id": "00000000-0000-0000-0000-0000000091e2", "name": "Rekey", "jobs_done": 3, "profit_cents": 26000},
    {"job_type_id": "00000000-0000-0000-0000-0000000091e4", "name": "Alarm", "jobs_done": 1, "profit_cents": 17000},
    {"job_type_id": "00000000-0000-0000-0000-0000000091e1", "name": "Car lockout", "jobs_done": 1, "profit_cents": 17000},
    {"job_type_id": "00000000-0000-0000-0000-0000000091e3", "name": "Safe", "jobs_done": 1, "profit_cents": -1000}]'::jsonb,
  'given done jobs of several job types, when the owner reads the month, then each type''s profit is business share minus parts the business paid (parts the tech paid do not lower it), most profit first, then by name, and a type with no done job has no line');
select ok((pg_temp.kp('2026-11') #> '{profit_by_job_type,3,profit_cents}')::int < 0,
  'given a job type whose parts the business paid are more than its business share, when the month is read, then its profit is below 0');
select is((select sum((p ->> 'profit_cents')::bigint) from jsonb_array_elements(pg_temp.kp('2026-11') -> 'profit_by_job_type') p),
  (analytics.month_numbers('00000000-0000-0000-0000-00000000900a', '2026-11') #>> '{current,business_profit_cents}')::numeric,
  'given the profit lines, when they are added, then they equal getMonthInsights current.businessProfitCents');
select is(pg_temp.kp('2026-11') -> 'by_tech',
  '[{"tech_id": "00000000-0000-0000-0000-0000000091a1", "name": "Ann", "jobs_done": 2, "revenue_cents": 55000},
    {"tech_id": "00000000-0000-0000-0000-0000000091a3", "name": "Dan", "jobs_done": 3, "revenue_cents": 40000},
    {"tech_id": null, "name": null, "jobs_done": 1, "revenue_cents": 5000}]'::jsonb,
  'given done jobs of techs and one with no tech, when the owner reads the month, then each tech''s line has their name, jobs done and revenue, most revenue first, and one line with tech_id null holds the job with no tech');
select is((select sum((t ->> 'revenue_cents')::bigint) from jsonb_array_elements(pg_temp.kp('2026-11') -> 'by_tech') t),
  (analytics.month_numbers('00000000-0000-0000-0000-00000000900a', '2026-11') #>> '{current,revenue_cents}')::numeric,
  'given the tech lines, when they are added, then they equal current.revenueCents');
select ok(pg_temp.kp('2026-11') #> '{revenue_by_month,5,revenue_cents}' = analytics.month_numbers('00000000-0000-0000-0000-00000000900a', '2026-11') #> '{current,revenue_cents}'
          and pg_temp.kp('2026-11') #> '{revenue_by_month,4,revenue_cents}' = analytics.month_numbers('00000000-0000-0000-0000-00000000900a', '2026-11') #> '{previous,revenue_cents}',
  'given the same business and month, when getMonthInsights and getMonthBreakdowns are read, then the trend''s last two items equal current and previous revenue');
select ok(pg_temp.kp('2026-11')::text not like '%999%' and pg_temp.kp('2026-11')::text not like '%Gate%'
          and pg_temp.kp('2026-11') #> '{revenue_by_month,5,revenue_cents}' = '100000'::jsonb,
  'given a canceled job and a deleted job in the month, when the breakdowns are read, then neither counts in any revenue, profit or tech line');
select ok(pg_temp.kp('2026-11') #> '{by_tech,0,revenue_cents}' = '55000'::jsonb
          and pg_temp.kp('2026-11') #> '{profit_by_job_type,0,profit_cents}' = '26000'::jsonb,
  'given a done job whose amount the owner corrected, when the breakdowns are read, then every line uses the corrected amount');
select is(pg_temp.kp('2026-11') ->> 'best_month', '2026-11',
  'given November has the most revenue of the six, when the breakdowns are read, then bestMonth is 2026-11');
select is(pg_temp.kp('2026-11') -> 'highlights',
  '[{"kind": "top_job_type", "job_type_id": "00000000-0000-0000-0000-0000000091e2", "name": "Rekey", "profit_cents": 26000, "jobs_done": 3, "share_basis_points": 4407},
    {"kind": "top_tech", "tech_id": "00000000-0000-0000-0000-0000000091a1", "name": "Ann", "revenue_cents": 55000, "jobs_done": 2, "share_basis_points": 5500},
    {"kind": "best_month", "month": "2026-11", "revenue_cents": 100000}]'::jsonb,
  'given all three rules apply, when the month is read, then the highlights are top_job_type, top_tech, best_month in that order, with their numbers (shares half up)');
select is(pg_temp.kp(null) ->> 'month', to_char(now() at time zone 'America/New_York', 'YYYY-MM'),
  'given no month asked, when the breakdowns are read, then month is the business''s current month by its time zone');
select is(pg_temp.kp(null) #>> '{revenue_by_month,5,month}', to_char(now() at time zone 'America/New_York', 'YYYY-MM'),
  'given no month asked, when the breakdowns are read, then the trend ends at the current month');

-- Owner, 2025: ties and the top job type share rule.
select is(pg_temp.kp('2025-06') -> 'by_tech',
  '[{"tech_id": "00000000-0000-0000-0000-0000000091a1", "name": "Ann", "jobs_done": 1, "revenue_cents": 10000},
    {"tech_id": "00000000-0000-0000-0000-0000000091a5", "name": "Ann", "jobs_done": 1, "revenue_cents": 10000},
    {"tech_id": "00000000-0000-0000-0000-0000000091a3", "name": "Dan", "jobs_done": 1, "revenue_cents": 10000}]'::jsonb,
  'given techs tied on revenue, and two of them on name, when the month is read, then the lines are most revenue first, then name, then id');
select is(pg_temp.kp('2025-06') -> 'profit_by_job_type',
  '[{"job_type_id": "00000000-0000-0000-0000-0000000091e4", "name": "Alarm", "jobs_done": 1, "profit_cents": 6000},
    {"job_type_id": "00000000-0000-0000-0000-0000000091e2", "name": "Rekey", "jobs_done": 1, "profit_cents": 6000},
    {"job_type_id": "00000000-0000-0000-0000-0000000091e7", "name": "Rekey", "jobs_done": 1, "profit_cents": 6000}]'::jsonb,
  'given job types tied on profit, and two of them on name, when the month is read, then the lines are most profit first, then name, then id');
select is(pg_temp.kinds(pg_temp.kp('2025-09')), 'top_tech',
  'given one job type made $5 and another lost $2, when the month is read, then there is no top_job_type highlight (its share would be above 10000 basis points)');
select is(pg_temp.kinds(pg_temp.kp('2025-11')), 'top_tech',
  'given the month''s business profit is 0 and one job type made money, when the month is read, then there is no top_job_type highlight');

-- Owner, September: Dan $200 of $300, one job type.
select is(pg_temp.kp('2026-09') #> '{highlights,0}',
  '{"kind": "top_tech", "tech_id": "00000000-0000-0000-0000-0000000091a3", "name": "Dan", "revenue_cents": 20000, "jobs_done": 1, "share_basis_points": 6667}'::jsonb,
  'given a share of 2/3, when it is read, then it is 6667 basis points (half up)');
select is(pg_temp.kinds(pg_temp.kp('2026-09')), 'top_tech,best_month',
  'given only one job type has done jobs, when the month is read, then there is no top_job_type highlight');
-- Owner, July: the first month with revenue, one tech, one type.
select is(pg_temp.kp('2026-07') -> 'revenue_by_month',
  '[{"month": "2026-02", "revenue_cents": 0}, {"month": "2026-03", "revenue_cents": 0},
    {"month": "2026-04", "revenue_cents": 0}, {"month": "2026-05", "revenue_cents": 0},
    {"month": "2026-06", "revenue_cents": 0}, {"month": "2026-07", "revenue_cents": 10000}]'::jsonb,
  'given months before the business''s first job, when the trend is read, then they are 0, not missing');
select is(pg_temp.kp('2026-07') ->> 'best_month', '2026-07', 'the first month with revenue is the best of its six');
select is(pg_temp.kinds(pg_temp.kp('2026-07')), '',
  'given the first month with revenue and only one tech, when it is read, then there is no best_month or top_tech highlight: the highlights are empty');
select is(pg_temp.kp('2026-05') -> 'best_month', 'null'::jsonb,
  'given all six months are 0, when the breakdowns are read, then bestMonth is null');
select is(pg_temp.kp('2026-05') -> 'by_tech', '[]'::jsonb, 'a month with no done job has no tech line');

-- Bob Locks: one tech, two types; September and October tie.
select pg_temp.as_caller('b0');
select is(pg_temp.bob('2026-10') ->> 'best_month', '2026-10',
  'given two months tie for the most revenue, when the breakdowns are read, then bestMonth is the later one');
select is(pg_temp.kinds(pg_temp.bob('2026-10')), '',
  'given a month that ties an earlier month, when it is read, then there is no best_month highlight');
select is(pg_temp.bob('2026-08') -> 'profit_by_job_type',
  '[{"job_type_id": "00000000-0000-0000-0000-0000000091e8", "name": "Lockout", "jobs_done": 1, "profit_cents": 0},
    {"job_type_id": "00000000-0000-0000-0000-0000000091e9", "name": "Rekey", "jobs_done": 1, "profit_cents": -500}]'::jsonb,
  'a business''s own job types only, profit can be 0 or below');
select is(pg_temp.kinds(pg_temp.bob('2026-08')), '',
  'given the month''s business profit is 0 or below, when the month is read, then there is no top_job_type highlight');
select is(pg_temp.bob('2026-10') #> '{revenue_by_month,5,revenue_cents}', '12345'::jsonb,
  'given two businesses, when the owner of one asks, then no job of the other counts');
select ok(pg_temp.fails_with($$select analytics.month_breakdowns('00000000-0000-0000-0000-00000000900a', '2026-11')$$, '42501'),
  'given someone not in the business, when they ask, then the database refuses (42501)');

-- Ann, a tech, November: own scope.
select pg_temp.as_caller('a1');
select is(pg_temp.kp('2026-11') ->> 'scope', 'own', 'given a tech, when they ask a month, then scope is own');
select is(pg_temp.kp('2026-11') -> 'revenue_by_month',
  '[{"month": "2026-06", "revenue_cents": 0}, {"month": "2026-07", "revenue_cents": 10000},
    {"month": "2026-08", "revenue_cents": 20000}, {"month": "2026-09", "revenue_cents": 10000},
    {"month": "2026-10", "revenue_cents": 40000}, {"month": "2026-11", "revenue_cents": 55000}]'::jsonb,
  'given a tech, when they ask a month, then the trend counts only their jobs');
select is(pg_temp.kp('2026-11') -> 'by_tech',
  '[{"tech_id": "00000000-0000-0000-0000-0000000091a1", "name": "Ann", "jobs_done": 2, "revenue_cents": 55000}]'::jsonb,
  'given a tech, when they ask a month, then byTech is their one line');
select ok(pg_temp.kp('2026-11') -> 'profit_by_job_type' = 'null'::jsonb
          and pg_temp.kp('2026-11') -> 'highlights' = '[]'::jsonb,
  'given a tech, when they ask a month, then profitByJobType is null and highlights are empty');
select ok(pg_temp.kp('2026-11')::text not like '%Dan%' and pg_temp.kp('2026-11')::text not like '%91a3%'
          and pg_temp.kp('2026-11')::text not like '%Alarm%',
  'given a tech and another tech''s jobs, when the first asks, then none of the other''s jobs or names are in the answer');

-- Dan, the other tech: none of Ann's jobs, and the job with no tech is not his.
select pg_temp.as_caller('a3');
select is(pg_temp.kp('2026-11') -> 'by_tech',
  '[{"tech_id": "00000000-0000-0000-0000-0000000091a3", "name": "Dan", "jobs_done": 3, "revenue_cents": 40000}]'::jsonb,
  'another tech''s jobs and the job with no tech change none of a tech''s lines');
select is(pg_temp.kp('2026-11') #> '{revenue_by_month,4,revenue_cents}', '7000'::jsonb,
  'a tech''s close at 23:30 on Oct 31 in the business zone counts in their October');

-- Live checks, not the token: a removed tech is refused, an owner who lost analytics.view_all reads own.
reset role;
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000900a' and user_id = pg_temp.id('a3');
select pg_temp.as_caller('a3');
select ok(pg_temp.fails_with($$select analytics.month_breakdowns('00000000-0000-0000-0000-00000000900a', '2026-11')$$, '42501'),
  'given someone removed after the token was issued, when they ask, then the database refuses (42501), checked live');
reset role;
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.id('ad') and permission_key = 'analytics.view_all';
select pg_temp.as_caller('a0');
select ok(pg_temp.kp('2026-11') ->> 'scope' = 'own' and pg_temp.kp('2026-11') -> 'by_tech' = '[]'::jsonb,
  'an owner whose role lost analytics.view_all reads scope own, checked live');

-- Fail closed.
reset role;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role jovi_api;
select ok(pg_temp.fails_with($$select analytics.month_breakdowns('00000000-0000-0000-0000-00000000900a', '2026-11')$$, '42501'),
  'a caller with no user id is refused (42501), not read as the business');
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with($$select analytics.month_breakdowns(null, '2026-11')$$, '42501'),
  'a null business is refused (42501), not read as no check');
select ok(pg_temp.fails_with($$select analytics.month_breakdowns('00000000-0000-0000-0000-00000000900a', '2026-13')$$, '22023'),
  'month 13 is refused (22023)');
select ok(pg_temp.fails_with($$select analytics.month_breakdowns('00000000-0000-0000-0000-00000000900a', 'abc')$$, '22023'),
  'a month that is not yyyy-mm is refused (22023)');

select * from finish();
rollback;
