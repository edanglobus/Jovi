-- B71 acceptance: the months archive, newest first, with numbers and settlement open or closed.
-- Spec: agent-os/specs/2026-12-15-0800-monthly-archive
-- B210: average_cents per month. Spec: agent-os/specs/2026-12-15-1630-archive-avg-ticket
-- The API calls analytics.history_months as the role jovi_api, with the caller's token claims set.
-- The settlement state reads the ledger only through ledger.unsettled_in (granted to no one).
-- "Today" is the real clock, so the current month and the oldest months are checked relative to now().
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

select has_function('analytics', 'history_months', array['uuid'],
  'analytics.history_months(business) exists');
select has_function('ledger', 'unsettled_in',
  array['uuid', 'timestamp with time zone', 'timestamp with time zone', 'uuid'],
  'ledger.unsettled_in(business, from, to, tech) exists');

-- Olive owns Key Pro (New York, since 2025-11), New Locks (created two months before this one)
-- and Old Locks (since 2015). Ann and Dan are Key Pro techs. Bob owns Bob Locks (Chicago, since
-- 2026-10). Uma owned Uma Keys and was turned off.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000071a0', '+15550007110', now()),
  ('00000000-0000-0000-0000-0000000071a1', '+15550007111', now()),
  ('00000000-0000-0000-0000-0000000071a3', '+15550007113', now()),
  ('00000000-0000-0000-0000-0000000071b0', '+15550007120', now()),
  ('00000000-0000-0000-0000-0000000071c0', '+15550007130', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000071a0', '+15550007110', 'Olive'),
  ('00000000-0000-0000-0000-0000000071a1', '+15550007111', 'Ann'),
  ('00000000-0000-0000-0000-0000000071a3', '+15550007113', 'Dan'),
  ('00000000-0000-0000-0000-0000000071b0', '+15550007120', 'Bob'),
  ('00000000-0000-0000-0000-0000000071c0', '+15550007130', 'Uma');
insert into identity.businesses (id, name, time_zone, default_tech_percent, created_at) values
  ('00000000-0000-0000-0000-00000000710a', 'Key Pro', 'America/New_York', 40, '2025-11-15 15:00Z'),
  ('00000000-0000-0000-0000-00000000710b', 'Bob Locks', 'America/Chicago', 35, '2026-10-01 15:00Z'),
  ('00000000-0000-0000-0000-00000000710c', 'New Locks', 'America/New_York', 40,
   ((date_trunc('month', now() at time zone 'America/New_York') - interval '2 months' + interval '10 days')
     at time zone 'America/New_York')),
  ('00000000-0000-0000-0000-00000000710d', 'Old Locks', 'America/New_York', 40, '2015-01-10 15:00Z'),
  ('00000000-0000-0000-0000-00000000710e', 'Uma Keys', 'America/New_York', 40, '2026-01-10 15:00Z');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000071ad', '00000000-0000-0000-0000-00000000710a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000071ae', '00000000-0000-0000-0000-00000000710a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000071bd', '00000000-0000-0000-0000-00000000710b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000071cd', '00000000-0000-0000-0000-00000000710c', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000071dd', '00000000-0000-0000-0000-00000000710d', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000071ed', '00000000-0000-0000-0000-00000000710e', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.key = 'owner' and r.business_id::text like '00000000-0000-0000-0000-0000000071%'
  union all
  select '00000000-0000-0000-0000-00000000710a', '00000000-0000-0000-0000-0000000071ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000710a', '00000000-0000-0000-0000-0000000071a0', '00000000-0000-0000-0000-0000000071ad', true),
  ('00000000-0000-0000-0000-00000000710a', '00000000-0000-0000-0000-0000000071a1', '00000000-0000-0000-0000-0000000071ae', true),
  ('00000000-0000-0000-0000-00000000710a', '00000000-0000-0000-0000-0000000071a3', '00000000-0000-0000-0000-0000000071ae', true),
  ('00000000-0000-0000-0000-00000000710b', '00000000-0000-0000-0000-0000000071b0', '00000000-0000-0000-0000-0000000071bd', true),
  ('00000000-0000-0000-0000-00000000710c', '00000000-0000-0000-0000-0000000071a0', '00000000-0000-0000-0000-0000000071cd', true),
  ('00000000-0000-0000-0000-00000000710d', '00000000-0000-0000-0000-0000000071a0', '00000000-0000-0000-0000-0000000071dd', true),
  ('00000000-0000-0000-0000-00000000710e', '00000000-0000-0000-0000-0000000071c0', '00000000-0000-0000-0000-0000000071ed', false);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000071e1', '00000000-0000-0000-0000-00000000710a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000071e3', '00000000-0000-0000-0000-00000000710b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000071f1', '00000000-0000-0000-0000-00000000710a', '+15551117111', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000071f3', '00000000-0000-0000-0000-00000000710b', '+15553337111', null, null, 1);

-- Fixture helpers, as the database owner.
create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000071' || n)::uuid
$$;

create function pg_temp.new_job(n text, business uuid default '00000000-0000-0000-0000-00000000710a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  select pg_temp.id(new_job.n), new_job.business,
         case when new_job.business = pg_temp.id('0a') then pg_temp.id('f1') else pg_temp.id('f3') end,
         case when new_job.business = pg_temp.id('0a') then pg_temp.id('e1') else pg_temp.id('e3') end,
         '1 Main St',
         case when new_job.business = pg_temp.id('0a') then pg_temp.id('a0') else pg_temp.id('b0') end,
         '2025-11-15 16:00Z'
$$;

create function pg_temp.done(n text, tech uuid, amount bigint, tech_share bigint, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = done.tech where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done.n);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = done.tech_share, business_share_cents = done.amount - done.tech_share,
         closed_at = done.closed, closed_by = done.tech
   where id = pg_temp.id(done.n);
end
$$;

-- A ledger move written at a given time (the API writes it with now(); the owner may pick it here).
create function pg_temp.move(n text, tech uuid, job text, kind text, cents bigint, at timestamptz)
returns void language sql as $$
  insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents, created_at)
  values (pg_temp.id(move.n), pg_temp.id('0a'), move.tech, pg_temp.id(move.job), move.kind, move.cents, move.at)
$$;

create function pg_temp.settle(n text, tech uuid, at timestamptz, moves text[]) returns void
language sql as $$
  insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count, closed_at)
  select pg_temp.id(settle.n), pg_temp.id('0a'), settle.tech, sum(e.cents), count(*), settle.at
    from ledger.entries e where e.id = any (select pg_temp.id(m) from unnest(settle.moves) m);
  insert into ledger.settlement_entries (business_id, settlement_id, entry_id)
  select pg_temp.id('0a'), pg_temp.id(settle.n), pg_temp.id(m) from unnest(settle.moves) m;
$$;

-- Key Pro (New York), jobs by month:
-- 2025-12: k4 Ann done $80, no move.
-- 2026-07: k7 Ann done $70; its move m7 settled on Jul 10 (s3), then a correction m7c on Jul 20, not settled.
-- 2026-08: nothing.
-- 2026-09: k5 Ann done $40 (move m5 settled in s1), k6 Dan done $60 (move m6 not settled).
-- 2026-10: k1 Ann done $50.00 (m1, s1), k2 Dan done $300.25 (m2, s2), k3 canceled.
-- This month: k8 Ann done $90, its move m8 settled right away (s4).
-- Bob Locks (Chicago): kb done $25 at 23:30 on Oct 31 in Chicago (04:30Z Nov 1).
select pg_temp.new_job(n) from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) n;
select pg_temp.new_job('cb', pg_temp.id('0b'));
select pg_temp.done('c1', pg_temp.id('a1'), 5000, 2000, '2026-10-05 15:00Z');
select pg_temp.done('c2', pg_temp.id('a3'), 30025, 12010, '2026-10-20 15:00Z');
update jobs.jobs set status = 'canceled', closed_at = '2026-10-12 14:00Z', closed_by = pg_temp.id('a0'),
       cancel_reason = 'Customer called off'
 where id = pg_temp.id('c3');
select pg_temp.done('c4', pg_temp.id('a1'), 8000, 3200, '2025-12-10 15:00Z');
select pg_temp.done('c5', pg_temp.id('a1'), 4000, 1600, '2026-09-10 15:00Z');
select pg_temp.done('c6', pg_temp.id('a3'), 6000, 2400, '2026-09-12 15:00Z');
select pg_temp.done('c7', pg_temp.id('a1'), 7000, 2800, '2026-07-05 15:00Z');
select pg_temp.done('c8', pg_temp.id('a1'), 9000, 3600, now());
select pg_temp.done('cb', pg_temp.id('b0'), 2500, 0, '2026-11-01 04:30Z');

select pg_temp.move('d1', pg_temp.id('a1'), 'c1', 'job', -3000, '2026-10-05 15:00Z');
select pg_temp.move('d2', pg_temp.id('a3'), 'c2', 'job', -18015, '2026-10-20 15:00Z');
select pg_temp.move('d5', pg_temp.id('a1'), 'c5', 'job', -2400, '2026-09-10 15:00Z');
select pg_temp.move('d6', pg_temp.id('a3'), 'c6', 'job', -3600, '2026-09-12 15:00Z');
select pg_temp.move('d7', pg_temp.id('a1'), 'c7', 'job', -4200, '2026-07-05 15:00Z');
select pg_temp.move('d8', pg_temp.id('a1'), 'c8', 'job', -5400, now());
select pg_temp.settle('51', pg_temp.id('a1'), '2026-10-25 15:00Z', array['d1', 'd5']);
select pg_temp.settle('52', pg_temp.id('a3'), '2026-10-25 15:00Z', array['d2']);
select pg_temp.settle('53', pg_temp.id('a1'), '2026-07-10 15:00Z', array['d7']);
select pg_temp.settle('54', pg_temp.id('a1'), now(), array['d8']);
select pg_temp.move('d9', pg_temp.id('a1'), 'c7', 'correction', 400, '2026-07-20 15:00Z');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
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

-- One month of an answer, by its yyyy-mm.
create function pg_temp.month_of(answer jsonb, month text) returns jsonb language sql as $$
  select m from jsonb_array_elements(answer -> 'months') m where m ->> 'month' = month_of.month
$$;

create function pg_temp.this_month(back int default 0) returns text language sql as $$
  select to_char(date_trunc('month', now() at time zone 'America/New_York') - make_interval(months => back), 'YYYY-MM')
$$;

-- to_regprocedure: a missing function fails the test instead of aborting the file.
select ok(to_regprocedure('ledger.unsettled_in(uuid, timestamptz, timestamptz, uuid)') is not null
          and not has_function_privilege('jovi_api', to_regprocedure('ledger.unsettled_in(uuid, timestamptz, timestamptz, uuid)'), 'execute')
          and not has_function_privilege('authenticated', to_regprocedure('ledger.unsettled_in(uuid, timestamptz, timestamptz, uuid)'), 'execute'),
  'ledger.unsettled_in is granted to no one');
select ok(coalesce(has_function_privilege('jovi_api', to_regprocedure('analytics.history_months(uuid)'), 'execute')
                   and not has_function_privilege('authenticated', to_regprocedure('analytics.history_months(uuid)'), 'execute'), false),
  'analytics.history_months is granted to jovi_api only');

-- Months archive, as the owner.
select pg_temp.as_caller('a0');
select is(
  (select array_agg(m ->> 'month' order by o)
     from jsonb_array_elements(analytics.history_months(pg_temp.id('0c')) -> 'months') with ordinality t(m, o)),
  array[pg_temp.this_month(), pg_temp.this_month(1), pg_temp.this_month(2)],
  'given a business created in 2026-09 and today in 2026-11, when the owner lists months, then the answer has 2026-11, 2026-10, 2026-09 in that order');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0c')), pg_temp.this_month(1)),
  jsonb_build_object('month', pg_temp.this_month(1), 'revenue_cents', 0, 'jobs_done', 0, 'average_cents', null,
                     'business_profit_cents', 0, 'earnings_cents', null, 'settlement', 'closed', 'imported_jobs', 0),
  'a month with no job is included with zeros');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-10') -> 'revenue_cents', '35025'::jsonb,
  'given done jobs of $50.00 and $300.25 closed in 2026-10 and a canceled job, when the owner lists months, then 2026-10 has revenue_cents 35025');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-10') -> 'jobs_done', '2'::jsonb,
  '2026-10 has jobs_done 2');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-10') -> 'business_profit_cents',
  analytics.month_numbers(pg_temp.id('0a'), '2026-10') #> '{current,business_profit_cents}',
  '2026-10 has business_profit_cents equal to getMonthInsights for 2026-10');
select is(analytics.history_months(pg_temp.id('0a')) ->> 'time_zone', 'America/New_York',
  'the answer carries the business time zone');

-- Average ticket (B210), as the owner.
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-10') -> 'average_cents', '17513'::jsonb,
  'given done jobs of $50.00 and $300.25 closed in 2026-10 and a canceled job, when the owner reads the months, then 2026-10 has average_cents 17513 (35025 / 2, half up)');
select is(jsonb_typeof(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-08') -> 'average_cents'), 'null',
  'given a month with no job done, when the months are read, then its average_cents is null');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-09') -> 'average_cents',
  analytics.month_numbers(pg_temp.id('0a'), '2026-09') #> '{current,average_cents}',
  'given a month, when the months are read, then its average_cents equals analytics.month_numbers average_cents for that month and the same caller');

select pg_temp.as_caller('b0');
select ok(pg_temp.month_of(analytics.history_months(pg_temp.id('0b')), '2026-10') -> 'jobs_done' = '1'::jsonb
          and pg_temp.month_of(analytics.history_months(pg_temp.id('0b')), '2026-11') -> 'jobs_done' = '0'::jsonb,
  'given a job closed at 23:30 on Oct 31 in the business time zone (Nov 1 in UTC), when months are listed, then it counts in 2026-10');

select pg_temp.as_caller('a0');
select ok(jsonb_array_length(analytics.history_months(pg_temp.id('0d')) -> 'months') = 120
          and analytics.history_months(pg_temp.id('0d')) #>> '{months,0,month}' = pg_temp.this_month()
          and analytics.history_months(pg_temp.id('0d')) #>> '{months,119,month}' = pg_temp.this_month(119),
  'given a business older than HISTORY_MAX_MONTHS months, when listed, then only the newest HISTORY_MAX_MONTHS months are answered');

-- Settlement state, as the owner.
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), pg_temp.this_month()) ->> 'settlement', 'open',
  'given the current month, when months are listed, then its settlement is open even with every move settled');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-09') ->> 'settlement', 'open',
  'given a past month with a move not in any settlement, when listed, then its settlement is open');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-10') ->> 'settlement', 'closed',
  'given a past month whose every move is in a settlement, when listed, then its settlement is closed');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-08') ->> 'settlement', 'closed',
  'given a past month with no ledger move, when listed, then its settlement is closed');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-07') ->> 'settlement', 'open',
  'given a settled month and a correction written in it later, not settled yet, when listed, then the month is open again');

-- Permissions.
select pg_temp.as_caller('a1');
select is(analytics.history_months(pg_temp.id('0a')) ->> 'scope', 'own',
  'given a tech, when they list months, then scope is own');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-10'),
  jsonb_build_object('month', '2026-10', 'revenue_cents', 5000, 'jobs_done', 1, 'average_cents', 5000,
    'imported_jobs', null, 'business_profit_cents', null,
    'earnings_cents', analytics.month_numbers(pg_temp.id('0a'), '2026-10') #> '{current,earnings_cents}',
    'settlement', 'closed'),
  'given a tech, numbers count only their jobs with earnings_cents, and business_profit_cents is null');
select ok(coalesce(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-09') -> 'average_cents' = '4000'::jsonb
          and pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-09') -> 'average_cents'
              = analytics.month_numbers(pg_temp.id('0a'), '2026-09') #> '{current,average_cents}', false),
  'given a tech without analytics.view_all, when they read the months, then average_cents is their own revenue / their own jobs done');
select is(pg_temp.month_of(analytics.history_months(pg_temp.id('0a')), '2026-09') ->> 'settlement', 'closed',
  'given a tech whose own moves of a past month are all settled while another tech''s are not, when they list months, then that month is closed for them');

select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with(format('select analytics.history_months(%L)', pg_temp.id('0b')), '42501'),
  'given a user of business A, when they list months with businessId of business B, then it is refused');

select pg_temp.as_caller('c0');
select ok(pg_temp.fails_with(format('select analytics.history_months(%L)', pg_temp.id('0e')), '42501'),
  'given an owner turned off in the business after the token was issued, when they list months, then it is refused');

select * from finish();
rollback;
