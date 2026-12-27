-- B235 acceptance: each tech's pay for one month of one business, from the percent split (F4, F5,
-- F9): jobs done, revenue, parts paid back and share (tech share minus parts the tech paid), with a
-- total. Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay
-- The API calls analytics.tech_pay_of(business, month) as the role jovi_api, with the caller's
-- token claims set. Door the builder must match (the API maps it):
--   ok:              {"outcome": "ok", "time_zone", "month", "techs": [{"tech_id", "name",
--                     "jobs_done", "revenue_cents", "parts_paid_back_cents", "share_cents"}],
--                     "total": {"jobs_done", "revenue_cents", "parts_paid_back_cents", "share_cents"}}
--   not a member:    {"outcome": "not_found"} (API: 404), checked live
--   no analytics.view_all, live, or no caller: raises 42501 (API: 403); bad month: 22023
-- The export records itself through audit.record_tech_pay_export(business, techs) before the file
-- is built: not a member or no export.run, live, raises 42501 (API: 403).
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

select has_function('analytics', 'tech_pay_of', array['uuid', 'text'],
  'analytics.tech_pay_of(business, month) exists');

-- Olive and Oscar own Key Pro (New York). Ann, Dan, Zed, Ann (a second), Cay, Eve, Fay and a tech
-- with no name are its techs. Bob owns Bob Locks (Chicago).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000095a0', '+15550009510', now()),
  ('00000000-0000-0000-0000-0000000095a1', '+15550009511', now()),
  ('00000000-0000-0000-0000-0000000095a2', '+15550009512', now()),
  ('00000000-0000-0000-0000-0000000095a3', '+15550009513', now()),
  ('00000000-0000-0000-0000-0000000095a4', '+15550009514', now()),
  ('00000000-0000-0000-0000-0000000095a5', '+15550009515', now()),
  ('00000000-0000-0000-0000-0000000095a6', '+15550009516', now()),
  ('00000000-0000-0000-0000-0000000095a7', '+15550009517', now()),
  ('00000000-0000-0000-0000-0000000095a8', '+15550009518', now()),
  ('00000000-0000-0000-0000-0000000095a9', '+15550009519', now()),
  ('00000000-0000-0000-0000-0000000095b0', '+15550009520', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000095a0', '+15550009510', 'Olive'),
  ('00000000-0000-0000-0000-0000000095a1', '+15550009511', 'Ann'),
  ('00000000-0000-0000-0000-0000000095a2', '+15550009512', 'Oscar'),
  ('00000000-0000-0000-0000-0000000095a3', '+15550009513', 'Dan'),
  ('00000000-0000-0000-0000-0000000095a4', '+15550009514', 'Zed'),
  ('00000000-0000-0000-0000-0000000095a5', '+15550009515', 'Ann'),
  ('00000000-0000-0000-0000-0000000095a6', '+15550009516', 'Cay'),
  ('00000000-0000-0000-0000-0000000095a7', '+15550009517', 'Eve'),
  ('00000000-0000-0000-0000-0000000095a8', '+15550009518', 'Fay'),
  ('00000000-0000-0000-0000-0000000095a9', '+15550009519', null),
  ('00000000-0000-0000-0000-0000000095b0', '+15550009520', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000950a', 'Key Pro', 'America/New_York', 35),
  ('00000000-0000-0000-0000-00000000950b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000095ad', '00000000-0000-0000-0000-00000000950a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000095ae', '00000000-0000-0000-0000-00000000950a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000095bd', '00000000-0000-0000-0000-00000000950b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000950a'::uuid, '00000000-0000-0000-0000-0000000095ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000950b', '00000000-0000-0000-0000-0000000095bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000950a', '00000000-0000-0000-0000-0000000095ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active)
  select '00000000-0000-0000-0000-00000000950a'::uuid, ('00000000-0000-0000-0000-0000000095' || tail)::uuid,
         ('00000000-0000-0000-0000-0000000095' || role)::uuid, true
    from (values ('a0', 'ad'), ('a2', 'ad'), ('a1', 'ae'), ('a3', 'ae'), ('a4', 'ae'), ('a5', 'ae'),
                 ('a6', 'ae'), ('a7', 'ae'), ('a8', 'ae'), ('a9', 'ae')) m(tail, role)
  union all
  select '00000000-0000-0000-0000-00000000950b', '00000000-0000-0000-0000-0000000095b0',
         '00000000-0000-0000-0000-0000000095bd', true;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000095e1', '00000000-0000-0000-0000-00000000950a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000095e8', '00000000-0000-0000-0000-00000000950b', 'lockout', 'Lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000095f1', '00000000-0000-0000-0000-00000000950a', '+15551119595', 'Carla', '1 Main St', 9),
  ('00000000-0000-0000-0000-0000000095f3', '00000000-0000-0000-0000-00000000950b', '+15553339595', null, null, 1);

-- Fixture helpers, as the database owner. A done job walks the legal order first.
create function pg_temp.id(tail text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000095' || tail)::uuid
$$;

create function pg_temp.new_job(tail text, business uuid default '00000000-0000-0000-0000-00000000950a')
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  select pg_temp.id(new_job.tail), new_job.business,
         case when new_job.business = '00000000-0000-0000-0000-00000000950a'::uuid
              then pg_temp.id('f1') else pg_temp.id('f3') end,
         case when new_job.business = '00000000-0000-0000-0000-00000000950a'::uuid
              then pg_temp.id('e1') else pg_temp.id('e8') end,
         '1 Main St',
         case when new_job.business = '00000000-0000-0000-0000-00000000950a'::uuid
              then pg_temp.id('a0') else pg_temp.id('b0') end,
         '2026-01-01 12:00Z'
$$;

-- tech_share is the tech's whole share as the split wrote it: parts they paid back plus their
-- percent of (amount minus parts). Their pay is tech_share minus the parts they paid.
create function pg_temp.done(tail text, tech text, amount bigint, tech_share bigint, closed timestamptz)
returns void language plpgsql as $$
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(done.tech) where jobs.id = pg_temp.id(done.tail);
  update jobs.jobs set status = 'on_the_way' where jobs.id = pg_temp.id(done.tail);
  update jobs.jobs set status = 'arrived' where jobs.id = pg_temp.id(done.tail);
  update jobs.jobs set status = 'done', amount_cents = done.amount, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 35, tech_share_cents = done.tech_share, business_share_cents = done.amount - done.tech_share,
         closed_at = done.closed, closed_by = pg_temp.id(done.tech)
   where jobs.id = pg_temp.id(done.tail);
end
$$;

create function pg_temp.canceled(tail text, tech text, closed timestamptz)
returns void language sql as $$
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(canceled.tech) where id = pg_temp.id(canceled.tail);
  update jobs.jobs set status = 'canceled', closed_at = canceled.closed, closed_by = pg_temp.id('a0'),
         cancel_reason = 'Customer called off'
   where id = pg_temp.id(canceled.tail);
$$;

create function pg_temp.part(tail text, line int, cost bigint, paid_by text)
returns void language sql as $$
  insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  values ('00000000-0000-0000-0000-00000000950a', pg_temp.id(part.tail), part.line, 'Part', 1, part.cost, part.paid_by)
$$;

-- Key Pro, 35% to the tech:
-- October 2026 (New York):
--   c1 Ann $200, Ann paid $40 of parts: tech share 4000 + 35% of 16000 = 9600 -> pay 5600
--   c2 Dan $100 / 3500 (the business paid $10 of parts: not Dan's)  c3 Dan $300 / 10500,
--      corrected to $250 / 8750  c4 Dan canceled                    -> Dan 2 jobs, 35000, pay 12250
--   c5 Cay canceled only                                             -> no line
--   c6 Eve $40, Eve paid $50 of parts: 5000 + 35% of -1000 = 4650    -> pay -350
--   c7 Fay $70 / 2450 at 23:30 on Oct 31 in New York (03:30Z Nov 1)  -> October
--   c8 Zed $100 / 3500, Zed turned off since                         -> still a line, "Zed"
--   c9 the tech with no name $20 / 700, turned off since              -> a line, name null
--   Total: 7 jobs, 78000, parts 9000, pay 24150.
-- November 2026: d1 Ann $100 / 3500.
-- September 2026, ties: 51 Ann (a1), 52 Dan, 53 Ann (a5) each $100 / 4000; 54 Eve $300 / 12000.
-- June 2026: nothing.
-- Bob Locks, October 2026: b1 Bob $123.45 / 0.
select pg_temp.new_job(tail) from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9',
  'd1', '51', '52', '53', '54']) tail;
select pg_temp.new_job('b1', '00000000-0000-0000-0000-00000000950b');

select pg_temp.done('c1', 'a1', 20000, 9600, '2026-10-05 15:00Z');
select pg_temp.done('c2', 'a3', 10000, 3500, '2026-10-06 15:00Z');
select pg_temp.done('c3', 'a3', 30000, 10500, '2026-10-07 15:00Z');
select pg_temp.canceled('c4', 'a3', '2026-10-08 15:00Z');
select pg_temp.canceled('c5', 'a6', '2026-10-09 15:00Z');
select pg_temp.done('c6', 'a7', 4000, 4650, '2026-10-10 15:00Z');
select pg_temp.done('c7', 'a8', 7000, 2450, '2026-11-01 03:30Z');
select pg_temp.done('c8', 'a4', 10000, 3500, '2026-10-12 15:00Z');
select pg_temp.done('c9', 'a9', 2000, 700, '2026-10-13 15:00Z');
select pg_temp.done('d1', 'a1', 10000, 3500, '2026-11-10 15:00Z');
select pg_temp.done('51', 'a1', 10000, 4000, '2026-09-10 15:00Z');
select pg_temp.done('52', 'a3', 10000, 4000, '2026-09-11 15:00Z');
select pg_temp.done('53', 'a5', 10000, 4000, '2026-09-12 15:00Z');
select pg_temp.done('54', 'a7', 30000, 12000, '2026-09-13 15:00Z');
select pg_temp.done('b1', 'b0', 12345, 0, '2026-10-15 15:00Z');
select pg_temp.part('c1', 1, 4000, 'tech');
select pg_temp.part('c2', 1, 1000, 'business');
select pg_temp.part('c6', 1, 5000, 'tech');
-- The owner's correction rewrites the job's shares in place (as jobs.correct_amount does).
select platform.open_mark('jobs.correcting', pg_temp.id('c3'));
update jobs.jobs set amount_cents = 25000, tech_share_cents = 8750, business_share_cents = 16250
 where id = pg_temp.id('c3');
select platform.close_mark('jobs.correcting');
-- Zed and the tech with no name are turned off.
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000950a' and user_id in (pg_temp.id('a4'), pg_temp.id('a9'));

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
  return analytics.tech_pay_of('00000000-0000-0000-0000-00000000950a', kp.month);
end
$$;
create function pg_temp.bob(month text) returns jsonb language plpgsql as $$
begin
  return analytics.tech_pay_of('00000000-0000-0000-0000-00000000950b', bob.month);
end
$$;
create function pg_temp.line(answer jsonb, tech text) returns jsonb language sql as $$
  select t from jsonb_array_elements(answer -> 'techs') t where t ->> 'tech_id' = pg_temp.id(tech)::text
$$;
create function pg_temp.order_of(answer jsonb) returns text language sql as $$
  select coalesce(string_agg(right(t ->> 'tech_id', 2), ',' order by n), '')
    from jsonb_array_elements(answer -> 'techs') with ordinality x(t, n)
$$;

select ok(has_function_privilege('jovi_api', 'analytics.tech_pay_of(uuid, text)', 'execute')
          and not has_function_privilege('authenticated', 'analytics.tech_pay_of(uuid, text)', 'execute')
          and not has_function_privilege('anon', 'analytics.tech_pay_of(uuid, text)', 'execute'),
  'analytics.tech_pay_of is granted to jovi_api only');

-- Owner (analytics.view_all).
select pg_temp.as_caller('a0');
select ok(pg_temp.kp('2026-10') ->> 'outcome' = 'ok'
          and pg_temp.kp('2026-10') ->> 'time_zone' = 'America/New_York'
          and pg_temp.kp('2026-10') ->> 'month' = '2026-10',
  'the answer carries outcome ok, the business time zone and the month asked');
select is(pg_temp.line(pg_temp.kp('2026-10'), 'a1'),
  '{"tech_id": "00000000-0000-0000-0000-0000000095a1", "name": "Ann", "jobs_done": 1, "revenue_cents": 20000, "parts_paid_back_cents": 4000, "share_cents": 5600}'::jsonb,
  'Given a done job of $200 with $40 parts paid by the tech at 35% closed this month, when tech pay is asked, then the tech''s line reads jobsDone 1, revenueCents 20000, partsPaidBackCents 4000, shareCents 5600');
select is((pg_temp.line(pg_temp.kp('2026-10'), 'a3') ->> 'jobs_done')::int, 2,
  'Given a tech with two done jobs and one canceled job in the month, when tech pay is asked, then their line counts the two done jobs only');
select ok(pg_temp.line(pg_temp.kp('2026-10'), 'a6') is null and pg_temp.kp('2026-10')::text not like '%Cay%',
  'Given a tech with only canceled jobs in the month, when tech pay is asked, then they have no line');
select is(pg_temp.line(pg_temp.kp('2026-10'), 'a3') ->> 'parts_paid_back_cents', '0',
  'parts the business paid are not paid back to the tech');
select ok(pg_temp.line(pg_temp.kp('2026-10'), 'a7') @> '{"share_cents": -350, "parts_paid_back_cents": 5000, "revenue_cents": 4000}'::jsonb,
  'Given a done job of $40 with $50 parts paid by the tech at 35%, when tech pay is asked, then the tech''s shareCents is -350 (the loss shared by the percent, F4)');
select ok(pg_temp.line(pg_temp.kp('2026-10'), 'a8') @> '{"jobs_done": 1, "revenue_cents": 7000, "share_cents": 2450}'::jsonb
          and pg_temp.line(pg_temp.kp('2026-11'), 'a8') is null,
  'Given a job closed at 23:30 on the 31st in the business time zone, when that month''s tech pay is asked, then the job counts in that month, not the next');
select ok(pg_temp.line(pg_temp.kp('2026-10'), 'a3') @> '{"revenue_cents": 35000, "share_cents": 12250}'::jsonb,
  'Given an owner correction changed a done job''s amount, when tech pay is asked, then the line uses the corrected share');
select is(pg_temp.order_of(pg_temp.kp('2026-10')), 'a3,a1,a4,a8,a9,a7',
  'Given techs with different shares, when tech pay is asked, then lines are ordered share most first (a loss last)');
select is(pg_temp.order_of(pg_temp.kp('2026-09')), 'a7,a1,a5,a3',
  'Given three techs with the same share, two of them named the same, when tech pay is asked, then lines are ordered share most first, then name, then tech id');
select is(pg_temp.kp('2026-10') -> 'total',
  '{"jobs_done": 7, "revenue_cents": 78000, "parts_paid_back_cents": 9000, "share_cents": 24150}'::jsonb,
  'Given techs with lines, when tech pay is asked, then total holds the sums of the lines');
select ok((select jsonb_build_object(
             'jobs_done', sum((t ->> 'jobs_done')::bigint), 'revenue_cents', sum((t ->> 'revenue_cents')::bigint),
             'parts_paid_back_cents', sum((t ->> 'parts_paid_back_cents')::bigint), 'share_cents', sum((t ->> 'share_cents')::bigint))
             from jsonb_array_elements(pg_temp.kp('2026-09') -> 'techs') t) = pg_temp.kp('2026-09') -> 'total',
  'total equals the sums of the lines in another month too');
select ok(pg_temp.kp(null) ->> 'month' = to_char(now() at time zone 'America/New_York', 'YYYY-MM')
          and pg_temp.kp(null) ->> 'time_zone' = 'America/New_York',
  'Given no month, when tech pay is asked, then the answer is the business''s current month with its time zone');
select ok(pg_temp.line(pg_temp.kp('2026-10'), 'a4') @> '{"name": "Zed", "jobs_done": 1, "share_cents": 3500}'::jsonb
          and pg_temp.line(pg_temp.kp('2026-10'), 'a9') @> '{"name": null, "jobs_done": 1, "share_cents": 700}'::jsonb,
  'Given a tech who was turned off, when tech pay of a month they worked is asked, then their line still shows, with name null when none is known');
select ok(pg_temp.kp('2026-06') -> 'techs' = '[]'::jsonb
          and pg_temp.kp('2026-06') -> 'total' = '{"jobs_done": 0, "revenue_cents": 0, "parts_paid_back_cents": 0, "share_cents": 0}'::jsonb,
  'Given a month with no done job, when tech pay is asked, then techs is empty and total is all 0');
select ok(pg_temp.kp('2026-10')::text not like '%95b0%' and pg_temp.kp('2026-10')::text not like '%Bob%'
          and pg_temp.kp('2026-10')::text not like '%12345%',
  'Given business A and B with done jobs, when A''s tech pay is asked, then no line or total holds B''s jobs');

-- Bob: his own business only, and nothing of Key Pro.
select pg_temp.as_caller('b0');
select ok(pg_temp.bob('2026-10') -> 'total' = '{"jobs_done": 1, "revenue_cents": 12345, "parts_paid_back_cents": 0, "share_cents": 0}'::jsonb
          and pg_temp.order_of(pg_temp.bob('2026-10')) = 'b0',
  'Given business B with its own done job, when B''s tech pay is asked, then it holds only B''s job');
select is(pg_temp.kp('2026-10'), '{"outcome": "not_found"}'::jsonb,
  'Given an owner of business A, when they ask tech pay of business B, then the answer is not_found and nothing of B');

-- A tech has no analytics.view_all.
select pg_temp.as_caller('a1');
select ok(pg_temp.fails_with($$select analytics.tech_pay_of('00000000-0000-0000-0000-00000000950a', '2026-10')$$, '42501'),
  'Given a tech (no analytics.view_all), when they ask tech pay, then the database refuses (42501)');

-- Live checks, not the token: an owner removed since is not a member; one whose role lost
-- analytics.view_all is refused.
reset role;
update identity.memberships set active = false
 where business_id = '00000000-0000-0000-0000-00000000950a' and user_id = pg_temp.id('a2');
select pg_temp.as_caller('a2');
select is(pg_temp.kp('2026-10'), '{"outcome": "not_found"}'::jsonb,
  'Given an owner removed from the business after the token was issued, when they ask, then the answer is not_found, checked live');
reset role;
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.id('ad') and permission_key = 'analytics.view_all';
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with($$select analytics.tech_pay_of('00000000-0000-0000-0000-00000000950a', '2026-10')$$, '42501'),
  'Given an owner whose analytics.view_all was removed after the token was issued, when they ask, then the database refuses (42501), checked live');

-- Fail closed.
reset role;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role jovi_api;
select ok(pg_temp.fails_with($$select analytics.tech_pay_of('00000000-0000-0000-0000-00000000950a', '2026-10')$$, '42501'),
  'a caller with no user id is refused (42501), not read as the business');
reset role;
update identity.role_permissions set deleted_at = null
 where role_id = pg_temp.id('ad') and permission_key = 'analytics.view_all';
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with($$select analytics.tech_pay_of('00000000-0000-0000-0000-00000000950a', '2026-13')$$, '22023'),
  'month 13 is refused (22023)');

-- The export's audit door: export.run checked live, before the file is built, and only the count.
select has_function('audit', 'record_tech_pay_export', array['uuid', 'integer'],
  'audit.record_tech_pay_export(business, techs) exists');
select lives_ok($$select audit.record_tech_pay_export('00000000-0000-0000-0000-00000000950a', 4)$$,
  'Given an owner with export.run, when the export is recorded, then it is kept');
select ok(pg_temp.fails_with($$select audit.record_tech_pay_export('00000000-0000-0000-0000-00000000950a', -1)$$, '22023'),
  'the tech count is never negative (22023)');
select pg_temp.as_caller('b0');
select ok(pg_temp.fails_with($$select audit.record_tech_pay_export('00000000-0000-0000-0000-00000000950a', 1)$$, '42501'),
  'Given an owner of business B, when they record a tech pay export for business A, then the database refuses (42501)');
select pg_temp.as_caller('a1');
select ok(pg_temp.fails_with($$select audit.record_tech_pay_export('00000000-0000-0000-0000-00000000950a', 1)$$, '42501'),
  'Given a tech (no export.run), when they record a tech pay export, then the database refuses (42501)');
reset role;
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.id('ad') and permission_key = 'export.run';
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with($$select audit.record_tech_pay_export('00000000-0000-0000-0000-00000000950a', 1)$$, '42501'),
  'Given an owner whose export.run was removed after the token was issued, when they record the export, then the database refuses (42501), checked live');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a0'), 'role', 'authenticated')::text, true);
set local role authenticated;
select ok(pg_temp.fails_with($$select audit.record_tech_pay_export('00000000-0000-0000-0000-00000000950a', 1)$$, '42501'),
  'the app may not call the export door, only jovi_api');
reset role;
select results_eq(
  $$ select actor_user_id, action, table_name, after from audit.log
      where business_id = '00000000-0000-0000-0000-00000000950a' and action = 'export.run' $$,
  $$ values ('00000000-0000-0000-0000-0000000095a0'::uuid, 'export.run', 'analytics.monthly_stats',
             '{"techs": "changed"}'::jsonb) $$,
  'one entry: the caller as actor, on analytics.monthly_stats, holding the tech count key and no value');

select * from finish();
rollback;
