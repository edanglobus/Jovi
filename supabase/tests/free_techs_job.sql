-- B228 acceptance: the free techs answer carries the drawer's header `job` (number, customer name,
-- quoted price, offered to). Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header
-- Names the builder must match: jobs.free_techs(business, job) answers a `job` object with keys
-- number, customer_name, quoted_price_cents and offered_to (the jobs.board_row rules, B121).
-- Days are in January 2031 in New York.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Olive owns Key Pro (all but job.accept, so customer.view too). Dex dispatches: job.assign but
-- no customer.view. Ann, Dani and Sara are techs.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000022a0', '+15550022810', now()),
  ('00000000-0000-0000-0000-0000000022a1', '+15550022811', now()),
  ('00000000-0000-0000-0000-0000000022a2', '+15550022812', now()),
  ('00000000-0000-0000-0000-0000000022a3', '+15550022813', now()),
  ('00000000-0000-0000-0000-0000000022a7', '+15550022817', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000022a0', '+15550022810', 'Olive'),
  ('00000000-0000-0000-0000-0000000022a1', '+15550022811', 'Ann'),
  ('00000000-0000-0000-0000-0000000022a2', '+15550022812', 'Dani'),
  ('00000000-0000-0000-0000-0000000022a3', '+15550022813', 'Sara'),
  ('00000000-0000-0000-0000-0000000022a7', '+15550022817', 'Dex');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000220a', 'Key Pro', 'America/New_York', 40);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000022ad', '00000000-0000-0000-0000-00000000220a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000022ae', '00000000-0000-0000-0000-00000000220a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000022af', '00000000-0000-0000-0000-00000000220a', 'dispatcher', 'Dispatcher');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000220a'::uuid, '00000000-0000-0000-0000-0000000022ad'::uuid, key
    from identity.permissions where key <> 'job.accept'
  union all
  select '00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022af', k
    from unnest(array['job.view_all', 'job.assign']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022a0', '00000000-0000-0000-0000-0000000022ad', true),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022a1', '00000000-0000-0000-0000-0000000022ae', true),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022a2', '00000000-0000-0000-0000-0000000022ae', true),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022a3', '00000000-0000-0000-0000-0000000022ae', true),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022a7', '00000000-0000-0000-0000-0000000022af', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000022e1', '00000000-0000-0000-0000-00000000220a', 'rekey', 'Rekey', 'key', 60);
-- f1 Jordan Patel; f2 no saved name; f3 Ana Ruiz, erased below.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000022f1', '00000000-0000-0000-0000-00000000220a', '+15552281111', 'Jordan Patel', '1 Main St', 3),
  ('00000000-0000-0000-0000-0000000022f2', '00000000-0000-0000-0000-00000000220a', '+15552282222', null, null, 1),
  ('00000000-0000-0000-0000-0000000022f3', '00000000-0000-0000-0000-00000000220a', '+15552283333', 'Ana Ruiz', '2 Oak St', 1);

-- A Key Pro job: short id, number, status, tech, customer, quoted price. 17:00 NY on 2031-01-06.
create function pg_temp.add_job(n text, num integer, status text, tech text, customer text, quoted integer)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, status, tech_id, number, quoted_price_cents)
  values (('00000000-0000-0000-0000-0000000022' || n)::uuid, '00000000-0000-0000-0000-00000000220a',
          ('00000000-0000-0000-0000-0000000022' || customer)::uuid, '00000000-0000-0000-0000-0000000022e1',
          '1 Main St', '00000000-0000-0000-0000-0000000022a0', '2031-01-01 12:00Z', '2031-01-06 22:00Z',
          status, case when tech is null then null else ('00000000-0000-0000-0000-0000000022' || tech)::uuid end,
          num, quoted)
$$;

-- c1 #1852 offered to Ann and Dani, quoted $95. c2 #1853 new, no quoted price. c3 #1838
-- accepted by Dani. c4 #1839 on the way. c5 #1840 offered, every offer declined or taken.
-- c6 #1841 offered to Ann, Dani and Sara; Sara declined. c7 #1842 no saved name.
-- c8 #1843 for Ana Ruiz, erased.
select pg_temp.add_job('c1', 1852, 'offered', null, 'f1', 9500);
select pg_temp.add_job('c2', 1853, 'new', null, 'f1', null);
select pg_temp.add_job('c3', 1838, 'accepted', 'a2', 'f1', 30000);
select pg_temp.add_job('c4', 1839, 'accepted', 'a1', 'f1', 12550);
update jobs.jobs set status = 'on_the_way' where id = '00000000-0000-0000-0000-0000000022c4';
select pg_temp.add_job('c5', 1840, 'offered', null, 'f1', 9500);
select pg_temp.add_job('c6', 1841, 'offered', null, 'f1', 9500);
select pg_temp.add_job('c7', 1842, 'new', null, 'f2', 9500);
select pg_temp.add_job('c8', 1843, 'new', null, 'f3', 9500);
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, answer, answered_at) values
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c1', '00000000-0000-0000-0000-0000000022a1', '00000000-0000-0000-0000-0000000022a0', null, null),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c1', '00000000-0000-0000-0000-0000000022a2', '00000000-0000-0000-0000-0000000022a0', null, null),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c5', '00000000-0000-0000-0000-0000000022a1', '00000000-0000-0000-0000-0000000022a0', 'declined', now()),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c5', '00000000-0000-0000-0000-0000000022a2', '00000000-0000-0000-0000-0000000022a0', 'taken', now()),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c6', '00000000-0000-0000-0000-0000000022a1', '00000000-0000-0000-0000-0000000022a0', null, null),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c6', '00000000-0000-0000-0000-0000000022a2', '00000000-0000-0000-0000-0000000022a0', null, null),
  ('00000000-0000-0000-0000-00000000220a', '00000000-0000-0000-0000-0000000022c6', '00000000-0000-0000-0000-0000000022a3', '00000000-0000-0000-0000-0000000022a0', 'declined', now());
update customers.customers set deleted_at = now() where id = '00000000-0000-0000-0000-0000000022f3';

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
-- The answer's `job` for a short job id, or a marker when the function or the field is missing,
-- so each test fails on its own instead of aborting the file.
create function pg_temp.job_of(n text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select jobs.free_techs($1, $2)' into answer
    using '00000000-0000-0000-0000-00000000220a'::uuid, ('00000000-0000-0000-0000-0000000022' || n)::uuid;
  return coalesce(answer->'job', '"no job in the answer"'::jsonb);
exception when undefined_function then
  return '"jobs.free_techs is missing"'::jsonb;
end
$$;
-- "number|customer_name|quoted_price_cents|offered_to", nulls as "null".
create function pg_temp.line(job jsonb) returns text language sql as $$
  select case jsonb_typeof(job) when 'object' then
           coalesce(job->>'number', 'null') || '|' || coalesce(job->>'customer_name', 'null') || '|'
           || coalesce(job->>'quoted_price_cents', 'null') || '|' || coalesce(job->>'offered_to', 'null')
         else job::text end
$$;
create temp table answers (name text primary key, job jsonb);
grant all on answers to public;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000022a0');
insert into answers select 'olive ' || n, pg_temp.job_of(n)
  from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) n;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000022a7');
insert into answers select 'dex ' || n, pg_temp.job_of(n) from unnest(array['c1', 'c3']) n;
reset role;

select is(
  (select pg_temp.line(job) from answers where name = 'olive c1'),
  '1852|Jordan Patel|9500|2',
  'Given job #1852 for customer Jordan Patel, quoted $95, offered to 2 techs, when an owner with `job.assign` and `customer.view` asks its free techs, then the answer''s `job` reads number 1852, customerName "Jordan Patel", quotedPriceCents 9500 and offeredTo 2'
);
select is(
  (select string_agg(coalesce(job->>'offered_to', jsonb_typeof(job)), ',' order by name)
     from answers where name in ('olive c2', 'olive c3', 'olive c4')),
  '0,0,0',
  'Given a job with status `new`, `accepted` or `on_the_way` (no open offer), when its free techs are asked, then `job.offeredTo` is 0'
);
select is(
  (select coalesce(job->>'offered_to', job::text) from answers where name = 'olive c5')
    || ' ' || (select coalesce(job->>'offered_to', job::text) from answers where name = 'olive c6'),
  '0 2',
  'Given an `offered` job whose offers were all declined or ended, when its free techs are asked, then `job.offeredTo` counts only the open offers'
);
select is(
  (select pg_temp.line(job) from answers where name = 'olive c2'),
  '1853|Jordan Patel|null|0',
  'Given a job with no quoted price, when its free techs are asked, then `job.quotedPriceCents` is null'
);
select is(
  (select pg_temp.line(job) from answers where name = 'dex c1')
    || ' / ' || (select pg_temp.line(job) from answers where name = 'dex c3'),
  '1852|null|9500|2 / 1838|null|30000|0',
  'Given a caller with `job.assign` but not `customer.view`, when they ask free techs, then `job.customerName` is null and the rest of the answer is the same'
);
select is(
  (select pg_temp.line(job) from answers where name = 'olive c7')
    || ' / ' || (select pg_temp.line(job) from answers where name = 'olive c8'),
  '1842|null|9500|0 / 1843|null|9500|0',
  'Given a job whose customer was erased or has no saved name, when its free techs are asked, then `job.customerName` is null'
);
select is(
  (select string_agg(k, ',' order by k)
     from answers, jsonb_object_keys(case jsonb_typeof(job) when 'object' then job else '{}' end) k
    where name = 'olive c1'),
  'customer_name,number,offered_to,quoted_price_cents',
  'Given the answer, when it is read, then `job` carries only number, customerName, quotedPriceCents and offeredTo (no phone, address or notes)'
);
select is(
  (select (job::text ~* '\+1555|main st|oak st|phone|address|notes')::text from answers where name = 'olive c1'),
  'false',
  'and the job carries no phone or address of the customer'
);
select * from finish();
rollback;
