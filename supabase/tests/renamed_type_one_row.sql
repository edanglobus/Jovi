-- B238 acceptance: month breakdowns by job type show a renamed type's old and new versions as one
-- row under the current name (Edan, issue #342). Spec: agent-os/specs/2026-12-18-1200-renamed-type-one-row
-- B112 versions a type that jobs use: the old row is archived and its replaced_by names the new one.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Olive owns Key Pro (New York), Ann is its tech. Bob owns Bob Locks.
create function pg_temp.id(tail text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000238' || tail)::uuid
$$;
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('aa0'), '+15552380010', now()),
  (pg_temp.id('aa1'), '+15552380011', now()),
  (pg_temp.id('bb0'), '+15552380020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('aa0'), '+15552380010', 'Olive'),
  (pg_temp.id('aa1'), '+15552380011', 'Ann'),
  (pg_temp.id('bb0'), '+15552380020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York', 40),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago', 40);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ad1'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all
  select pg_temp.id('00a'), pg_temp.id('ad1'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('aa0'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('aa1'), pg_temp.id('ad1'), true),
  (pg_temp.id('00b'), pg_temp.id('bb0'), pg_temp.id('bd0'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e01'), pg_temp.id('00a'), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('e02'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e03'), pg_temp.id('00a'), 'safe', 'Safe', 'key', 60),
  (pg_temp.id('e09'), pg_temp.id('00b'), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('f01'), pg_temp.id('00a'), '+15552389999', 'Carla', '1 Main St', 1),
  (pg_temp.id('f09'), pg_temp.id('00b'), '+15552388888', 'Dora', '2 Main St', 1);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The live version of a business's type with this name.
create function pg_temp.live(business text, type_name text) returns uuid language sql as $$
  select t.id from jobs.job_types t
   where t.business_id = pg_temp.id(live.business) and t.name = live.type_name and t.deleted_at is null
$$;

-- A job of this type, walked the legal order to done by Ann (Bob for Bob Locks) on closed.
create function pg_temp.done_job(tail text, business text, job_type uuid, amount bigint,
                                 tech_share bigint, closed timestamptz)
returns void language plpgsql as $$
declare
  tech uuid := case when done_job.business = '00a' then pg_temp.id('aa1') else pg_temp.id('bb0') end;
begin
  reset role;
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at)
  values (pg_temp.id(done_job.tail), pg_temp.id(done_job.business),
          case when done_job.business = '00a' then pg_temp.id('f01') else pg_temp.id('f09') end,
          done_job.job_type, '1 Main St',
          case when done_job.business = '00a' then pg_temp.id('aa0') else pg_temp.id('bb0') end,
          '2026-11-01 12:00Z');
  update jobs.jobs set status = 'accepted', tech_id = tech where id = pg_temp.id(done_job.tail);
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.id(done_job.tail);
  update jobs.jobs set status = 'arrived' where id = pg_temp.id(done_job.tail);
  update jobs.jobs set status = 'done', amount_cents = done_job.amount, payment_method = 'cash',
         paid_to = 'tech', tech_percent = 40, tech_share_cents = done_job.tech_share,
         business_share_cents = done_job.amount - done_job.tech_share, closed_at = done_job.closed,
         closed_by = tech
   where id = pg_temp.id(done_job.tail);
end
$$;

-- Olive renames through the B112 door, so the versions are made the real way.
create function pg_temp.rename(type_name text, new_name text) returns void language plpgsql as $$
declare
  type_id uuid;
begin
  reset role;
  type_id := pg_temp.live('00a', rename.type_name);
  perform pg_temp.as_caller('aa0');
  perform jobs.edit_job_type(pg_temp.id('00a'), type_id, jsonb_build_object('name', rename.new_name));
  reset role;
end
$$;

-- November 2026 at Key Pro, all by Ann (amount / tech share -> business profit):
--   Car lockout c01 $100 / $40 -> $60; renamed Car opening, c02 $200 / $80 -> $120;
--   renamed Auto lockout, c03 $300 / $120 -> $180. One row: Auto lockout, 3 jobs, $360.
--   Rekey c04 $50 / $20 -> $30.
--   Safe c05 $40 / $16 -> $24; renamed Safe open, c06 $40 / $16 -> $24; Safe open archived.
--   One row: Safe open, 2 jobs, $48. Total profit $438.
-- Bob Locks: Car lockout b01 $10 / $4.
select pg_temp.done_job('c01', '00a', pg_temp.id('e01'), 10000, 4000, '2026-11-05 15:00Z');
select pg_temp.rename('Car lockout', 'Car opening');
select pg_temp.done_job('c02', '00a', pg_temp.live('00a', 'Car opening'), 20000, 8000, '2026-11-06 15:00Z');
select pg_temp.rename('Car opening', 'Auto lockout');
select pg_temp.done_job('c03', '00a', pg_temp.live('00a', 'Auto lockout'), 30000, 12000, '2026-11-07 15:00Z');
select pg_temp.done_job('c04', '00a', pg_temp.id('e02'), 5000, 2000, '2026-11-08 15:00Z');
select pg_temp.done_job('c05', '00a', pg_temp.id('e03'), 4000, 1600, '2026-11-09 15:00Z');
select pg_temp.rename('Safe', 'Safe open');
select pg_temp.done_job('c06', '00a', pg_temp.live('00a', 'Safe open'), 4000, 1600, '2026-11-10 15:00Z');
select pg_temp.done_job('b01', '00b', pg_temp.id('e09'), 1000, 400, '2026-11-10 15:00Z');
create temp table ids as
  select pg_temp.live('00a', 'Auto lockout') as auto_lockout,
         pg_temp.live('00a', 'Safe open') as safe_open;
grant select on ids to jovi_api;
select pg_temp.as_caller('aa0');
select jobs.archive_job_type(pg_temp.id('00a'), (select safe_open from ids));

-- plpgsql, so the file loads before a new function exists (red step).
create function pg_temp.breakdowns(business text) returns jsonb language plpgsql as $$
begin
  return analytics.month_breakdowns(pg_temp.id(breakdowns.business), '2026-11');
end
$$;

select pg_temp.as_caller('aa0');
create temp table olive as select pg_temp.breakdowns('00a') as answer;

select is(
  (select r from jsonb_array_elements((select answer from olive) -> 'profit_by_job_type') r
    where r ->> 'name' = 'Auto lockout'),
  jsonb_build_object('job_type_id', (select auto_lockout from ids), 'name', 'Auto lockout',
                     'jobs_done', 3, 'profit_cents', 36000),
  'Given jobs done this month under a type''s old and new versions, when the owner reads the month breakdowns, then profit by job type has one row with the current id and name and the summed jobs and profit'
);

select is(
  (select jsonb_agg(r ->> 'name' order by n)
     from jsonb_array_elements((select answer from olive) -> 'profit_by_job_type') with ordinality x(r, n)),
  '["Auto lockout", "Safe open", "Rekey"]'::jsonb,
  'Given a type renamed twice, when the owner reads the month breakdowns, then all three versions are one row under the newest name'
);

select is(
  (select r from jsonb_array_elements((select answer from olive) -> 'profit_by_job_type') r
    where r ->> 'name' = 'Safe open'),
  jsonb_build_object('job_type_id', (select safe_open from ids), 'name', 'Safe open',
                     'jobs_done', 2, 'profit_cents', 4800),
  'Given a type renamed and then archived, when the owner reads the month breakdowns, then its jobs are one row under the last name'
);

select is(
  (select h from jsonb_array_elements((select answer from olive) -> 'highlights') h
    where h ->> 'kind' = 'top_job_type'),
  jsonb_build_object('kind', 'top_job_type', 'job_type_id', (select auto_lockout from ids),
                     'name', 'Auto lockout', 'profit_cents', 36000, 'jobs_done', 3,
                     'share_basis_points', 8219),
  'Given the merged row is the top type and another type also made money, when the owner reads the month breakdowns, then the top_job_type highlight names the current id and name with the summed profit'
);

select pg_temp.as_caller('aa1');
select is(
  analytics.month_numbers(pg_temp.id('00a'), '2026-11') #> '{my_month,by_job_type}',
  jsonb_build_array(
    jsonb_build_object('job_type_id', (select auto_lockout from ids), 'name', 'Auto lockout',
                       'earnings_cents', 24000),
    jsonb_build_object('job_type_id', (select safe_open from ids), 'name', 'Safe open',
                       'earnings_cents', 3200),
    jsonb_build_object('job_type_id', pg_temp.id('e02'), 'name', 'Rekey', 'earnings_cents', 2000)),
  'Given a tech did jobs under a type''s old and new versions, when the tech reads the month, then My month by job type has one row with the current id and name and the summed earnings'
);

reset role;
select is(
  (select d.job_type_name from jobs.done_in(pg_temp.id('00a'), '2026-11-01Z', '2026-12-01Z') d
    where d.id = pg_temp.id('c01')),
  'Car lockout',
  'Given a renamed type, when a job of the old version is read through jobs.done_in, then it still shows the old name (B112)'
);

select pg_temp.as_caller('bb0');
select is(
  pg_temp.breakdowns('00b') -> 'profit_by_job_type',
  jsonb_build_array(jsonb_build_object('job_type_id', pg_temp.id('e09'), 'name', 'Car lockout',
                                       'jobs_done', 1, 'profit_cents', 600)),
  'Given Bob Locks with its own Car lockout type, when Bob reads his breakdowns, then only his one row shows under his type''s id (the walk stays in the business)'
);
reset role;
select ok(
  (select count(*) from jsonb_array_elements((select answer from olive) -> 'profit_by_job_type')) = 3,
  'Given two businesses each with a Car lockout type, when Key Pro reads its breakdowns, then only its own three rows show'
);

select ok(
  to_regprocedure('jobs.latest_job_types(uuid)') is not null
  and not has_function_privilege('jovi_api', 'jobs.latest_job_types(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'jobs.latest_job_types(uuid)', 'execute')
  and not has_function_privilege('anon', 'jobs.latest_job_types(uuid)', 'execute'),
  'Given jobs.latest_job_types, when anyone but the owner runs it, then it is refused (granted to no one)'
);

select * from finish();
rollback;
