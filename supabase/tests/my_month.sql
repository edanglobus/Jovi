-- B144 acceptance: a tech's "My month" numbers inside analytics.month_numbers (my_month).
-- Spec: agent-os/specs/2026-12-15-0019-tech-my-month
-- The API calls analytics.month_numbers as jovi_api with the caller's claims; scope own adds my_month.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Olive owns Key Pro (New York). Ann and Dan are its techs; Ann is also a tech of Bob Locks (Chicago).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000070a0', '+15550007010', now()),
  ('00000000-0000-0000-0000-0000000070a1', '+15550007011', now()),
  ('00000000-0000-0000-0000-0000000070a3', '+15550007013', now()),
  ('00000000-0000-0000-0000-0000000070b0', '+15550007020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000070a0', '+15550007010', 'Olive'),
  ('00000000-0000-0000-0000-0000000070a1', '+15550007011', 'Ann'),
  ('00000000-0000-0000-0000-0000000070a3', '+15550007013', 'Dan'),
  ('00000000-0000-0000-0000-0000000070b0', '+15550007020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000700a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000700b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000070ad', '00000000-0000-0000-0000-00000000700a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000070ae', '00000000-0000-0000-0000-00000000700a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000070bd', '00000000-0000-0000-0000-00000000700b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000070be', '00000000-0000-0000-0000-00000000700b', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000700a'::uuid, '00000000-0000-0000-0000-0000000070ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000700b', '00000000-0000-0000-0000-0000000070bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-0000000070ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000700b', '00000000-0000-0000-0000-0000000070be', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-0000000070a0', '00000000-0000-0000-0000-0000000070ad', true),
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-0000000070a1', '00000000-0000-0000-0000-0000000070ae', true),
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-0000000070a3', '00000000-0000-0000-0000-0000000070ae', true),
  ('00000000-0000-0000-0000-00000000700b', '00000000-0000-0000-0000-0000000070b0', '00000000-0000-0000-0000-0000000070bd', true),
  ('00000000-0000-0000-0000-00000000700b', '00000000-0000-0000-0000-0000000070a1', '00000000-0000-0000-0000-0000000070be', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000070e1', '00000000-0000-0000-0000-00000000700a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000070e2', '00000000-0000-0000-0000-00000000700a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000070e3', '00000000-0000-0000-0000-00000000700b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000070f1', '00000000-0000-0000-0000-00000000700a', '+15551117777', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000070f3', '00000000-0000-0000-0000-00000000700b', '+15553337777', null, null, 1);

create function pg_temp.new_job(id uuid, jtype uuid, business uuid default '00000000-0000-0000-0000-00000000700a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  select new_job.id, new_job.business,
         case when new_job.business = '00000000-0000-0000-0000-00000000700a'::uuid
              then '00000000-0000-0000-0000-0000000070f1'::uuid else '00000000-0000-0000-0000-0000000070f3'::uuid end,
         new_job.jtype, '1 Main St',
         case when new_job.business = '00000000-0000-0000-0000-00000000700a'::uuid
              then '00000000-0000-0000-0000-0000000070a0'::uuid else '00000000-0000-0000-0000-0000000070b0'::uuid end,
         '2026-08-01 12:00Z'
$$;

create function pg_temp.done(id uuid, tech uuid, amount bigint, tech_share bigint, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = done.tech where jobs.id = done.id;
  update jobs.jobs set status = 'on_the_way' where jobs.id = done.id;
  update jobs.jobs set status = 'arrived' where jobs.id = done.id;
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = done.tech_share, business_share_cents = done.amount - done.tech_share,
         closed_at = done.closed, closed_by = done.tech
   where jobs.id = done.id;
end
$$;

-- November 2026 in New York (UTC-5 from Nov 1, so the month is 2026-11-01 04:00Z to 2026-12-01 05:00Z):
-- Ann: j1 Car lockout Tue, share $40.01, she paid $3 of parts (earns 3701); j2 Car lockout Tue, share $80;
--      j3 Rekey, share $100, closed 23:30 Sunday Nov 1 in New York (04:30Z Monday in UTC);
--      j4 taken then canceled; j5 done $999 then deleted. October: j6 Car lockout Tue, share $40.
-- Dan: j7 Car lockout, share $20, in November. Ann in Bob Locks: j8 done, share $50, in November.
select pg_temp.new_job('00000000-0000-0000-0000-000000007101', '00000000-0000-0000-0000-0000000070e1'); select pg_temp.new_job('00000000-0000-0000-0000-000000007102', '00000000-0000-0000-0000-0000000070e1');
select pg_temp.new_job('00000000-0000-0000-0000-000000007103', '00000000-0000-0000-0000-0000000070e2'); select pg_temp.new_job('00000000-0000-0000-0000-000000007104', '00000000-0000-0000-0000-0000000070e1');
select pg_temp.new_job('00000000-0000-0000-0000-000000007105', '00000000-0000-0000-0000-0000000070e1'); select pg_temp.new_job('00000000-0000-0000-0000-000000007106', '00000000-0000-0000-0000-0000000070e1');
select pg_temp.new_job('00000000-0000-0000-0000-000000007107', '00000000-0000-0000-0000-0000000070e1'); select pg_temp.new_job('00000000-0000-0000-0000-000000007108', '00000000-0000-0000-0000-0000000070e3', '00000000-0000-0000-0000-00000000700b');
select pg_temp.done('00000000-0000-0000-0000-000000007101', '00000000-0000-0000-0000-0000000070a1', 10000, 4001, '2026-11-03 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-000000007102', '00000000-0000-0000-0000-0000000070a1', 20000, 8000, '2026-11-10 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-000000007103', '00000000-0000-0000-0000-0000000070a1', 25000, 10000, '2026-11-02 04:30Z');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000070a1' where id = '00000000-0000-0000-0000-000000007104';
update jobs.jobs set status = 'canceled', closed_at = '2026-11-04 14:00Z',
       closed_by = '00000000-0000-0000-0000-0000000070a0', cancel_reason = 'Customer called off' where id = '00000000-0000-0000-0000-000000007104';
select pg_temp.done('00000000-0000-0000-0000-000000007105', '00000000-0000-0000-0000-0000000070a1', 99900, 39960, '2026-11-05 15:00Z');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-000000007105';
select pg_temp.done('00000000-0000-0000-0000-000000007106', '00000000-0000-0000-0000-0000000070a1', 10000, 4000, '2026-10-20 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-000000007107', '00000000-0000-0000-0000-0000000070a3', 5000, 2000, '2026-11-06 15:00Z');
-- Dan in September: two jobs where his parts cost more than his share (earns -100 and -201).
select pg_temp.new_job('00000000-0000-0000-0000-000000007109', '00000000-0000-0000-0000-0000000070e1'); select pg_temp.new_job('00000000-0000-0000-0000-000000007110', '00000000-0000-0000-0000-0000000070e1');
select pg_temp.done('00000000-0000-0000-0000-000000007109', '00000000-0000-0000-0000-0000000070a3', 1000, 100, '2026-09-08 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-000000007110', '00000000-0000-0000-0000-0000000070a3', 1000, 100, '2026-09-09 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-000000007108', '00000000-0000-0000-0000-0000000070a1', 12500, 5000, '2026-11-10 15:00Z');
insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by) values
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-000000007101', 1, 'Battery', 1, 300, 'tech'),
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-000000007101', 2, 'Key blank', 1, 500, 'business'),
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-000000007109', 1, 'Lock', 1, 200, 'tech'),
  ('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-000000007110', 1, 'Lock', 1, 301, 'tech');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.mine(business uuid, month text) returns jsonb language sql as $$
  select analytics.month_numbers(mine.business, mine.month) -> 'my_month'
$$;

-- Ann, a tech of Key Pro.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000070a1');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-11') -> 'average_earnings_cents', '7234'::jsonb,
  'a tech with 3 done jobs: average earnings is earnings / 3 in cents, half up (21701 / 3 = 7233.67)');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-11') -> 'best_days', '[0, 11701, 0, 0, 0, 0, 10000]'::jsonb,
  'best days are Monday first, 7 items; the close at 23:30 Sunday in New York counts on Sunday (index 6), not Monday');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-11') -> 'by_job_type',
  '[{"job_type_id": "00000000-0000-0000-0000-0000000070e1", "name": "Car lockout", "earnings_cents": 11701},
    {"job_type_id": "00000000-0000-0000-0000-0000000070e2", "name": "Rekey", "earnings_cents": 10000}]'::jsonb,
  'job types: one row per type, earnings = tech share minus parts the tech paid, most first; canceled and deleted jobs count nowhere');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-10'),
  '{"average_earnings_cents": 4000, "best_days": [0, 4000, 0, 0, 0, 0, 0], "by_job_type": [{"job_type_id": "00000000-0000-0000-0000-0000000070e1", "name": "Car lockout", "earnings_cents": 4000}], "goal_cents": null}'::jsonb,
  'my_month covers the month asked only: October holds none of November (Oct 20 is a Tuesday)');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-06'),
  '{"average_earnings_cents": null, "best_days": [0, 0, 0, 0, 0, 0, 0], "by_job_type": [], "goal_cents": null}'::jsonb,
  'a month with no done job: average null, seven 0s, no job type rows');
select is(jsonb_array_length(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-11') -> 'best_days'), 7,
  'best days always has 7 items');

-- Ann in the other business: only her own job there, none of Key Pro.
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700b', '2026-11') -> 'best_days', '[0, 5000, 0, 0, 0, 0, 0]'::jsonb,
  'two businesses: a tech''s my_month holds only the asked business (Nov 10 in Chicago is a Tuesday)');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700b', '2026-11') #> '{by_job_type,0,name}', '"Rekey"'::jsonb,
  'two businesses: the job type is the other business''s own');

-- Dan: none of Ann's jobs.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000070a3');
select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-11'),
  '{"average_earnings_cents": 2000, "best_days": [0, 0, 0, 0, 2000, 0, 0], "by_job_type": [{"job_type_id": "00000000-0000-0000-0000-0000000070e1", "name": "Car lockout", "earnings_cents": 2000}], "goal_cents": null}'::jsonb,
  'another tech''s jobs in the same month change none of a tech''s my_month (Nov 6 is a Friday)');

select is(pg_temp.mine('00000000-0000-0000-0000-00000000700a', '2026-09') -> 'average_earnings_cents', '-150'::jsonb,
  'a negative average rounds half up too (-301 / 2 = -150.5 -> -150, not -151)');

-- The helpers are granted to no one: the API reaches them only through month_numbers.
select throws_ok($$select analytics.my_month_of('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-0000000070a3',
                                                '2026-11-01Z', '2026-12-01Z', 'UTC')$$, '42501',
  null, 'jovi_api cannot call analytics.my_month_of directly (42501)');
select throws_ok($$select * from jobs.done_by_tech_in('00000000-0000-0000-0000-00000000700a', '00000000-0000-0000-0000-0000000070a3',
                                                      '2026-11-01Z', '2026-12-01Z')$$, '42501',
  null, 'jovi_api cannot call jobs.done_by_tech_in directly (42501)');

-- Olive, an owner (analytics.view_all): my_month is null, the owner numbers stay.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000070a0');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000700a', '2026-11') -> 'my_month', 'null'::jsonb,
  'an owner reads my_month as null');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000700a', '2026-11') ->> 'scope', 'business',
  'the owner answer keeps scope business');

-- Bob is not in Key Pro.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000070b0');
select throws_ok($$select analytics.month_numbers('00000000-0000-0000-0000-00000000700a', '2026-11')$$, '42501',
  null, 'someone not in the business is still refused (42501)');

select * from finish();
rollback;
