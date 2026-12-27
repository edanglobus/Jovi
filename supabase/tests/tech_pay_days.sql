-- B459 acceptance: a tech's own pay by day and week. Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
-- analytics.own_month_on(business, tech, month, today) and own_week_on(business, tech, day, today)
-- are read as the database owner with a fixed `today`, mostly Tuesday December 22, 2026. The API
-- calls own_month(business, month) and own_week(business, day): {outcome: ok} || the sums,
-- {outcome: not_found | future_month | future_week}, or 42501 without balance.view_own.
--   month: time_zone, month, is_running, through_day, tech_percent, business_percent, jobs_ever,
--     days and before_days (the whole month before) [{day, earnings_cents, jobs_done, jobs_canceled}],
--     months [{month, earnings_cents, jobs_done, jobs_canceled, days_worked}] oldest first,
--     job_types [{job_type_id, key, name, jobs_done, earnings_cents}],
--     booked [{day, quoted_price_cents, job_percent, job_type_percent, tech_percent}],
--     first_jobs [{job_id, job_type_name, closed_at, amount_cents, parts_cents, tech_percent, earnings_cents}]
--   week: time_zone, from, to, is_running, through, jobs [a first_jobs line and its day],
--     before_days (the whole week before) [{day, earnings_cents, jobs_done}]
-- Only days with a job have a row: the API fills the others.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5('b459 ' || name)::uuid
$$;

-- a: Ann (35%), Dan (no percent), Zed (no jobs) are techs, Olive owns it and does jobs too, Dee
-- may not see her own money, Lee was removed. b: Ann (50%) and Nia work there too. n: Nia is new,
-- Otto is not. east and west: Ann, far from UTC. Bob is only in b.
create temp table people as
  select * from (values ('olive', '0001'), ('ann', '0002'), ('dan', '0003'), ('zed', '0004'), ('dee', '0005'),
                        ('lee', '0006'), ('nia', '0007'), ('otto', '0008'), ('bob', '0009')) x(p, n);
insert into auth.users (id, phone, phone_confirmed_at) select pg_temp.id(p), '+1555459' || n, now() from people;
insert into identity.users (id, phone, name) select pg_temp.id(p), '+1555459' || n, 'Name of ' || p from people;
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), 'Shop ' || b, zone, 40
    from (values ('a', 'America/New_York'), ('b', 'America/New_York'), ('n', 'America/New_York'),
                 ('east', 'Pacific/Kiritimati'), ('west', 'Pacific/Niue')) x(b, zone);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || k), pg_temp.id(b), k, k
    from unnest(array['a', 'b', 'n', 'east', 'west']) b, unnest(array['owner', 'technician', 'dispatcher']) k;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key
    from identity.permissions, unnest(array['a', 'b', 'n', 'east', 'west']) b
  union all
  select pg_temp.id(b), pg_temp.id(b || 'technician'), k
    from unnest(array['a', 'b', 'n', 'east', 'west']) b,
         unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select pg_temp.id('a'), pg_temp.id('adispatcher'), 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, tech_percent)
  select pg_temp.id(b), pg_temp.id(p), pg_temp.id(b || r), percent
    from (values ('a', 'olive', 'owner', null), ('a', 'ann', 'technician', 35), ('a', 'dan', 'technician', null),
                 ('a', 'zed', 'technician', null), ('a', 'dee', 'dispatcher', null),
                 ('b', 'bob', 'owner', null), ('b', 'ann', 'technician', 50), ('b', 'nia', 'technician', null),
                 ('n', 'nia', 'technician', null), ('n', 'otto', 'technician', null),
                 ('east', 'ann', 'technician', null), ('west', 'ann', 'technician', null)) x(b, p, r, percent);
insert into identity.memberships (business_id, user_id, role_id, active, deleted_at)
  values (pg_temp.id('a'), pg_temp.id('lee'), pg_temp.id('atechnician'), false, now());
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, tech_percent)
  select pg_temp.id(b || t), pg_temp.id(b), t, 'Type ' || t, 'key', 30, percent
    from unnest(array['a', 'b', 'n']) b, (values ('rekey', null), ('safe', 50)) x(t, percent);
-- "Old rekey" was renamed.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at, replaced_by)
  values (pg_temp.id('aold'), pg_temp.id('a'), 'rekey', 'Old rekey', 'key', 30, now(), pg_temp.id('arekey'));
insert into customers.customers (id, business_id, phone, name, last_address)
  select pg_temp.id(b || 'carla'), pg_temp.id(b), '+15554590100', 'Carla', '1 Main St'
    from unnest(array['a', 'b', 'n']) b;

-- A closed job, saved as a close saves it: the tech's share is percent of (amount - parts), plus
-- the parts they paid.
create function pg_temp.done(job text, b text, tech text, closed timestamptz, amount bigint, percent integer,
                             kind text default 'rekey', business_parts bigint default 0, tech_parts bigint default 0)
returns void language plpgsql as $$
declare
  share bigint := round((amount - business_parts - tech_parts) * percent / 100.0) + tech_parts;
begin
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, tech_id, status,
                         amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                         business_share_cents, closed_at, closed_by)
  values (pg_temp.id(job), pg_temp.id(b), pg_temp.id(b || 'carla'), pg_temp.id(b || kind), '1 Main St',
          pg_temp.id(tech), '2026-01-01 12:00Z', pg_temp.id(tech), 'done', amount, 'cash', 'tech', percent, share,
          amount - share, closed, pg_temp.id(tech));
  insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
    select pg_temp.id(b), pg_temp.id(job), line, 'Lock', 1, cost, payer
      from (values (1, business_parts, 'business'), (2, tech_parts, 'tech')) p(line, cost, payer)
     where cost > 0;
end
$$;
create function pg_temp.cancel(job text, b text, tech text, closed timestamptz) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, tech_id, status,
                         cancel_reason, closed_at, closed_by)
  values (pg_temp.id(job), pg_temp.id(b), pg_temp.id(b || 'carla'), pg_temp.id(b || 'rekey'), '1 Main St',
          pg_temp.id(tech), '2026-01-01 12:00Z', pg_temp.id(tech), 'canceled', 'Carla hung up on us', closed,
          pg_temp.id(tech))
$$;
create function pg_temp.open(job text, b text, tech text, job_status text, starts timestamptz, price integer,
                             kind text default 'rekey', percent integer default null)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, tech_id, status,
                         scheduled_at, quoted_price_cents, job_percent)
  values (pg_temp.id(job), pg_temp.id(b), pg_temp.id(b || 'carla'), pg_temp.id(b || kind), '1 Main St',
          pg_temp.id('olive'), '2026-01-01 12:00Z', pg_temp.id(tech), job_status, starts, price, percent)
$$;

-- Ann in a. December: 6 done, 1 canceled, on 5 days, 29500 earned:
--   Sat 5: 7175 (the business paid the parts) and 7175 (she did). Thu 10: -350. Sat 12: $0.
--   Tue 15: 12000, corrected from 7000. Sun 20 at 11:30 PM (Monday in UTC): 3500. Wed 16 is deleted.
select pg_temp.done('d1', 'a', 'ann', '2026-12-05 16:00Z', 26000, 35, 'rekey', 5500);
select pg_temp.done('d2', 'a', 'ann', '2026-12-05 18:00Z', 26000, 35, 'rekey', 0, 5500);
select pg_temp.done('d3', 'a', 'ann', '2026-12-10 16:00Z', 4000, 35, 'safe', 5000);
select pg_temp.done('d4', 'a', 'ann', '2026-12-12 16:00Z', 0, 35, 'old');
select pg_temp.done('d5', 'a', 'ann', '2026-12-15 16:00Z', 20000, 35, 'safe');
select platform.open_mark('jobs.correcting', pg_temp.id('d5'));
update jobs.jobs set amount_cents = 30000, tech_percent = 40, tech_share_cents = 12000, business_share_cents = 18000
 where id = pg_temp.id('d5');
select platform.close_mark('jobs.correcting');
select pg_temp.done('d6', 'a', 'ann', '2026-12-21 04:30Z', 10000, 35);
select pg_temp.done('d7', 'a', 'ann', '2026-12-16 16:00Z', 99900, 35);
update jobs.jobs set deleted_at = now() where id = pg_temp.id('d7');
select pg_temp.cancel('x1', 'a', 'ann', '2026-12-17 16:00Z');
-- November: 7000 on the 24th, 3500 on the 30th at 11:30 PM (December in UTC). October: one canceled.
-- September and August: nothing. July: 3500.
select pg_temp.done('n1', 'a', 'ann', '2026-11-24 16:00Z', 20000, 35);
select pg_temp.done('n2', 'a', 'ann', '2026-12-01 04:30Z', 10000, 35);
select pg_temp.cancel('x2', 'a', 'ann', '2026-10-08 16:00Z');
select pg_temp.done('j1', 'a', 'ann', '2026-07-10 16:00Z', 10000, 35);
-- The others of a.
select pg_temp.done('o1', 'a', 'olive', '2026-07-10 17:00Z', 8000, 40);
select pg_temp.done('p1', 'a', 'dan', '2026-12-11 16:00Z', 50000, 40);
-- Dan when the clock changes: Saturday October 31 at 11:30 PM, Sunday November 1 at 12:30 AM and
-- at 11:30 PM (by then an hour later in UTC); Sunday March 8 at 11:30 PM.
select pg_temp.done('p2', 'a', 'dan', '2026-11-01 03:30Z', 1000, 40);
select pg_temp.done('p3', 'a', 'dan', '2026-11-01 04:30Z', 2000, 40);
select pg_temp.done('p4', 'a', 'dan', '2026-11-02 04:30Z', 3000, 40);
select pg_temp.done('p5', 'a', 'dan', '2026-03-09 03:30Z', 4000, 40);
-- Dan over the new year.
select pg_temp.done('p6', 'a', 'dan', '2026-12-30 16:00Z', 5000, 40);
select pg_temp.done('p7', 'a', 'dan', '2027-01-02 16:00Z', 6000, 40);

-- Booked for Ann: the 28th, the 29th (a type with its own percent), the 22nd (its own percent),
-- the 30th with no price. Not hers or not now: January 1 at 12:30 AM, deleted, offered to her,
-- Dan's, and nobody's.
select pg_temp.open('k1', 'a', 'ann', 'accepted', '2026-12-28 15:00Z', 20000);
select pg_temp.open('k2', 'a', 'ann', 'accepted', '2026-12-29 15:00Z', 10000, 'safe');
select pg_temp.open('k3', 'a', 'ann', 'on_the_way', '2026-12-22 15:00Z', 5000, 'safe', 60);
select pg_temp.open('k4', 'a', 'ann', 'accepted', '2026-12-30 15:00Z', null);
select pg_temp.open('k5', 'a', 'ann', 'accepted', '2027-01-01 05:30Z', 30000);
select pg_temp.open('k6', 'a', 'ann', 'accepted', '2026-12-27 15:00Z', 40000);
update jobs.jobs set deleted_at = now() where id = pg_temp.id('k6');
select pg_temp.open('k7', 'a', null, 'offered', '2026-12-26 15:00Z', 50000);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by)
  values (pg_temp.id('a'), pg_temp.id('k7'), pg_temp.id('ann'), pg_temp.id('olive'));
select pg_temp.open('k8', 'a', 'dan', 'accepted', '2026-12-26 15:00Z', 60000);
select pg_temp.open('k9', 'a', null, 'new', '2026-12-26 15:00Z', 70000);

-- Ann at b, the same days: $777 done, one canceled, $444 booked.
select pg_temp.done('b1', 'b', 'ann', '2026-12-15 17:00Z', 77700, 50, 'safe');
select pg_temp.cancel('b2', 'b', 'ann', '2026-12-15 18:00Z');
select pg_temp.open('b3', 'b', 'ann', 'accepted', '2026-12-28 15:00Z', 44400);
-- Nia: 2 at n, 40 at b. Otto: 50 at n.
select pg_temp.done('i' || n, 'n', 'nia', '2026-12-01 16:00Z'::timestamptz + n * interval '1 day', 1000, 40)
  from generate_series(1, 2) n;
select pg_temp.done('ib' || n, 'b', 'nia', '2026-12-01 16:00Z'::timestamptz + n * interval '1 hour', 1000, 40)
  from generate_series(1, 40) n;
select pg_temp.done('ot' || n, 'n', 'otto', '2026-12-01 16:00Z'::timestamptz + n * interval '1 hour', 1000, 40)
  from generate_series(1, 50) n;

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- null or 'missing' for a missing function: so each line below fails alone in the red step.
create function pg_temp.month_of(tech text, month text, today date default '2026-12-22', b text default 'a')
returns jsonb language plpgsql as $$
begin
  return analytics.own_month_on(pg_temp.id(month_of.b), pg_temp.id(month_of.tech), month_of.month, month_of.today);
exception when undefined_function then return null;
end
$$;
create function pg_temp.week_of(tech text, day date, today date default '2026-12-22', b text default 'a')
returns jsonb language plpgsql as $$
begin
  return analytics.own_week_on(pg_temp.id(week_of.b), pg_temp.id(week_of.tech), week_of.day, week_of.today);
exception when undefined_function then return null;
end
$$;
create function pg_temp.ask_month(b text, month text) returns jsonb language plpgsql as $$
begin
  return analytics.own_month(pg_temp.id(ask_month.b), ask_month.month);
exception
  when undefined_function then return jsonb_build_object('error', 'missing');
  when others then return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.ask_week(b text, day date) returns jsonb language plpgsql as $$
begin
  return analytics.own_week(pg_temp.id(ask_week.b), ask_week.day);
exception
  when undefined_function then return jsonb_build_object('error', 'missing');
  when others then return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.closed_by(tech text) returns setof jsonb language plpgsql as $$
begin
  return query select jsonb_build_array(c.id, c.status, c.closed_at, c.job_type_id, c.amount_cents, c.parts_cents,
                                        c.earnings_cents)
                 from jobs.closed_by_tech_in(pg_temp.id('a'), pg_temp.id(closed_by.tech), '-infinity', 'infinity') c;
exception when undefined_function then return;
end
$$;
-- Rows of a list as [the values of these keys], in the order of the first one.
create function pg_temp.vals(list jsonb, variadic keys text[]) returns jsonb language sql as $$
  select coalesce(jsonb_agg(v order by v), '[]')
    from (select (select jsonb_agg(x -> k order by n) from unnest(vals.keys) with ordinality u(k, n)) as v
            from jsonb_array_elements(vals.list) x) rows
   where vals.list is not null
$$;
create function pg_temp.total(list jsonb, key text) returns bigint language sql as $$
  select sum((x ->> total.key)::bigint)::bigint from jsonb_array_elements(total.list) x
$$;
create function pg_temp.line(list jsonb, key text, value text) returns jsonb language sql as $$
  select x from jsonb_array_elements(line.list) x where x ->> line.key = line.value
$$;
create function pg_temp.runs(role text, fn text) returns boolean language sql as $$
  select has_function_privilege(runs.role, to_regprocedure(runs.fn), 'execute')
$$;

create temp table read as
  select pg_temp.month_of('ann', '2026-12') as december, pg_temp.month_of('ann', '2026-11') as november,
         pg_temp.week_of('ann', '2026-12-15') as week, pg_temp.week_of('ann', '2026-12-05') as first_week;
grant select on read to jovi_api;

-- Money (cents).
select is((select pg_temp.vals(december -> 'days', 'day', 'earnings_cents', 'jobs_done', 'jobs_canceled') from read),
  '[[5, 14350, 2, 0], [10, -350, 1, 0], [12, 0, 1, 0], [15, 12000, 1, 0], [17, 0, 0, 1], [20, 3500, 1, 0]]'::jsonb,
  'given a tech, then every number comes only from their own done jobs in that business; a day with parts that cost more is below 0, a job of 0 dollars counts, a canceled or deleted one earns nothing');
select is((select array[pg_temp.total(december -> 'days', 'earnings_cents'), pg_temp.total(december -> 'days', 'jobs_done'),
                        pg_temp.total(december -> 'days', 'jobs_canceled')] from read),
  array[29500, 6, 1]::bigint[],
  'given a month, then its days add up to the month''s earnings and jobs, to the cent');
select is((select pg_temp.line(first_week -> 'jobs', 'job_id', pg_temp.id('d1')::text)
                    - array['closed_at', 'job_id'] from read),
  '{"day": "2026-12-05", "job_type_name": "Type rekey", "amount_cents": 26000, "parts_cents": 5500,
    "tech_percent": 35, "earnings_cents": 7175}'::jsonb,
  'given a job of $260 with $55 parts the business paid at 35%, then its line says 26000, 5500, 35 and earned 7175');
select is((select pg_temp.vals(jsonb_build_array(pg_temp.line(first_week -> 'jobs', 'job_id', pg_temp.id('d2')::text)),
                               'amount_cents', 'parts_cents', 'tech_percent', 'earnings_cents') from read),
  '[[26000, 5500, 35, 7175]]'::jsonb,
  'given the same job with the parts paid by the tech, then earned is still 7175: the parts paid back are not pay');
select is(pg_temp.vals(pg_temp.week_of('ann', '2026-12-10') -> 'jobs', 'day', 'amount_cents', 'parts_cents', 'earnings_cents'),
  '[["2026-12-10", 4000, 5000, -350], ["2026-12-12", 0, 0, 0]]'::jsonb,
  'given parts that cost more than the job, then earned is below 0 and the week counts it; a job of 0 dollars counts as a job done');
select is((select pg_temp.vals(week -> 'jobs', 'day', 'amount_cents', 'tech_percent', 'earnings_cents') from read),
  '[["2026-12-15", 30000, 40, 12000], ["2026-12-20", 10000, 35, 3500]]'::jsonb,
  'given a corrected amount or percent, then the job and its week use the corrected one; a canceled or deleted job is in no week');
select set_eq($$select * from pg_temp.closed_by('ann') union all select * from pg_temp.closed_by('dan')$$,
  $$select jsonb_build_array(c.id, c.status, c.closed_at, c.job_type_id, c.amount_cents,
                             c.parts_business_cents + c.parts_tech_cents, c.tech_share_cents - c.parts_tech_cents)
      from jobs.closed_rows_in(pg_temp.id('a'), '-infinity', 'infinity') c
     where c.tech_id in (pg_temp.id('ann'), pg_temp.id('dan'))$$,
  'given a tech''s closed jobs, then `jobs.closed_by_tech_in` has the same rows and money as `jobs.closed_rows_in`');

-- Days and the time zone.
select is((select jsonb_build_array(december -> 'month', december -> 'time_zone', december -> 'is_running',
                                    december -> 'through_day', november -> 'is_running', november -> 'through_day') from read),
  '["2026-12", "America/New_York", true, 22, false, 30]'::jsonb,
  'given December 22, then the month is running through day 22; a finished month goes through its last day');
select ok((select pg_temp.line(december -> 'days', 'day', '20') is not null
                  and pg_temp.line(december -> 'days', 'day', '21') is null
                  and pg_temp.line(week -> 'jobs', 'job_id', pg_temp.id('d6')::text) ->> 'day' = '2026-12-20' from read)
          and pg_temp.week_of('ann', '2026-12-21') -> 'jobs' = '[]'::jsonb,
  'given a job closed at 11:30 PM on Sunday in the business time zone (Monday in UTC), then it is in Sunday''s day, week and month');
select is((select pg_temp.vals(november -> 'days', 'day', 'earnings_cents') from read),
  '[[24, 7000], [30, 3500]]'::jsonb,
  'given a job closed at 11:30 PM on the last day of the month there, then it is in that month');
select is(jsonb_build_array(pg_temp.vals(pg_temp.week_of('dan', '2026-11-01') -> 'jobs', 'day', 'amount_cents'),
                            pg_temp.vals(pg_temp.week_of('dan', '2026-03-02') -> 'jobs', 'day', 'amount_cents'),
                            pg_temp.vals(pg_temp.month_of('dan', '2026-11') -> 'days', 'day', 'jobs_done')),
  '[[["2026-10-31", 1000], ["2026-11-01", 2000], ["2026-11-01", 3000]], [["2026-03-08", 4000]], [[1, 2]]]'::jsonb,
  'given a week when the clock changes, then each job is still on its day there');

-- Week.
select is((select array[pg_temp.total(week -> 'jobs', 'earnings_cents'), pg_temp.total(first_week -> 'jobs', 'earnings_cents'),
                        pg_temp.total(week -> 'before_days', 'earnings_cents')] from read),
  array[15500, 17850, -350]::bigint[],
  'given a week, then its jobs add up to the week, to the cent');
select is((select jsonb_agg(distinct pg_temp.week_of('ann', d::date) - array['jobs', 'before_days'])
             from generate_series('2026-12-14'::date, '2026-12-20'::date, interval '1 day') d),
  '[{"time_zone": "America/New_York", "from": "2026-12-14", "to": "2026-12-20", "is_running": false,
     "through": "2026-12-20"}]'::jsonb,
  'given any day from Monday December 14 to Sunday December 20, then the answer is the week December 14 to 20');
select is(jsonb_build_array(pg_temp.week_of('ann', '2026-12-27') - array['jobs', 'before_days', 'time_zone'],
                            pg_temp.week_of('ann', '2026-12-14', '2026-12-20') - array['jobs', 'before_days', 'time_zone']),
  '[{"from": "2026-12-21", "to": "2026-12-27", "is_running": true, "through": "2026-12-22"},
    {"from": "2026-12-14", "to": "2026-12-20", "is_running": true, "through": "2026-12-20"}]'::jsonb,
  'given a week that is still running, then it goes through today, also on its Sunday');
select is(pg_temp.vals(pg_temp.week_of('dan', '2027-01-01', '2027-01-05') -> 'jobs', 'day', 'earnings_cents'),
  '[["2026-12-30", 2000], ["2027-01-02", 2400]]'::jsonb,
  'given a week from December 28 to January 3, then it has the jobs of both months and both years');
select is(pg_temp.vals(pg_temp.week_of('ann', '2026-12-22') -> 'before_days', 'day', 'earnings_cents', 'jobs_done'),
  '[["2026-12-15", 12000, 1], ["2026-12-20", 3500, 1]]'::jsonb,
  'given a running week, then the days before hold the whole week before');
select is(pg_temp.week_of('ann', '2026-10-15') -> 'before_days', '[]'::jsonb,
  'given a week before with no done job in it, then its days are empty, also with a canceled one');

-- Month before, expected and months.
select is((select pg_temp.vals(december -> 'before_days', 'day', 'earnings_cents', 'jobs_done', 'jobs_canceled') from read),
  '[[24, 7000, 1, 0], [30, 3500, 1, 0]]'::jsonb,
  'given December 22, then the days before hold the whole month before');
select is(jsonb_build_array(pg_temp.month_of('ann', '2026-09') -> 'before_days',
                            pg_temp.vals((select november from read) -> 'before_days', 'day', 'jobs_done', 'jobs_canceled')),
  '[[], [[8, 0, 1]]]'::jsonb,
  'given a month before with no job of theirs done or canceled, then its days are empty; one with only a canceled job has that day');
select is((select pg_temp.vals(december -> 'booked', 'day', 'quoted_price_cents', 'job_percent', 'job_type_percent',
                               'tech_percent') from read),
  '[[22, 5000, 60, 50, 35], [28, 20000, null, null, 35], [29, 10000, null, 50, 35], [30, null, null, null, 35]]'::jsonb,
  'given a job offered to the tech and not taken, or booked for another tech, then it is not in expected; theirs come with their price and percents');
select is(pg_temp.month_of('ann', '2026-12', '2027-01-02') -> 'booked', '[]'::jsonb,
  'given a finished month, then there is no booked job, so no expected number');
select is((select december -> 'months' from read),
  '[{"month": "2026-07", "earnings_cents": 3500, "jobs_done": 1, "jobs_canceled": 0, "days_worked": 1},
    {"month": "2026-08", "earnings_cents": 0, "jobs_done": 0, "jobs_canceled": 0, "days_worked": 0},
    {"month": "2026-09", "earnings_cents": 0, "jobs_done": 0, "jobs_canceled": 0, "days_worked": 0},
    {"month": "2026-10", "earnings_cents": 0, "jobs_done": 0, "jobs_canceled": 1, "days_worked": 0},
    {"month": "2026-11", "earnings_cents": 10500, "jobs_done": 2, "jobs_canceled": 0, "days_worked": 2},
    {"month": "2026-12", "earnings_cents": 29500, "jobs_done": 6, "jobs_canceled": 1, "days_worked": 5}]'::jsonb,
  'given the 6 months, then they come oldest first, the last equals the month''s days, and an empty month has zeros');
select is(jsonb_build_array((select december -> 'tech_percent' from read), (select december -> 'business_percent' from read),
                            pg_temp.month_of('dan', '2026-12') -> 'tech_percent'),
  '[35, 40, null]'::jsonb,
  'given a tech with no percent of their own, then theirs is null next to the business default');

-- Naming the best.
select is((select pg_temp.vals(december -> 'job_types', 'name', 'job_type_id', 'key', 'jobs_done', 'earnings_cents') from read),
  jsonb_build_array(jsonb_build_array('Type rekey', pg_temp.id('arekey'), 'rekey', 4, 17850),
                    jsonb_build_array('Type safe', pg_temp.id('asafe'), 'safe', 2, 11650)),
  'given a renamed job type, then its old and new versions are one row, and its `key` is the same as before');
select is((select pg_temp.line(pg_temp.month_of('ann', '2026-12', b => 'b') -> 'job_types', 'key', 'safe') ->> 'job_type_id'),
  pg_temp.id('bsafe')::text,
  'given the same trade pack type in two businesses, then both answers have the same `key` for it');

-- First jobs: Ann has 9 at a, then 10.
select ok((select december -> 'jobs_ever' = '9'::jsonb and jsonb_array_length(december -> 'first_jobs') = 9
                  and november -> 'first_jobs' = december -> 'first_jobs'
                  and pg_temp.total(december -> 'first_jobs', 'earnings_cents') = 43500
                  and pg_temp.line(december -> 'first_jobs', 'job_id', pg_temp.id('d4')::text) ->> 'job_type_name'
                        = 'Type rekey' from read),
  'given a tech with 9 done jobs in the business, ever, then `first_jobs` has those 9, whatever the month');
select pg_temp.done('late', 'a', 'ann', '2026-02-10 16:00Z', 1000, 35);
select is(jsonb_build_array(pg_temp.month_of('ann', '2026-12') -> 'jobs_ever', pg_temp.month_of('ann', '2026-12') -> 'first_jobs'),
  '[10, []]'::jsonb,
  'given a tech with 10, then `first_jobs` is empty');
select is(jsonb_build_array(pg_temp.month_of('nia', '2026-12', b => 'n') -> 'jobs_ever',
                            pg_temp.vals(pg_temp.month_of('nia', '2026-12', b => 'n') -> 'first_jobs', 'job_id')),
  jsonb_build_array(2, (select jsonb_agg(jsonb_build_array(i) order by to_jsonb(i))
                          from unnest(array[pg_temp.id('i1'), pg_temp.id('i2')]) i)),
  'given a new tech with 2 done jobs here and 40 in another business, next to a tech with 50 here, then `first_jobs` has the 2');
select is(pg_temp.month_of('zed', '2026-12') - array['months', 'time_zone', 'month', 'is_running', 'through_day',
                                                     'business_percent', 'tech_percent'],
  '{"jobs_ever": 0, "tech_owns": false, "tech_shares_tax": false, "first_jobs": [], "days": [], "before_days": [], "booked": [], "job_types": []}'::jsonb,
  'given no done job ever, then `first_jobs` and every list are empty');

-- Permissions and privacy.
select ok((select december::text || week::text !~ '(77700|38850|44400)' and position(pg_temp.id('b')::text in december::text) = 0
                  and position(pg_temp.id('bsafe')::text in december::text) = 0 from read)
          and pg_temp.total(pg_temp.month_of('ann', '2026-12', b => 'b') -> 'days', 'earnings_cents') = 38850
          and pg_temp.vals(pg_temp.month_of('ann', '2026-12', b => 'b') -> 'booked', 'quoted_price_cents') = '[[44400]]'::jsonb
          and pg_temp.vals(pg_temp.week_of('ann', '2026-12-15', b => 'b') -> 'jobs', 'earnings_cents') = '[[38850]]'::jsonb,
  'given a tech of two businesses, when they ask for one, then no job, money or sign of the other is in the answer');
select ok((select concat(december, week, first_week) !~* '(carla|main st|hung up|\+1555|name of)'
                  and position(pg_temp.id('dan')::text in december::text) = 0 and december is not null from read),
  'given an answer, then it has no customer name, phone, address, cancel text or other tech');
select ok(coalesce(pg_temp.runs('jovi_api', 'analytics.own_month(uuid,text)')
                   and pg_temp.runs('jovi_api', 'analytics.own_week(uuid,date)'), false)
          and (select bool_and(coalesce(not pg_temp.runs(r, f), false))
                 from unnest(array['authenticated', 'anon', 'service_role']) r,
                      unnest(array['analytics.own_month(uuid,text)', 'analytics.own_week(uuid,date)']) f)
          and (select bool_and(coalesce(not pg_temp.runs(r, f), false))
                 from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r,
                      unnest(array['analytics.own_month_on(uuid,uuid,text,date)', 'analytics.own_week_on(uuid,uuid,date,date)',
                                   'analytics.own_job_lines(uuid,uuid,timestamptz,timestamptz)',
                                   'analytics.may_read_own_pay(uuid)',
                                   'jobs.closed_by_tech_in(uuid,uuid,timestamptz,timestamptz)',
                                   'jobs.latest_job_types(uuid)']) f),
  'given the database, then only `jovi_api` can run `analytics.own_month` and `analytics.own_week`, and no role can run the inner functions');
select ok(count(*) = 6
          and bool_and(p.prosrc !~* '\m(from|join)\s+(jobs|identity|customers|ledger|dispatch|files|messaging)\.\w+\M(?!\s*\()')
          and bool_or(p.prosrc ~ '\mjobs\.closed_by_tech_in\s*\('),
  'given another module''s schema, then analytics functions call its definer functions and read none of its tables')
  from pg_proc p
 where p.pronamespace = 'analytics'::regnamespace
   and p.proname in ('own_month', 'own_week', 'own_month_on', 'own_week_on', 'own_job_lines', 'may_read_own_pay');

-- The doors, on the real day: months and weeks that are long over, and what depends on today.
select pg_temp.as_caller('ann');
select is(
  (select array[(m ->> 'earnings_cents')::bigint, (m ->> 'jobs_done')::bigint, (m ->> 'jobs_canceled')::bigint]
     from (select analytics.month_numbers(pg_temp.id('a'), '2026-12') -> 'current' as m) n),
  (select array[pg_temp.total(december -> 'days', 'earnings_cents'), pg_temp.total(december -> 'days', 'jobs_done'),
                pg_temp.total(december -> 'days', 'jobs_canceled')] from read),
  'given a month, then earnings, jobs done and canceled equal those of `getMonthInsights` for the same tech');
select is(jsonb_build_array(pg_temp.ask_month('a', '2026-07') -> 'outcome',
                            pg_temp.vals(pg_temp.ask_month('a', '2026-07') -> 'days', 'day', 'earnings_cents'),
                            pg_temp.ask_week('a', '2026-07-08') -> 'outcome',
                            pg_temp.vals(pg_temp.ask_week('a', '2026-07-08') -> 'jobs', 'day', 'earnings_cents'),
                            pg_temp.ask_month('a', null) -> 'month', pg_temp.ask_month('a', '2099-01'),
                            pg_temp.ask_month('a', '2026-13')),
  jsonb_build_array('ok', '[[10, 3500]]'::jsonb, 'ok', '[["2026-07-10", 3500]]'::jsonb,
                    to_char(now() at time zone 'America/New_York', 'YYYY-MM'), '{"outcome": "future_month"}'::jsonb,
                    '{"error": "22023"}'::jsonb),
  'given a tech, then their month and week answer, no month is the current one, and a month after it is refused');
-- One of the two zones is always on another day than UTC.
select is((select jsonb_agg(pg_temp.ask_week(z.b, null) - array['jobs', 'before_days', 'outcome', 'is_running'] order by z.b)
             from (values ('east'), ('west')) z(b)),
  (select jsonb_agg(jsonb_build_object('time_zone', z.zone, 'through', z.today,
                                       'from', date_trunc('week', z.today)::date, 'to', date_trunc('week', z.today)::date + 6)
                    order by z.b)
     from (select x.b, x.zone, (now() at time zone x.zone)::date as today
             from (values ('east', 'Pacific/Kiritimati'), ('west', 'Pacific/Niue')) x(b, zone)) z),
  'given no `day`, then the answer is the week of today in the business time zone, also when UTC is already in the next week');
select is((select jsonb_build_array(pg_temp.ask_week('a', monday + 6) -> 'outcome', pg_temp.ask_week('a', monday + 7))
             from (select date_trunc('week', now() at time zone 'America/New_York')::date as monday) w),
  '["ok", {"outcome": "future_week"}]'::jsonb,
  'given a week that starts after today, then it is refused; Sunday of the running week answers');

select pg_temp.as_caller('olive');
select is(jsonb_build_array(pg_temp.vals(pg_temp.ask_month('a', '2026-07') -> 'days', 'day', 'earnings_cents', 'jobs_done'),
                            pg_temp.vals(pg_temp.ask_week('a', '2026-07-10') -> 'jobs', 'earnings_cents')),
  '[[[10, 3200, 1]], [[3200]]]'::jsonb,
  'given an owner who sees all analytics and also does jobs, then the answer has only their own jobs');

-- Dee never had balance.view_own, Ann loses it now, nobody is signed in; Lee was removed, Bob is
-- only in the other business.
create function pg_temp.asked_by(person text) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_caller(asked_by.person);
  return jsonb_build_array(pg_temp.ask_month('a', '2026-07'), pg_temp.ask_week('a', '2026-07-10'));
end
$$;
reset role;
delete from identity.role_permissions
 where role_id = pg_temp.id('atechnician') and permission_key = 'balance.view_own';
select is(jsonb_build_array(pg_temp.asked_by('dee'), pg_temp.asked_by('ann'), pg_temp.asked_by(null), pg_temp.asked_by('lee'), pg_temp.asked_by('bob')),
  '[[{"error": "42501"}, {"error": "42501"}], [{"error": "42501"}, {"error": "42501"}],
    [{"error": "42501"}, {"error": "42501"}],
    [{"outcome": "not_found"}, {"outcome": "not_found"}], [{"outcome": "not_found"}, {"outcome": "not_found"}]]'::jsonb,
  'given a person without `balance.view_own`, or who lost it after the token was issued, then the database refuses (42501); one who is not in the business, or was removed, gets not_found');

reset role;
select * from finish();
rollback;
