-- B26 acceptance: one month in numbers by the business time zone. Spec: agent-os/specs/2026-12-14-2035-monthly-insights
-- The API calls analytics.month_numbers as the role jovi_api, with the caller's token claims set.
-- analytics reads closed jobs only through the jobs door jobs.closed_in (granted to no one).
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

select has_function('analytics', 'month_numbers', array['uuid', 'text'],
  'analytics.month_numbers(business, month) exists');
select has_function('jobs', 'closed_in', array['uuid', 'timestamp with time zone', 'timestamp with time zone'],
  'jobs.closed_in(business, from, to) exists');

-- Olive owns Key Pro (New York). Ann and Dan are its techs. Bob owns Bob Locks (Chicago).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000060a0', '+15550006010', now()),
  ('00000000-0000-0000-0000-0000000060a1', '+15550006011', now()),
  ('00000000-0000-0000-0000-0000000060a3', '+15550006013', now()),
  ('00000000-0000-0000-0000-0000000060b0', '+15550006020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000060a0', '+15550006010', 'Olive'),
  ('00000000-0000-0000-0000-0000000060a1', '+15550006011', 'Ann'),
  ('00000000-0000-0000-0000-0000000060a3', '+15550006013', 'Dan'),
  ('00000000-0000-0000-0000-0000000060b0', '+15550006020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000600a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000600b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000060ad', '00000000-0000-0000-0000-00000000600a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000060ae', '00000000-0000-0000-0000-00000000600a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000060bd', '00000000-0000-0000-0000-00000000600b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000600a'::uuid, '00000000-0000-0000-0000-0000000060ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000600b', '00000000-0000-0000-0000-0000000060bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060a0', '00000000-0000-0000-0000-0000000060ad', true),
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060a1', '00000000-0000-0000-0000-0000000060ae', true),
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060a3', '00000000-0000-0000-0000-0000000060ae', true),
  ('00000000-0000-0000-0000-00000000600b', '00000000-0000-0000-0000-0000000060b0', '00000000-0000-0000-0000-0000000060bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000060e1', '00000000-0000-0000-0000-00000000600a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000060e3', '00000000-0000-0000-0000-00000000600b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000060f1', '00000000-0000-0000-0000-00000000600a', '+15551116666', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000060f3', '00000000-0000-0000-0000-00000000600b', '+15553338888', null, null, 1);

-- Fixture helpers, as the database owner. A done job walks the legal order first.
create function pg_temp.new_job(id uuid, business uuid default '00000000-0000-0000-0000-00000000600a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  select new_job.id, new_job.business,
         case when new_job.business = '00000000-0000-0000-0000-00000000600a'::uuid
              then '00000000-0000-0000-0000-0000000060f1'::uuid else '00000000-0000-0000-0000-0000000060f3'::uuid end,
         case when new_job.business = '00000000-0000-0000-0000-00000000600a'::uuid
              then '00000000-0000-0000-0000-0000000060e1'::uuid else '00000000-0000-0000-0000-0000000060e3'::uuid end,
         '1 Main St',
         case when new_job.business = '00000000-0000-0000-0000-00000000600a'::uuid
              then '00000000-0000-0000-0000-0000000060a0'::uuid else '00000000-0000-0000-0000-0000000060b0'::uuid end,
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

create function pg_temp.canceled(id uuid, tech uuid, closed timestamptz) returns void language plpgsql as $$
begin
  if canceled.tech is not null then
    update jobs.jobs set status = 'accepted', tech_id = canceled.tech where jobs.id = canceled.id;
  end if;
  update jobs.jobs set status = 'canceled', closed_at = canceled.closed,
         closed_by = '00000000-0000-0000-0000-0000000060a0', cancel_reason = 'Customer called off'
   where jobs.id = canceled.id;
end
$$;

-- October 2026 in New York (UTC-4 until Nov 1, so the month is 2026-10-01 04:00Z to 2026-11-01 04:00Z):
-- c1 Ann done $100 (share 40/60), parts: business paid $5, Ann paid $3
-- c2 Ann done $200, then the owner corrected it to $250 (share 100/150)
-- c3 Dan done $50 (share 20/30) at 23:30 on Oct 31 in New York (03:30Z Nov 1), Dan paid $2 of parts
-- c4 canceled before anyone took it; c5 Ann took it, then canceled
-- c6 Ann done $999, then deleted
-- September: c7 Ann done $80 (share 32/48); c8 Dan done $10 (share 4/6) at 23:30 Sep 30 New York.
-- August: 46 done ($10 each, one $10.23) and 2 canceled, all Ann's. June: nothing.
-- Bob Locks: cb done $123.45 in October.
select pg_temp.new_job(('00000000-0000-0000-0000-0000000060' || n)::uuid)
  from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) n;
select pg_temp.new_job('00000000-0000-0000-0000-0000000060cb', '00000000-0000-0000-0000-00000000600b');
select pg_temp.done('00000000-0000-0000-0000-0000000060c1', '00000000-0000-0000-0000-0000000060a1', 10000, 4000, '2026-10-05 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-0000000060c2', '00000000-0000-0000-0000-0000000060a1', 20000, 8000, '2026-10-20 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-0000000060c3', '00000000-0000-0000-0000-0000000060a3', 5000, 2000, '2026-11-01 03:30Z');
select pg_temp.canceled('00000000-0000-0000-0000-0000000060c4', null, '2026-10-10 14:00Z');
select pg_temp.canceled('00000000-0000-0000-0000-0000000060c5', '00000000-0000-0000-0000-0000000060a1', '2026-10-12 14:00Z');
select pg_temp.done('00000000-0000-0000-0000-0000000060c6', '00000000-0000-0000-0000-0000000060a1', 99900, 39960, '2026-10-15 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-0000000060c7', '00000000-0000-0000-0000-0000000060a1', 8000, 3200, '2026-09-20 15:00Z');
select pg_temp.done('00000000-0000-0000-0000-0000000060c8', '00000000-0000-0000-0000-0000000060a3', 1000, 400, '2026-10-01 03:30Z');
select pg_temp.done('00000000-0000-0000-0000-0000000060cb', '00000000-0000-0000-0000-0000000060b0', 12345, 0, '2026-10-15 15:00Z');
-- The correction updates the job in place (as jobs.correct_amount's owner, like a real correction).
select platform.open_mark('jobs.correcting', '00000000-0000-0000-0000-0000000060c2');
update jobs.jobs set amount_cents = 25000, tech_share_cents = 10000, business_share_cents = 15000
 where id = '00000000-0000-0000-0000-0000000060c2';
select platform.close_mark('jobs.correcting');
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000000060c6';
insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by) values
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060c1', 1, 'Key blank', 1, 500, 'business'),
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060c1', 2, 'Battery', 1, 300, 'tech'),
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060c3', 1, 'Pins', 1, 200, 'tech');

select pg_temp.new_job(('00000000-0000-0000-0000-0000006' || lpad(n::text, 5, '0'))::uuid)
  from generate_series(1, 48) n;
select pg_temp.done(('00000000-0000-0000-0000-0000006' || lpad(n::text, 5, '0'))::uuid,
                    '00000000-0000-0000-0000-0000000060a1', case n when 1 then 1023 else 1000 end, 400,
                    '2026-08-15 15:00Z')
  from generate_series(1, 46) n;
select pg_temp.canceled(('00000000-0000-0000-0000-0000006' || lpad(n::text, 5, '0'))::uuid, null, '2026-08-16 15:00Z')
  from generate_series(47, 48) n;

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

-- The jobs door, as the database owner (granted to no one): October's closes in New York.
select is((select string_agg(right(c.id::text, 2), ',' order by right(c.id::text, 2))
             from jobs.closed_in('00000000-0000-0000-0000-00000000600a', '2026-10-01 04:00Z', '2026-11-01 04:00Z') c),
  'c1,c2,c3,c4,c5', 'jobs.closed_in gives the live jobs of the business closed in the range, no deleted or other business');
select ok(not has_function_privilege('jovi_api', 'jobs.closed_in(uuid, timestamptz, timestamptz)', 'execute'),
  'jobs.closed_in is granted to no one');
select ok(has_function_privilege('jovi_api', 'analytics.month_numbers(uuid, text)', 'execute')
          and not has_function_privilege('authenticated', 'analytics.month_numbers(uuid, text)', 'execute'),
  'analytics.month_numbers is granted to jovi_api only');

-- Owner (analytics.view_all), October.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') ->> 'time_zone', 'America/New_York',
  'the answer carries the business time zone');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') ->> 'month', '2026-10',
  'the answer carries the month asked');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,revenue_cents}', '40000'::jsonb,
  'revenue is the sum of the amounts of jobs done in the month');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,jobs_done}', '3'::jsonb,
  'jobs done is their count');
select ok(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,jobs_done}' = '3'::jsonb
          and analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-11') #> '{current,jobs_done}' = '0'::jsonb,
  'a job closed at 23:30 on the 31st in the business zone counts in that month, not the next, though UTC is already the next day');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,jobs_canceled}', '2'::jsonb,
  'canceled jobs count as canceled and not in revenue');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,cancel_rate_basis_points}', '4000'::jsonb,
  'the cancel rate is canceled / (done + canceled) in basis points');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-08') #> '{current,cancel_rate_basis_points}', '417'::jsonb,
  '2 canceled and 46 done is a cancel rate of 417 basis points (half up)');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,average_cents}', '13333'::jsonb,
  'the average is revenue / jobs done in cents');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-08') #> '{current,average_cents}', '1001'::jsonb,
  'the average rounds half up (46023 / 46 = 1000.5)');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-06') -> 'current',
  '{"revenue_cents": 0, "jobs_done": 0, "jobs_canceled": 0, "average_cents": null, "cancel_rate_basis_points": null, "business_profit_cents": 0, "earnings_cents": null}'::jsonb,
  'a month with no job closed has counts and sums 0 and average and cancel rate null');
select ok(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,revenue_cents}' = '40000'::jsonb,
  'a done job whose amount was corrected counts at the corrected amount ($250, not $200)');
select ok(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,jobs_done}' = '3'::jsonb
          and analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,revenue_cents}' = '40000'::jsonb,
  'a deleted job counts nowhere');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,business_profit_cents}', '23500'::jsonb,
  'business profit is the business share minus parts the business paid');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', null) ->> 'month',
  to_char(now() at time zone 'America/New_York', 'YYYY-MM'),
  'with no month asked, the answer is the business''s current month by its time zone');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') -> 'previous',
  analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-09') -> 'current',
  'the answer also holds the month before with the same numbers');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{previous,revenue_cents}', '9000'::jsonb,
  'the month before counts the close at 23:30 on Sep 30 in the business zone');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') ->> 'scope', 'business',
  'an owner with analytics.view_all reads scope business');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,earnings_cents}', 'null'::jsonb,
  'in scope business, earnings is null');

-- Ann, a tech, October: c1, c2 done, c5 canceled.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a1');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') ->> 'scope', 'own',
  'a tech reads scope own');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') -> 'current',
  '{"revenue_cents": 35000, "jobs_done": 2, "jobs_canceled": 1, "average_cents": 17500, "cancel_rate_basis_points": 3333, "business_profit_cents": null, "earnings_cents": 13700}'::jsonb,
  'a tech counts only jobs they were the tech of; earnings is their tech share minus parts they paid; business profit is null');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{previous,revenue_cents}', '8000'::jsonb,
  'a tech''s month before also counts only their own jobs');

-- Dan, the other tech: none of Ann's jobs change his numbers.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a3');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') -> 'current',
  '{"revenue_cents": 5000, "jobs_done": 1, "jobs_canceled": 0, "average_cents": 5000, "cancel_rate_basis_points": 0, "business_profit_cents": null, "earnings_cents": 1800}'::jsonb,
  'another tech''s jobs in the same month change none of a tech''s numbers');

-- Bob, owner of the other business.
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060b0');
select ok(pg_temp.fails_with($$select analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10')$$, '42501'),
  'someone not in the business is refused (42501)');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600b', '2026-10') #> '{current,revenue_cents}', '12345'::jsonb,
  'the owner of one business counts no job of the other');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600b', '2026-10') ->> 'time_zone', 'America/Chicago',
  'each business reads its own time zone');

-- Live checks, not the token: a disabled tech is refused, an owner who lost analytics.view_all reads own.
reset role;
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000600a' and user_id = '00000000-0000-0000-0000-0000000060a1';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a1');
select ok(pg_temp.fails_with($$select analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10')$$, '42501'),
  'a disabled tech is refused, checked live');
reset role;
update identity.role_permissions set deleted_at = now()
 where role_id = '00000000-0000-0000-0000-0000000060ad' and permission_key = 'analytics.view_all';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') ->> 'scope', 'own',
  'an owner whose role lost analytics.view_all reads scope own, checked live');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,jobs_done}', '0'::jsonb,
  'in scope own, an owner who was the tech of no job counts nothing');
select is(analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-10') #> '{current,jobs_canceled}', '0'::jsonb,
  'a canceled job no tech took counts only for the business');

-- Fail closed: a null business is refused, and a bad month is a clean 22023 (not to_date's 22008).
select ok(pg_temp.fails_with($$select analytics.month_numbers(null, '2026-10')$$, '42501'),
  'a null business is refused (42501), not read as no check');
select ok(pg_temp.fails_with($$select analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '2026-13')$$, '22023'),
  'month 13 is refused (22023)');
select ok(pg_temp.fails_with($$select analytics.month_numbers('00000000-0000-0000-0000-00000000600a', 'abc')$$, '22023'),
  'a month that is not yyyy-mm is refused (22023)');
select ok(pg_temp.fails_with($$select analytics.month_numbers('00000000-0000-0000-0000-00000000600a', '0000-01')$$, '22023'),
  'year 0000 is refused (22023), not a 22008 from to_date');

select * from finish();
rollback;
