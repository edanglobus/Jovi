-- B458 acceptance: the raw sums behind the owner's Insights, of the business or of one tech in it.
-- Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
-- The API calls analytics.owner_insights as jovi_api: {outcome: ok} || the sums, {outcome:
-- not_found} (not a member, or a tech who never was) or {outcome: future_month}; 42501 without
-- analytics.view_all. The sums come from analytics.owner_insights_on, read here as the database
-- owner with today = December 22, 2026. Rows come in any order: the API orders and names them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

create function pg_temp.id(tail text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000458' || tail)::uuid
$$;

-- Olive owns Key Pro (New York, default 40%). Ann (35%) and Dan (no percent) are its techs, Lee
-- (45%) left. Bob owns Bob Locks: Ann works there too, Erin only there. Mia lost view_all.
-- Olive also owns Olive Safes, where Ann works too.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555458' || n, now()
    from (values ('a00', '0100'), ('a01', '0101'), ('a03', '0103'), ('a04', '0104'), ('a05', '0105'),
                 ('b00', '0200'), ('b01', '0201')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555458' || n, name
    from (values ('a00', '0100', 'Olive'), ('a01', '0101', 'Ann'), ('a03', '0103', 'Dan'),
                 ('a04', '0104', 'Lee'), ('a05', '0105', 'Mia'), ('b00', '0200', 'Bob'),
                 ('b01', '0201', 'Erin')) x(p, n, name);
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('a0a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('b0b'), 'Bob Locks', 'America/New_York', 40),
  (pg_temp.id('c0c'), 'Olive Safes', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('a0a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('a0a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('b0b'), 'owner', 'Owner'),
  (pg_temp.id('be0'), pg_temp.id('b0b'), 'technician', 'Technician'),
  (pg_temp.id('cd0'), pg_temp.id('c0c'), 'owner', 'Owner'),
  (pg_temp.id('ce0'), pg_temp.id('c0c'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(r), key
    from identity.permissions, (values ('a0a', 'ad0'), ('b0b', 'bd0'), ('c0c', 'cd0')) x(b, r)
  union all
  select pg_temp.id(b), pg_temp.id(r), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k,
         (values ('a0a', 'ae0'), ('b0b', 'be0'), ('c0c', 'ce0')) x(b, r);
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  (pg_temp.id('a0a'), pg_temp.id('a00'), pg_temp.id('ad0'), null, true),
  (pg_temp.id('a0a'), pg_temp.id('a01'), pg_temp.id('ae0'), 35, true),
  (pg_temp.id('a0a'), pg_temp.id('a03'), pg_temp.id('ae0'), null, true),
  (pg_temp.id('a0a'), pg_temp.id('a04'), pg_temp.id('ae0'), 45, true),
  (pg_temp.id('a0a'), pg_temp.id('a05'), pg_temp.id('ae0'), null, true),
  (pg_temp.id('b0b'), pg_temp.id('b00'), pg_temp.id('bd0'), null, true),
  (pg_temp.id('b0b'), pg_temp.id('a01'), pg_temp.id('be0'), 50, true),
  (pg_temp.id('b0b'), pg_temp.id('b01'), pg_temp.id('be0'), null, true),
  (pg_temp.id('c0c'), pg_temp.id('a00'), pg_temp.id('cd0'), null, true),
  (pg_temp.id('c0c'), pg_temp.id('a01'), pg_temp.id('ce0'), 55, true);
-- e10 "Old lockout" was renamed: e01 "Lockout" replaced it.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, tech_percent) values
  (pg_temp.id('e01'), pg_temp.id('a0a'), 'lockout', 'Lockout', 'car', 30, null),
  (pg_temp.id('e02'), pg_temp.id('a0a'), 'rekey', 'Rekey', 'key', 60, 50),
  (pg_temp.id('e08'), pg_temp.id('c0c'), 'lockout', 'Lockout', 'car', 30, null),
  (pg_temp.id('e09'), pg_temp.id('b0b'), 'lockout', 'Lockout', 'car', 30, null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at, replaced_by) values
  (pg_temp.id('e10'), pg_temp.id('a0a'), 'lockout', 'Old lockout', 'car', 30, now(), pg_temp.id('e01'));
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('a0a'), '+15554589001', 'Carla', '1 Main St', 9),
  (pg_temp.id('f08'), pg_temp.id('c0c'), '+15554589008', 'Carla', '1 Main St', 1),
  (pg_temp.id('f09'), pg_temp.id('b0b'), '+15554589009', 'Carla', '1 Main St', 1);

-- Fixture helpers, as the database owner. A done job walks the legal order first.
create function pg_temp.new_job(job text, job_type text, starts timestamptz, price integer default null,
                                source text default null, business text default 'a0a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, quoted_price_cents, lead_source)
  select pg_temp.id(new_job.job), pg_temp.id(new_job.business),
         pg_temp.id(case new_job.business when 'a0a' then 'f01' when 'c0c' then 'f08' else 'f09' end),
         pg_temp.id(new_job.job_type), '1 Main St, Austin, TX 78701',
         pg_temp.id(case new_job.business when 'b0b' then 'b00' else 'a00' end),
         '2026-06-01 12:00Z', new_job.starts, new_job.price, new_job.source
$$;
create function pg_temp.done(job text, tech text, amount bigint, tech_share bigint, closed timestamptz,
                             method text default 'cash', paid_to text default 'tech')
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where id = pg_temp.id(done.job);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done.job);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done.job);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = done.method,
         paid_to = done.paid_to, tech_percent = 40, tech_share_cents = done.tech_share,
         business_share_cents = done.amount - done.tech_share, closed_at = done.closed,
         closed_by = pg_temp.id(done.tech)
   where id = pg_temp.id(done.job);
end
$$;
create function pg_temp.cancel(job text, tech text, reason text, closed timestamptz)
returns void language plpgsql as $$
begin
  if cancel.tech is not null then
    update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(cancel.tech) where id = pg_temp.id(cancel.job);
  end if;
  update jobs.jobs set status = 'canceled', cancel_reason = cancel.reason, closed_at = cancel.closed,
         closed_by = pg_temp.id('a00')
   where id = pg_temp.id(cancel.job);
end
$$;
create function pg_temp.part(job text, line integer, cost bigint, payer text) returns void language sql as $$
  insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  values (pg_temp.id('a0a'), pg_temp.id(part.job), part.line, 'Lock', 1, part.cost, part.payer)
$$;

-- Key Pro, done (New York is UTC-5 from November 1). Kept / techs' pay / parts:
--   d01 Ann Lockout $200, $20 parts by her and $30 by the business: 9750 / 5250 / 5000.
--       Dec 5, started Friday Dec 4 at 11 PM. Cash to tech, Austin, google
--   d02 Dan Rekey $80 corrected to $100: 5000 / 5000 / 0. Dec 10, no scheduled time, created
--       Wednesday Dec 9 at 10 AM. Card to business, no area, no lead source
--   d03 Ann Old lockout $0. Dec 12, started Friday Nov 27 at 5 PM. ZIP 78701, google
--   d04 Dan Lockout $40, $50 parts by the business: -600 / -400 / 5000. Dec 20, started Friday
--       Dec 18 at 6 PM. Check to business, Austin, yelp
--   n01 Ann Lockout $100: 6500 / 3500. Sunday Nov 22 at 11 PM (Nov 23 in UTC), started 10 PM
--   n02 Dan Rekey $60: 3000 / 3000. Nov 25, started Wednesday at 10 AM
--   o01 Dan Lockout $50: 3000 / 2000. Oct 15, started Wednesday Oct 14 at 10:30 AM
--   s01 Dan Lockout $30: 1800 / 1200. Sep 15
--   g01 Lee Lockout $70: 4200 / 2800. Aug 10
--   December: charged 34000, kept 14150, techs' pay 9850, parts 10000, 4 done, 5 canceled.
select pg_temp.new_job('d01', 'e01', '2026-12-05 04:00Z', null, 'google');
select pg_temp.new_job('d02', 'e02', null);
update jobs.jobs set created_at = '2026-12-09 15:00Z' where id = pg_temp.id('d02');
select pg_temp.new_job('d03', 'e10', '2026-11-27 22:00Z', null, 'google');
select pg_temp.new_job('d04', 'e01', '2026-12-18 23:00Z', null, 'yelp');
select pg_temp.new_job('d05', 'e01', '2026-12-11 15:00Z');
select pg_temp.new_job('c01', 'e01', '2026-11-23 03:00Z');
select pg_temp.new_job('c02', 'e02', '2026-11-25 15:00Z');
select pg_temp.new_job('c03', 'e01', '2026-10-14 14:30Z');
select pg_temp.new_job('c04', 'e01', '2026-09-15 14:30Z');
select pg_temp.new_job('c05', 'e01', '2026-08-10 14:30Z');
select pg_temp.done('d01', 'a01', 20000, 7250, '2026-12-05 16:00Z');
select pg_temp.done('d02', 'a03', 8000, 4000, '2026-12-10 16:00Z', 'card', 'business');
select pg_temp.done('d03', 'a01', 0, 0, '2026-12-12 16:00Z');
select pg_temp.done('d04', 'a03', 4000, -400, '2026-12-20 16:00Z', 'check', 'business');
select pg_temp.done('d05', 'a01', 99900, 39960, '2026-12-11 16:00Z');
select pg_temp.done('c01', 'a01', 10000, 3500, '2026-11-23 04:00Z');
select pg_temp.done('c02', 'a03', 6000, 3000, '2026-11-25 16:00Z');
select pg_temp.done('c03', 'a03', 5000, 2000, '2026-10-15 16:00Z');
select pg_temp.done('c04', 'a03', 3000, 1200, '2026-09-15 16:00Z');
select pg_temp.done('c05', 'a04', 7000, 2800, '2026-08-10 16:00Z');
select pg_temp.part('d01', 1, 2000, 'tech');
select pg_temp.part('d01', 2, 3000, 'business');
select pg_temp.part('d04', 1, 5000, 'business');
-- The correction updates the job in place (like jobs.correct_amount). d05 is deleted.
select platform.open_mark('jobs.correcting', pg_temp.id('d02'));
update jobs.jobs set amount_cents = 10000, tech_share_cents = 5000, business_share_cents = 5000
 where id = pg_temp.id('d02');
select platform.close_mark('jobs.correcting');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('d05');
insert into jobs.job_places (job_id, business_id, city, postal_code, lat, lng) values
  (pg_temp.id('d01'), pg_temp.id('a0a'), 'Austin', '78701', 30.2672, -97.7431),
  (pg_temp.id('d03'), pg_temp.id('a0a'), null, '78701', 30.2672, -97.7431),
  (pg_temp.id('d04'), pg_temp.id('a0a'), 'Austin', '78702', 30.2672, -97.7431);

-- Canceled in December: x01 by mistake (Ann), x02 someone else $150, x03 price too high with a
-- note and no price (Dan), x04 typed text $90, x05 text erased $10 (Dan).
select pg_temp.new_job(j, 'e01', '2026-12-08 15:00Z', p)
  from (values ('ca1', 5000), ('ca2', 15000), ('ca3', null), ('ca4', 9000), ('ca5', 1000)) x(j, p);
select pg_temp.cancel('ca1', 'a01', 'Made by mistake', '2026-12-06 16:00Z');
select pg_temp.cancel('ca2', null, 'Customer found someone else', '2026-12-07 16:00Z');
select pg_temp.cancel('ca3', 'a03', 'Price too high: too far', '2026-12-08 16:00Z');
select pg_temp.cancel('ca4', null, 'Carla hung up on us', '2026-12-09 16:00Z');
select pg_temp.cancel('ca5', 'a03', null, '2026-12-09 17:00Z');

-- Booked: b1 Ann $200 on the 28th; b2 no tech, Rekey $100 on the 29th; b3 Dan, no price, on the
-- 30th; b4 Ann $50 on the 20th (late), job percent 60; b5 $300 on January 1 at 00:30; b6 deleted.
select pg_temp.new_job('eb1', 'e01', '2026-12-28 15:00Z', 20000);
select pg_temp.new_job('eb2', 'e02', '2026-12-29 15:00Z', 10000);
select pg_temp.new_job('eb3', 'e01', '2026-12-30 15:00Z');
select pg_temp.new_job('eb4', 'e01', '2026-12-20 15:00Z', 5000);
select pg_temp.new_job('eb5', 'e01', '2027-01-01 05:30Z', 30000);
select pg_temp.new_job('eb6', 'e01', '2026-12-27 15:00Z', 40000);
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01')
 where id in (pg_temp.id('eb1'), pg_temp.id('eb4'), pg_temp.id('eb5'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a03') where id = pg_temp.id('eb3');
update jobs.jobs set job_percent = 60 where id = pg_temp.id('eb4');
update jobs.jobs set deleted_at = now() where id = pg_temp.id('eb6');

-- Ann at Bob Locks: $777 on Dec 15.
select pg_temp.new_job('bb1', 'e09', '2026-12-15 15:00Z', null, null, 'b0b');
select pg_temp.done('bb1', 'a01', 77700, 38850, '2026-12-15 16:00Z');
-- Olive Safes: Ann did $123 on Aug 12 (kept 6800), one canceled the same day, $444 booked on Dec 28.
select pg_temp.new_job('cc1', 'e08', '2026-08-12 15:00Z', null, null, 'c0c');
select pg_temp.new_job('cc2', 'e08', '2026-08-12 15:00Z', 6600, null, 'c0c');
select pg_temp.new_job('cc3', 'e08', '2026-12-28 15:00Z', 44400, null, 'c0c');
select pg_temp.done('cc1', 'a01', 12300, 5500, '2026-08-12 16:00Z');
select pg_temp.cancel('cc2', 'a01', 'Price too high', '2026-08-12 17:00Z');
-- Lee left Key Pro.
update identity.memberships set active = false, deleted_at = now()
 where business_id = pg_temp.id('a0a') and user_id = pg_temp.id('a04');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- plpgsql, and null for a missing function: so each line below fails alone in the red step.
create function pg_temp.kp(month text, tech text default null, today date default '2026-12-22',
                           business text default 'a0a')
returns jsonb language plpgsql as $$
begin
  return analytics.owner_insights_on(pg_temp.id(kp.business), kp.month, pg_temp.id(kp.tech), kp.today);
exception when undefined_function then
  return null;
end
$$;
create function pg_temp.asked(business text, month text, tech text default null)
returns jsonb language plpgsql as $$
begin
  return analytics.owner_insights(pg_temp.id(asked.business), asked.month, pg_temp.id(asked.tech));
exception
  when undefined_function then return jsonb_build_object('error', 'missing');
  when others then return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.kind_of(reason text) returns text language plpgsql as $$
begin
  return jobs.cancel_kind(kind_of.reason);
exception when undefined_function then
  return 'missing';
end
$$;
-- The row of a list whose key has this value ('null': the null row).
create function pg_temp.line(list jsonb, key text, value text) returns jsonb language sql as $$
  select x from jsonb_array_elements(line.list) x where coalesce(x ->> line.key, 'null') = line.value
$$;
create function pg_temp.total(list jsonb, key text) returns bigint language sql as $$
  select sum((x ->> total.key)::bigint)::bigint from jsonb_array_elements(total.list) x
$$;
-- [charged, kept, techs' pay, parts, done, canceled] of one row, and of a list added up.
create function pg_temp.nums(x jsonb) returns bigint[] language sql as $$
  select array[(x ->> 'charged_cents')::bigint, (x ->> 'kept_cents')::bigint,
               (x ->> 'tech_pay_cents')::bigint, (x ->> 'parts_cents')::bigint,
               (x ->> 'jobs_done')::bigint, (x ->> 'jobs_canceled')::bigint]
$$;
create function pg_temp.sums(list jsonb) returns bigint[] language sql as $$
  select array[pg_temp.total(list, 'charged_cents'), pg_temp.total(list, 'kept_cents'),
               pg_temp.total(list, 'tech_pay_cents'), pg_temp.total(list, 'parts_cents'),
               pg_temp.total(list, 'jobs_done'), pg_temp.total(list, 'jobs_canceled')]
$$;
-- Missing functions answer null instead of an error (red step).
create function pg_temp.runs(role text, fn text) returns boolean language sql as $$
  select has_function_privilege(runs.role, to_regprocedure(runs.fn), 'execute')
$$;

create temp table read as
  select pg_temp.kp('2026-12') as december, pg_temp.kp('2026-12', 'a01') as ann,
         pg_temp.kp('2026-12', 'a03') as dan, pg_temp.kp('2026-11') as november;
grant select on read to jovi_api;

-- Against the month before.
select is((select jsonb_build_array(december -> 'month', december -> 'time_zone', december -> 'is_running',
                                    december -> 'through_day') from read),
  '["2026-12", "America/New_York", true, 22]'::jsonb,
  'given December 22, when the owner reads December, then the month is running through day 22');
select is((select jsonb_build_array(november -> 'is_running', november -> 'through_day') from read),
  '[false, 30]'::jsonb,
  'given a finished month, then it is not running and goes through its last day');
select is((select pg_temp.nums(pg_temp.line(december -> 'before_days', 'day', '22')) from read),
  array[10000, 6500, 3500, 0, 1, 0]::bigint[],
  'given a job closed at 11 PM on November 22 in the business time zone (November 23 in UTC), then it is in November 1 to 22');
select is((select pg_temp.sums(december -> 'before_days') from read),
  array[16000, 9500, 6500, 0, 2, 0]::bigint[],
  'given a month, then the days before hold the whole month before');
select is(pg_temp.kp('2026-08') -> 'before_days', '[]'::jsonb,
  'given a month before with no job done or canceled, then its days are empty');

-- Money (cents).
select is((select pg_temp.sums(december -> 'days') from read),
  array[34000, 14150, 9850, 10000, 4, 5]::bigint[],
  'given any month, then kept + techs'' pay + parts = charged, to the cent');
select is((select pg_temp.nums(pg_temp.line(december -> 'days', 'day', '5')) from read),
  array[20000, 9750, 5250, 5000, 1, 0]::bigint[],
  'given parts paid by the tech and parts paid by the business on one job, then each comes off the share of who paid');
select is((select pg_temp.nums(pg_temp.line(december -> 'days', 'day', '20')) from read),
  array[4000, -600, -400, 5000, 1, 0]::bigint[],
  'given parts that cost more than the business share, then kept is below 0');
select is((select pg_temp.nums(pg_temp.line(december -> 'days', 'day', '12')) from read),
  array[0, 0, 0, 0, 1, 0]::bigint[],
  'given a job of 0 dollars, then it counts as a job done and adds no money');
select is((select pg_temp.nums(pg_temp.line(december -> 'days', 'day', '10')) from read),
  array[10000, 5000, 5000, 0, 1, 0]::bigint[],
  'given a corrected amount, then the month uses the corrected one');
select is((select (select jsonb_agg(x -> 'month' order by n)
                     from jsonb_array_elements(december -> 'months') with ordinality m(x, n)) from read),
  '["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]'::jsonb,
  'given the 6 months, then they are the asked month and the 5 before, oldest first');
select ok((select pg_temp.nums(december #> '{months,-1}') = pg_temp.sums(december -> 'days')
                  and pg_temp.nums(december #> '{months,0}') = array[0, 0, 0, 0, 0, 0]::bigint[] from read),
  'given the 6 months, then the last one equals the month''s numbers, and an empty month has zeros');
select is((select array[pg_temp.total(december -> 'job_types', 'charged_cents'),
                        pg_temp.total(december -> 'techs', 'charged_cents'),
                        pg_temp.total(december -> 'areas', 'charged_cents'),
                        pg_temp.total(december -> 'payments', 'charged_cents'),
                        pg_temp.total(december -> 'lead_sources', 'charged_cents'),
                        pg_temp.total(december -> 'job_types', 'kept_cents'),
                        pg_temp.total(december -> 'techs', 'kept_cents'),
                        pg_temp.total(december -> 'areas', 'kept_cents')] from read),
  array[34000, 34000, 34000, 34000, 34000, 14150, 14150, 14150]::bigint[],
  'given job types, techs, areas and payments, then each list''s money adds up to the month''s');

-- One tech.
select is((select pg_temp.sums(ann -> 'days') from read), array[20000, 9750, 5250, 5000, 2, 1]::bigint[],
  'given a tech, then the days hold only their jobs');
select is((select array[pg_temp.total(ann -> 'days', 'kept_cents') + pg_temp.total(dan -> 'days', 'kept_cents'),
                        pg_temp.total(ann -> 'days', 'jobs_canceled') + pg_temp.total(dan -> 'days', 'jobs_canceled')
                        + (pg_temp.line(december -> 'techs', 'tech_id', 'null') ->> 'jobs_canceled')::bigint]
             from read),
  array[14150, 5]::bigint[],
  'given a tech, then their kept and canceled numbers add up to the business''s with the other techs'' (and the jobs with no tech)');
select ok((select ann::text !~ '(77700|38850|Bob|458b)' and december::text !~ '(77700|38850|Bob|458b)' from read),
  'given a tech who also works for another business, then the owner''s answer has only this business''s jobs and no sign of the other');
select is((select pg_temp.line(ann -> 'job_types', 'name', 'Lockout') from read),
  jsonb_build_object('job_type_id', pg_temp.id('e01'), 'name', 'Lockout', 'jobs_done', 2,
                     'charged_cents', 20000, 'kept_cents', 9750, 'others_jobs_done', 1,
                     'others_charged_cents', 4000, 'kept_unknown_jobs', 0),
  'given a job type this tech and the others did, then the row has both: jobs and money');
select ok((select jsonb_array_length(ann -> 'techs') = 3 and ann -> 'techs' = december -> 'techs' from read),
  'given one tech, then the techs next to them are the whole business''s');
select ok((select ann -> 'tech' = jsonb_build_object('tech_id', pg_temp.id('a01'), 'name', 'Ann', 'tech_percent', 35)
                  and december -> 'tech' = 'null'::jsonb from read),
  'given a tech, then the answer names them with their percent; for the business there is no tech');
select ok(pg_temp.kp('2026-08', 'a04') -> 'tech'
            = jsonb_build_object('tech_id', pg_temp.id('a04'), 'name', 'Lee', 'tech_percent', null)
          and pg_temp.sums(pg_temp.kp('2026-08', 'a04') -> 'days') = array[7000, 4200, 2800, 0, 1, 0]::bigint[],
  'given a tech who left the business, then their months still answer, with no percent');

-- Turned off is not left: they may be turned on again, and their percent is still set.
update identity.memberships set active = false
 where business_id = pg_temp.id('a0a') and user_id = pg_temp.id('a01');
select is(pg_temp.kp('2026-12', 'a01') -> 'tech',
  jsonb_build_object('tech_id', pg_temp.id('a01'), 'name', 'Ann', 'tech_percent', 35),
  'given a tech who is turned off, then the answer still has their percent');
update identity.memberships set active = true
 where business_id = pg_temp.id('a0a') and user_id = pg_temp.id('a01');

-- Naming the best.
select is((select pg_temp.line(december -> 'job_types', 'name', 'Lockout') from read),
  jsonb_build_object('job_type_id', pg_temp.id('e01'), 'name', 'Lockout', 'jobs_done', 3,
                     'charged_cents', 24000, 'kept_cents', 9150, 'others_jobs_done', 0,
                     'others_charged_cents', 0, 'kept_unknown_jobs', 0),
  'given a renamed job type, then its old and new versions are one row');
select ok((select pg_temp.line(december -> 'areas', 'area', 'Austin')
                    = '{"area": "Austin", "jobs_done": 2, "charged_cents": 24000, "kept_cents": 9150, "kept_unknown_jobs": 0}'::jsonb
                  and pg_temp.line(december -> 'areas', 'area', 'null')
                    = '{"area": null, "jobs_done": 1, "charged_cents": 10000, "kept_cents": 5000, "kept_unknown_jobs": 0}'::jsonb
                  and pg_temp.line(december -> 'lead_sources', 'lead_source', 'null')
                    = '{"lead_source": null, "jobs_done": 1, "charged_cents": 10000}'::jsonb from read),
  'given jobs with no area, or no lead source set, then one null row holds them');

-- Busy hours: 2-hour blocks of the business''s clock.
select is((select pg_temp.total(december -> 'busy', 'jobs') from read), 7::bigint,
  'given December, then done jobs of October, November and December count, and no canceled one');
select is((select (select jsonb_agg(x order by (x ->> 'weekday')::int, (x ->> 'start_hour')::int)
                     from jsonb_array_elements(december -> 'busy') x) from read),
  '[{"weekday": 0, "start_hour": 22, "jobs": 1, "jobs_in_month": 0},
    {"weekday": 3, "start_hour": 10, "jobs": 3, "jobs_in_month": 1},
    {"weekday": 5, "start_hour": 16, "jobs": 1, "jobs_in_month": 1},
    {"weekday": 5, "start_hour": 18, "jobs": 1, "jobs_in_month": 1},
    {"weekday": 5, "start_hour": 22, "jobs": 1, "jobs_in_month": 1}]'::jsonb,
  'given a job at 11 PM Friday in the business time zone, then it counts as Friday, 11 PM: by start and not by close, a job with no scheduled time at the time it was created');

-- What got away.
select ok((select pg_temp.total(december -> 'got_away', 'jobs') = 4
                  and pg_temp.line(december -> 'got_away', 'reason', 'made_by_mistake') is null
                  and pg_temp.total(december -> 'days', 'jobs_canceled') = 5 from read),
  'given a job canceled as "Made by mistake", then it is not in "What got away", and is still in the month''s canceled jobs');
select ok((select pg_temp.line(december -> 'got_away', 'reason', 'found_someone_else')
                    = '{"reason": "found_someone_else", "jobs": 1, "quoted_cents": 15000, "jobs_without_price": 0}'::jsonb
                  and pg_temp.line(december -> 'got_away', 'reason', 'price_too_high')
                    = '{"reason": "price_too_high", "jobs": 1, "quoted_cents": 0, "jobs_without_price": 1}'::jsonb
             from read),
  'given jobs canceled as "Customer found someone else" and "Price too high: too far", then each counts under its reason, and one with no quoted price adds no money');
select ok((select pg_temp.line(december -> 'got_away', 'reason', 'other')
                    = '{"reason": "other", "jobs": 2, "quoted_cents": 10000, "jobs_without_price": 0}'::jsonb
                  and december::text !~* '(hung up|too far)' from read),
  'given a typed or erased reason, then it counts as `other` and the text is nowhere in the answer');
select is(array[pg_temp.kind_of('Customer canceled'), pg_temp.kind_of('Customer canceled: Found the keys'),
                pg_temp.kind_of('Customer wasn''t there'), pg_temp.kind_of('Made by mistake: twice'),
                pg_temp.kind_of('Price too high'), pg_temp.kind_of('Price too higher'),
                pg_temp.kind_of('Something else'), pg_temp.kind_of(null)],
  array['customer_canceled', 'customer_canceled', 'customer_not_there', 'made_by_mistake',
        'price_too_high', 'other', 'other', 'other'],
  'given the fixed words the apps save, also with a note, then each has its kind and anything else is `other`');

-- Expected: the booked jobs; the API takes the usual pay off.
select is((select (select jsonb_agg(x order by (x ->> 'day')::int) from jsonb_array_elements(december -> 'booked') x)
                  || jsonb_build_array(december -> 'business_percent') from read),
  '[{"day": 20, "quoted_price_cents": 5000, "job_percent": 60, "job_type_percent": null, "tech_percent": 35,
      "tax_basis_points": null, "tech_shares_tax": false},
    {"day": 28, "quoted_price_cents": 20000, "job_percent": null, "job_type_percent": null, "tech_percent": 35,
      "tax_basis_points": null, "tech_shares_tax": false},
    {"day": 29, "quoted_price_cents": 10000, "job_percent": null, "job_type_percent": 50, "tech_percent": null,
      "tax_basis_points": null, "tech_shares_tax": false},
    {"day": 30, "quoted_price_cents": null, "job_percent": null, "job_type_percent": null, "tech_percent": null,
      "tax_basis_points": null, "tech_shares_tax": false},
    40]'::jsonb,
  'given a booked job that starts next month, or a deleted one, then it is not in expected; the others come with their price and percents');
select is((select (select jsonb_agg(x -> 'day' order by (x ->> 'day')::int)
                     from jsonb_array_elements(ann -> 'booked') x) from read),
  '[20, 28]'::jsonb,
  'given one tech, then expected adds only jobs given to them');
select is(pg_temp.kp('2026-12', null, '2027-01-02') -> 'booked', '[]'::jsonb,
  'given a finished month, then there is no booked job, so no expected number');

-- First jobs: 9 done ever at Key Pro, then 10.
select ok((select december -> 'jobs_ever' = '9'::jsonb and jsonb_array_length(december -> 'first_jobs') = 9
                  and pg_temp.total(december -> 'first_jobs', 'kept_cents') = 32650
                  and december::text !~ '(Carla|Main St|\+1555|30\.26|97\.74)' from read),
  'given 9 jobs done ever, then `first_jobs` has them all, whatever the month, and an answer has no customer name, phone, address');
select pg_temp.new_job('c06', 'e01', '2026-06-10 14:30Z');
select pg_temp.done('c06', 'a03', 1000, 400, '2026-06-10 16:00Z');
select ok(pg_temp.kp('2026-12') -> 'jobs_ever' = '10'::jsonb and pg_temp.kp('2026-12') -> 'first_jobs' = '[]'::jsonb,
  'given 10 jobs done ever, then `first_jobs` is empty');

-- Permissions and privacy.
select ok(coalesce(pg_temp.runs('jovi_api', 'analytics.owner_insights(uuid,text,uuid)'), false)
          and not coalesce(pg_temp.runs('authenticated', 'analytics.owner_insights(uuid,text,uuid)'), true)
          and not coalesce(pg_temp.runs('anon', 'analytics.owner_insights(uuid,text,uuid)'), true)
          and (select bool_and(coalesce(not pg_temp.runs(r, f), false))
                 from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r,
                      unnest(array['analytics.owner_insights_on(uuid,text,uuid,date)',
                                   'jobs.insight_rows_in(uuid,timestamptz,timestamptz)',
                                   'jobs.booked_in(uuid,timestamptz,timestamptz)',
                                   'jobs.cancel_kind(text)', 'identity.was_member(uuid,uuid)']) f),
  'given the database, then only `jovi_api` can run `analytics.owner_insights`, and no role can run the inner functions');
select ok(count(*) = 2
          and bool_and(p.prosrc !~* '\m(from|join)\s+(jobs|identity|customers|ledger|dispatch|files|messaging)\.\w+\M(?!\s*\()')
          and bool_or(p.prosrc ~ '\mjobs\.insight_rows_in\s*\(') and bool_or(p.prosrc ~ '\mjobs\.booked_in\s*\('),
  'given another module''s schema, then analytics functions call its definer functions and read none of its tables')
  from pg_proc p
 where p.pronamespace = 'analytics'::regnamespace and p.proname in ('owner_insights', 'owner_insights_on');

select pg_temp.as_caller('a00');
select is(
  (select array[(m ->> 'revenue_cents')::bigint, (m ->> 'jobs_done')::bigint, (m ->> 'jobs_canceled')::bigint,
                (m ->> 'business_profit_cents')::bigint]
     from (select analytics.month_numbers(pg_temp.id('a0a'), '2026-12') -> 'current' as m) n),
  (select array[pg_temp.total(december -> 'days', 'charged_cents'), pg_temp.total(december -> 'days', 'jobs_done'),
                pg_temp.total(december -> 'days', 'jobs_canceled'), pg_temp.total(december -> 'days', 'kept_cents')]
     from read),
  'given a month, then charged, jobs done, canceled and kept equal those of `getMonthInsights`');
select is(jsonb_build_array(pg_temp.asked('a0a', '2020-01') -> 'outcome', pg_temp.asked('a0a', '2020-01', 'a01') -> 'outcome',
                            pg_temp.asked('a0a', null) -> 'month', pg_temp.asked('a0a', '2099-01'),
                            pg_temp.asked('a0a', '2026-13')),
  jsonb_build_array('ok', 'ok', to_char(now() at time zone 'America/New_York', 'YYYY-MM'),
                    '{"outcome": "future_month"}'::jsonb, '{"error": "22023"}'::jsonb),
  'given an owner, then a past month and the current one answer, a month after the current one is refused, and a wrong month is an error');
select is(jsonb_build_array(pg_temp.asked('a0a', '2020-01', 'b01'), pg_temp.asked('a0a', '2020-01', 'fff'),
                            pg_temp.asked('b0b', '2020-01')),
  '[{"outcome": "not_found"}, {"outcome": "not_found"}, {"outcome": "not_found"}]'::jsonb,
  'given a `techId` only of another business, or of no one, or a business the caller is not in, then all answer the same not_found');

-- August is over, so the real today changes nothing. Every list, each business on its own.
create function pg_temp.counted(x jsonb) returns jsonb language sql as $$
  select jsonb_build_array(to_jsonb(pg_temp.sums(x -> 'days')), to_jsonb(pg_temp.nums(x #> '{months,-1}')),
           to_jsonb(pg_temp.sums(x -> 'techs')), pg_temp.total(x -> 'job_types', 'charged_cents'),
           pg_temp.total(x -> 'areas', 'charged_cents'), pg_temp.total(x -> 'lead_sources', 'charged_cents'),
           pg_temp.total(x -> 'payments', 'charged_cents'), pg_temp.total(x -> 'busy', 'jobs'),
           coalesce(pg_temp.total(x -> 'got_away', 'quoted_cents'), 0), x -> 'jobs_ever')
$$;
select is(jsonb_build_array(pg_temp.counted(pg_temp.asked('a0a', '2026-08')),
                            pg_temp.counted(pg_temp.asked('c0c', '2026-08'))),
  '[[[7000, 4200, 2800, 0, 1, 0], [7000, 4200, 2800, 0, 1, 0], [7000, 4200, 2800, 0, 1, 0],
     7000, 7000, 7000, 7000, 2, 0, 10],
    [[12300, 6800, 5500, 0, 1, 1], [12300, 6800, 5500, 0, 1, 1], [12300, 6800, 5500, 0, 1, 1],
     12300, 12300, 12300, 12300, 1, 6600, 1]]'::jsonb,
  'given an owner of two businesses, when they ask for one, then no job or money of the other counts');
reset role;
select is((select jsonb_agg(x -> 'quoted_price_cents')
             from jsonb_array_elements(pg_temp.kp('2026-12', null, '2026-12-22', 'c0c') -> 'booked') x),
  '[44400]'::jsonb,
  'given an owner of two businesses, when they ask for one, then no booked job of the other counts');

select pg_temp.as_caller('a05');
select is(pg_temp.asked('a0a', '2020-01'), '{"error": "42501"}'::jsonb,
  'given a person without `analytics.view_all`, or who lost it after the token was issued, then the database refuses (42501, the API answers 403 permission_denied)');

select pg_temp.as_caller('a04');
select is(pg_temp.asked('a0a', '2020-01'), '{"outcome": "not_found"}'::jsonb,
  'given a person who was removed after the token, then the answer is not_found');

select * from finish();
rollback;
