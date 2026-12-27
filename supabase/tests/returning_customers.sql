-- B464 acceptance: customers who come back. Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
-- analytics.returning_customers_on(business, month, sees_customers, today) and
-- analytics.call_again_on(business, today) are read as the database owner with today = December 22.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5('b464 ' || name)::uuid
$$;

-- Olive owns: a (new and returning, money), r (come back rate), c (call again, best), g (best 5),
-- m (over 100 to call). Mia has no view_all, Nat no customer.view, Lee was removed.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(p), '+1555464' || n, now()
    from (values ('olive', '0001'), ('ann', '0002'), ('dan', '0003'), ('mia', '0004'),
                 ('nat', '0005'), ('lee', '0006')) x(p, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(p), '+1555464' || n, p
    from (values ('olive', '0001'), ('ann', '0002'), ('dan', '0003'), ('mia', '0004'),
                 ('nat', '0005'), ('lee', '0006')) x(p, n);
insert into identity.businesses (id, name, time_zone, default_tech_percent)
  select pg_temp.id(b), b, 'America/New_York', 40 from unnest(array['a', 'r', 'c', 'g', 'm']) b;
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || k), pg_temp.id(b), k, k
    from unnest(array['a', 'r', 'c', 'g', 'm']) b, unnest(array['owner', 'technician']) k;
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('customers only'), pg_temp.id('a'), 'customers_only', 'x'),
  (pg_temp.id('numbers only'), pg_temp.id('a'), 'numbers_only', 'y');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || 'owner'), key
    from identity.permissions, unnest(array['a', 'r', 'c', 'g', 'm']) b;
insert into identity.role_permissions (business_id, role_id, permission_key) values
  (pg_temp.id('a'), pg_temp.id('customers only'), 'customer.view'),
  (pg_temp.id('a'), pg_temp.id('numbers only'), 'analytics.view_all');
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id('olive'), pg_temp.id(b || 'owner') from unnest(array['a', 'r', 'c', 'g', 'm']) b
  union all
  select pg_temp.id(b), pg_temp.id(t), pg_temp.id(b || 'technician')
    from unnest(array['a', 'r', 'c', 'g', 'm']) b, unnest(array['ann', 'dan']) t
  union all
  select pg_temp.id('a'), pg_temp.id('mia'), pg_temp.id('customers only')
  union all
  select pg_temp.id('a'), pg_temp.id('nat'), pg_temp.id('numbers only');
insert into identity.memberships (business_id, user_id, role_id, active, deleted_at) values
  (pg_temp.id('a'), pg_temp.id('lee'), pg_temp.id('aowner'), false, now());
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
  select pg_temp.id(b || t), pg_temp.id(b), t, t, 'key', 30
    from unnest(array['a', 'r', 'c', 'g', 'm']) b, unnest(array['rekey', 'smart']) t;
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, deleted_at, replaced_by) values
  (pg_temp.id('rold'), pg_temp.id('r'), 'rekey', 'Old rekey', 'key', 30, now(), pg_temp.id('rrekey'));

-- A customer of a business, made on first use. The same name has the same phone in every business.
create function pg_temp.cust(b text, who text) returns uuid language plpgsql as $$
begin
  insert into customers.customers (id, business_id, phone, name, last_address)
  values (pg_temp.id(b || who), pg_temp.id(b),
          '+1556' || lpad((abs(hashtext(who)) % 10000000)::text, 7, '0'), who, '1 Main St')
  on conflict do nothing;
  return pg_temp.id(b || who);
end
$$;
-- An open job; starts is its scheduled time.
create function pg_temp.open(b text, who text, starts timestamptz, price integer default null,
                             kind text default 'rekey')
returns uuid language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                         scheduled_at, quoted_price_cents)
  values (gen_random_uuid(), pg_temp.id(b), pg_temp.cust(b, who), pg_temp.id(b || kind), '1 Main St', pg_temp.id('olive'),
          '2026-01-01 12:00Z', starts, price)
  returning id
$$;
create function pg_temp.done(b text, who text, closed timestamptz, amount bigint default 10000,
                             tech text default 'ann', kind text default 'rekey')
returns uuid language plpgsql as $$
declare job uuid := pg_temp.open(b, who, closed, null, kind);
begin
  update jobs.jobs set status = 'accepted', tech_id = pg_temp.id(tech) where id = job;
  update jobs.jobs set status = 'on_the_way' where id = job;
  update jobs.jobs set status = 'arrived' where id = job;
  update jobs.jobs set status = 'done', amount_cents = amount, payment_method = 'cash', paid_to = 'tech',
         tech_percent = 40, tech_share_cents = amount * 4 / 10,
         business_share_cents = amount - amount * 4 / 10, closed_at = closed, closed_by = pg_temp.id(tech)
   where id = job;
  return job;
end
$$;
create function pg_temp.cancel(job uuid, closed timestamptz) returns void language sql as $$
  update jobs.jobs set status = 'canceled', closed_at = closed, closed_by = pg_temp.id('olive') where id = job
$$;

-- Business a. December: past customer pat ($200, parts) and cora (corrected), twice (new, then
-- back), and cal, del, opal whose earlier job was canceled, deleted or open: new.
select pg_temp.done('a', 'pat', '2026-10-05 16:00Z');
insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by)
  select pg_temp.id('a'), j.job, p.line, 'Lock', 1, p.cost, p.payer
    from (select pg_temp.done('a', 'pat', '2026-12-05 16:00Z', 20000) as job) j,
         (values (1, 3000, 'business'), (2, 2000, 'tech')) p(line, cost, payer);
select pg_temp.done('a', 'cora', '2026-10-06 16:00Z');
create temp table cora as select pg_temp.done('a', 'cora', '2026-12-08 16:00Z', 8000) as job;
select platform.open_mark('jobs.correcting', (select job from cora));
update jobs.jobs set amount_cents = 10000, tech_share_cents = 4000, business_share_cents = 6000
 where id = (select job from cora);
select platform.close_mark('jobs.correcting');
select pg_temp.done('a', 'twice', '2026-12-10 14:00Z');
select pg_temp.done('a', 'twice', '2026-12-10 18:00Z');
select pg_temp.cancel(pg_temp.open('a', 'cal', '2026-11-02 15:00Z'), '2026-11-02 16:00Z');
select pg_temp.done('a', 'cal', '2026-12-12 16:00Z', 0);
create temp table del as select pg_temp.done('a', 'del', '2026-11-03 16:00Z') as job;
update jobs.jobs set deleted_at = now() where id = (select job from del);
select pg_temp.done('a', 'del', '2026-12-13 16:00Z');
select pg_temp.open('a', 'opal', '2026-11-04 15:00Z');
select pg_temp.done('a', 'opal', '2026-12-14 16:00Z');
-- 11 PM on November 30 in New York.
select pg_temp.done('a', 'late', '2026-12-01 04:00Z');
-- Booked: pat with and without a price; fresh has no finished job.
select pg_temp.open('a', 'pat', '2026-12-28 15:00Z', 20000);
select pg_temp.open('a', 'cora', '2026-12-29 15:00Z');
select pg_temp.open('a', 'fresh', '2026-12-30 15:00Z', 9000);
-- The same person, by phone, had a job in business r before.
select pg_temp.done('r', 'cal', '2026-05-01 16:00Z');

-- Business r, first jobs of July to September.
select pg_temp.done('r', w, f::timestamptz), pg_temp.done('r', w, s::timestamptz)
  from (values ('in1', '2026-07-05 16:00Z', '2026-09-05 16:00Z'),
               ('out1', '2026-07-05 16:00Z', '2026-09-06 16:00Z'),
               ('in2', '2026-07-31 16:00Z', '2026-09-30 16:00Z'),
               ('out2', '2026-07-31 16:00Z', '2026-10-01 16:00Z'),
               ('before', '2026-06-10 16:00Z', '2026-07-10 16:00Z'),
               ('young', '2026-11-05 16:00Z', '2026-11-20 16:00Z')) x(w, f, s);
select pg_temp.done('r', 'thrice', d::timestamptz)
  from unnest(array['2026-08-01 16:00Z', '2026-08-10 16:00Z', '2026-08-20 16:00Z', '2026-09-01 16:00Z']) d;
select pg_temp.done('r', 'mixed', '2026-08-15 16:00Z', 10000, 'dan', 'smart');
select pg_temp.done('r', 'mixed', '2026-08-25 16:00Z');
select pg_temp.done('r', 'renamed', '2026-08-16 16:00Z', 10000, 'ann', 'old');

-- Business g: 9, 4, 4, 3, 3, 2 and 1 finished jobs.
select pg_temp.done('g', w, '2026-12-01 16:00Z'::timestamptz + n * interval '1 minute', paid)
  from (values ('nine', 9, 1000), ('fourmore', 4, 5000), ('fourless', 4, 1000), ('threemore', 3, 3000),
               ('threeless', 3, 1000), ('two', 2, 90000), ('one', 1, 99000)) x(w, jobs, paid),
       generate_series(1, x.jobs) n;
-- A finished job with no tech on it, in the rate's months.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at, status,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by)
  values (pg_temp.id('no tech'), pg_temp.id('g'), pg_temp.cust('g', 'alone'), pg_temp.id('grekey'), '1 Main St',
          pg_temp.id('olive'), '2026-01-01 12:00Z', 'done', 10000, 'cash', 'business', 0, 0, 10000,
          '2026-08-05 16:00Z', pg_temp.id('olive'));

-- Business c, call again.
select pg_temp.done('c', w, f::timestamptz), pg_temp.done('c', w, s::timestamptz)
  from (values ('quiet', '2026-08-01 16:00Z', '2026-09-22 16:00Z'),
               ('recent', '2026-08-01 16:00Z', '2026-09-23 16:00Z'),
               ('booked', '2026-07-01 16:00Z', '2026-08-01 16:00Z'),
               ('overdue', '2026-07-01 16:00Z', '2026-08-01 16:00Z'),
               ('dropped', '2026-07-01 16:00Z', '2026-08-01 16:00Z'),
               ('erased', '2026-07-01 16:00Z', '2026-08-01 16:00Z'),
               ('later', '2026-08-02 16:00Z', '2026-08-03 16:00Z')) x(w, f, s);
select pg_temp.done('c', 'once', '2026-07-01 16:00Z');
select pg_temp.done('c', 'later', d::timestamptz) from unnest(array['2026-11-10 16:00Z', '2026-12-10 16:00Z']) d;
select pg_temp.open('c', 'booked', '2027-02-01 15:00Z');
select pg_temp.open('c', 'overdue', '2026-12-21 15:00Z');
select pg_temp.cancel(pg_temp.open('c', 'dropped', '2026-12-28 15:00Z'), '2026-12-01 16:00Z');
update customers.customers set phone = null, name = null, last_address = null, deleted_at = now()
 where id = pg_temp.id('cerased');

-- Business m: 101 quiet customers, number 1 charged the least.
select pg_temp.done('m', 'n' || n, d::timestamptz, n * 100)
  from generate_series(1, 101) n, unnest(array['2026-07-01 16:00Z', '2026-07-02 16:00Z']) d;

grant usage on schema extensions to jovi_api;

-- Null for a missing function, so each line fails alone in the red step.
create function pg_temp.page(b text, month text default '2026-12', sees boolean default true)
returns jsonb language plpgsql as $$
begin
  return analytics.returning_customers_on(pg_temp.id(b), month, sees, date '2026-12-22');
exception when undefined_function then return null;
end
$$;
create function pg_temp.calls(b text) returns jsonb language plpgsql as $$
begin
  return analytics.call_again_on(pg_temp.id(b), date '2026-12-22');
exception when undefined_function then return null;
end
$$;
create function pg_temp.insights(b text, month text) returns jsonb language sql as $$
  select analytics.owner_insights_on(pg_temp.id(b), month, null, date '2026-12-22')
$$;
create function pg_temp.total(list jsonb, key text, came_back boolean default null) returns bigint language sql as $$
  select coalesce(sum((x ->> key)::bigint), 0)::bigint from jsonb_array_elements(list) x
   where came_back is null or (x ->> 'came_back')::boolean = came_back
  having list is not null
$$;
create function pg_temp.line(list jsonb, key text, value text) returns jsonb language sql as $$
  select x from jsonb_array_elements(list) x where x ->> line.key = line.value
$$;
-- The names in a list of customers, in its order.
create function pg_temp.names(list jsonb) returns text[] language sql as $$
  select array_agg(x ->> 'name' order by n) from jsonb_array_elements(list) with ordinality t(x, n)
$$;

create temp table read as
  select pg_temp.page('a') as a, pg_temp.page('r') as r, pg_temp.page('g') as g,
         pg_temp.page('c') as c, pg_temp.calls('c') as calls;

-- New and returning.
select is((select array[pg_temp.total(a -> 'days', 'jobs_done', true), pg_temp.total(a -> 'days', 'jobs_done', false)] from read),
  array[3, 4]::bigint[],
  'given a customer''s second finished job in the business, then it counts as came back; the first does not');
select is((select pg_temp.total(jsonb_build_array(pg_temp.line(a -> 'days', 'day', '12')), 'jobs_done', false) from read), 1::bigint,
  'given the customer''s earlier job was in another business, then it does not count');
select is((select (select count(*) from jsonb_array_elements(a -> 'days') x
                    where x ->> 'day' in ('12', '13', '14') and not (x ->> 'came_back')::boolean) from read), 3::bigint,
  'given the customer''s earlier job was canceled, deleted or is still open, then the next one is their first');
select is((select (select jsonb_agg(jsonb_build_array(x -> 'came_back', x -> 'jobs_done') order by x ->> 'came_back')
                     from jsonb_array_elements(a -> 'days') x where x ->> 'day' = '10') from read),
  '[[false, 1], [true, 1]]'::jsonb,
  'given two finished jobs of a new customer on one day, then one is new and one came back');
select is((select pg_temp.line(a -> 'months', 'month', '2026-11') from read),
  '{"month": "2026-11", "came_back": 0, "new": 1}'::jsonb,
  'given a job closed at 11 PM on the last day of a month in the business time zone, then it is in that month');
select is((select array[pg_temp.total(a -> 'days', 'jobs_done'), pg_temp.total(a -> 'days', 'charged_cents'),
                        pg_temp.total(a -> 'days', 'kept_cents')] from read),
  array[pg_temp.total(pg_temp.insights('a', '2026-12') -> 'days', 'jobs_done'),
        pg_temp.total(pg_temp.insights('a', '2026-12') -> 'days', 'charged_cents'),
        pg_temp.total(pg_temp.insights('a', '2026-12') -> 'days', 'kept_cents')],
  'given a month, then new and came back add up to the jobs, charged and kept of `getOwnerInsights`, to the cent');
select is((select (select jsonb_agg(jsonb_build_array(x -> 'month', x -> 'came_back', x -> 'new') order by n)
                     from jsonb_array_elements(a -> 'months') with ordinality t(x, n)) from read),
  '[["2026-07", 0, 0], ["2026-08", 0, 0], ["2026-09", 0, 0], ["2026-10", 0, 2], ["2026-11", 0, 1],
    ["2026-12", 3, 4]]'::jsonb,
  'given the 6 months, then they come oldest first and an empty month has zeros');

-- Money. pat: 20000 - 8000 tech - 3000 business parts = 9000 kept.
select is((select pg_temp.total(jsonb_build_array(pg_temp.line(a -> 'days', 'day', '5')), 'kept_cents') from read), 9000::bigint,
  'given parts the business paid, then they come off what was kept; parts the tech paid do not');
select is((select pg_temp.line(a -> 'days', 'day', '8') ->> 'charged_cents' from read), '10000',
  'given a corrected amount, then the numbers use the corrected one');
select is((select jsonb_build_array(x -> 'jobs_done', x -> 'charged_cents')
             from (select pg_temp.line(a -> 'days', 'day', '12') as x from read) d),
  '[1, 0]'::jsonb, 'given a job of 0 dollars, then it counts as a job and adds no money');
select is((select (select jsonb_agg(x -> 'quoted_price_cents' order by (x ->> 'day')::int)
                     from jsonb_array_elements(a -> 'booked') x) from read),
  '[20000, null]'::jsonb,
  'given a booked job of a customer with no finished job, then it is not in expected');

-- Come back rate.
select is((select array[pg_temp.total(r -> 'techs', 'first_jobs'), pg_temp.total(r -> 'techs', 'came_back')] from read),
  array[7, 4]::bigint[],
  'given a first job on July 5 or 31, then a finished job 2 months later came back in time and one a day after did not');
select is((select pg_temp.total(r -> 'job_types', 'first_jobs') from read), 7::bigint,
  'given a second job in the rate''s months whose first job was before them, then it is not a first job; a first job less than 2 months old is not in the come back rate');
select is((select pg_temp.line(r -> 'techs', 'tech_id', pg_temp.id('ann')::text) ->> 'came_back' from read), '3',
  'given a customer who came back 3 times in 2 months, then they count once');
select is((select jsonb_build_array(x -> 'first_jobs', x -> 'came_back')
             from (select pg_temp.line(r -> 'job_types', 'job_type_id', pg_temp.id('rsmart')::text) as x from read) t),
  '[1, 1]'::jsonb, 'given a first job of one type and tech and a second of others, then it counts under the first''s');
select is((select jsonb_build_array(jsonb_array_length(r -> 'job_types'), x -> 'first_jobs')
             from read, pg_temp.line(r -> 'job_types', 'job_type_id', pg_temp.id('rrekey')::text) x),
  '[2, 6]'::jsonb, 'given a renamed job type, then its old and new versions are one row');
select is((select g -> 'techs' from read),
  '[{"tech_id": null, "name": null, "first_jobs": 1, "came_back": 0}]'::jsonb,
  'given first jobs closed with no tech, then they are one row with no tech and no name');

-- Best customers.
select is((select pg_temp.names(g -> 'best_customers') from read),
  array['nine', 'fourmore', 'fourless', 'threemore', 'threeless'],
  'given customers with 9, 4, 4, 3, 3 and 2 finished jobs, then the first 5 show, and of the two with 4 the one who paid more is first');
select ok((select not ('once' = any (pg_temp.names(c -> 'best_customers'))) from read),
  'given a customer with 1 finished job, then they are not in the list');
select is(pg_temp.line(pg_temp.page('c', '2026-10') -> 'best_customers', 'name', 'later') ->> 'jobs_done', '2',
  'given October is asked in December, then jobs of November and December do not count for a customer');

-- Call again.
select ok((select 'dropped' = any (pg_temp.names(calls -> 'customers')) from read),
  'given a customer whose booked job was canceled, then they are to call again');
select is((select (select array_agg(x order by x) from unnest(pg_temp.names(calls -> 'customers')) x) from read),
  array['dropped', 'quiet'],
  'given a customer with 2 finished jobs and none for 3 months, then they are to call again; with a job booked, they are not');
select ok((select 'quiet' = any (pg_temp.names(calls -> 'customers'))
                  and not 'recent' = any (pg_temp.names(calls -> 'customers')) from read),
  'given December 22, then a last job on September 22 is quiet and one on September 23 is not');
select ok((select not 'once' = any (pg_temp.names(calls -> 'customers')) from read),
  'given a customer with 1 finished job, then they are not to call again');
select ok((select not 'overdue' = any (pg_temp.names(calls -> 'customers')) from read),
  'given a customer whose only open job should have started yesterday, then they are not to call again');
select is((select jsonb_build_array(x -> 'total', jsonb_array_length(x -> 'customers'),
                                    'n1' = any (pg_temp.names(x -> 'customers')))
             from (select pg_temp.calls('m') as x) t),
  '[101, 100, false]'::jsonb,
  'given more than 100 customers, then the answer has the 100 with the most charged and `total` counts all');
select is(pg_temp.page('c', '2026-10') -> 'call_again', '2'::jsonb,
  'given a past month is asked, then `callAgain` is still today''s count and equals the list''s `total`');

-- Privacy.
select ok((select c::text !~ pg_temp.id('cerased')::text and calls::text !~ pg_temp.id('cerased')::text
                  and pg_temp.total(pg_temp.page('c', '2026-08') -> 'days', 'jobs_done') = 8 from read),
  'given an erased customer, then they are in no list, not in `callAgain`, and their jobs still count in the numbers');
select ok((select c::text !~* '(\+1556|Main St|phone|email)' and calls::text !~* '(Main St|email|address)'
                  and calls::text ~ '\+1556' from read),
  'given `getReturningCustomers`, then it has no phone, email or address; the call again list has the phone and no email or address');
select ok((select pg_temp.page('a', '2026-12', false) -> 'best_customers' = 'null'::jsonb),
  'given a person without `customer.view`, then `best_customers` is null');

create function pg_temp.runs(role text, fn text) returns boolean language sql as $$
  select has_function_privilege(role, to_regprocedure(fn), 'execute')
$$;
select ok(coalesce(pg_temp.runs('jovi_api', 'analytics.returning_customers(uuid,text)'), false)
          and coalesce(pg_temp.runs('jovi_api', 'analytics.call_again(uuid)'), false)
          and (select bool_and(coalesce(not pg_temp.runs(r, f), false))
                 from unnest(array['authenticated', 'anon', 'service_role']) r,
                      unnest(array['analytics.returning_customers(uuid,text)', 'analytics.call_again(uuid)']) f)
          and (select bool_and(coalesce(not pg_temp.runs(r, f), false))
                 from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r,
                      unnest(array['analytics.returning_customers_on(uuid,text,boolean,date)',
                                   'analytics.call_again_on(uuid,date)',
                                   'analytics.customers_to_call(uuid,date)',
                                   'jobs.done_by_customer(uuid,timestamptz)',
                                   'jobs.booked_in(uuid,timestamptz,timestamptz)',
                                   'jobs.customers_with_open_job(uuid)',
                                   'customers.contacts_of(uuid,uuid[])']) f),
  'given the database, then only `jovi_api` can run `analytics.returning_customers` and `analytics.call_again`, and no role can run the inner functions');
select ok(count(*) = 5
          and bool_and(p.prosrc !~* '\m(from|join)\s+(jobs|identity|customers|ledger|dispatch|files|messaging)\.\w+\M(?!\s*\()'),
  'given another module''s schema, then analytics functions call its definer functions and read none of its tables')
  from pg_proc p
 where p.pronamespace = 'analytics'::regnamespace
   and p.proname in ('returning_customers', 'returning_customers_on', 'call_again', 'call_again_on',
                     'customers_to_call');

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
create function pg_temp.asked(month text default '2020-01') returns jsonb language plpgsql as $$
begin
  return analytics.returning_customers(pg_temp.id('a'), month);
exception
  when undefined_function then return jsonb_build_object('error', 'missing');
  when others then return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.asked_calls() returns jsonb language plpgsql as $$
begin
  return analytics.call_again(pg_temp.id('a'));
exception
  when undefined_function then return jsonb_build_object('error', 'missing');
  when others then return jsonb_build_object('error', sqlstate);
end
$$;

select pg_temp.as_caller('olive');
select is(jsonb_build_array(pg_temp.asked() -> 'outcome', pg_temp.asked('2099-01') -> 'outcome'),
  '["ok", "future_month"]'::jsonb,
  'given a month after the current one, then it is refused');
select pg_temp.as_caller('mia');
select is(jsonb_build_array(pg_temp.asked(), pg_temp.asked_calls()), '[{"error": "42501"}, {"error": "42501"}]'::jsonb,
  'given a person with `customer.view` but without `analytics.view_all`, then both are refused');
select pg_temp.as_caller('nat');
select is(jsonb_build_array(pg_temp.asked() -> 'best_customers', pg_temp.asked_calls()),
  '[null, {"error": "42501"}]'::jsonb,
  'given a person who lost `customer.view`, then `bestCustomers` is null and the call again list is refused');
select pg_temp.as_caller('lee');
select is(jsonb_build_array(pg_temp.asked(), pg_temp.asked_calls()),
  '[{"outcome": "not_found"}, {"outcome": "not_found"}]'::jsonb,
  'given a person who is not in the business, or was removed after the token, then both answer not_found');
reset role;
select ok((select a::text !~ (pg_temp.id('g') || 'nine') and pg_temp.total(a -> 'days', 'jobs_done') = 7
                  and not a::text ~ pg_temp.id('rin1')::text from read),
  'given an owner of two businesses, when they ask for one, then no job, money or customer of the other is in the answer');

select * from finish();
rollback;
