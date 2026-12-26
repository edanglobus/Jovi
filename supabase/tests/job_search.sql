-- B24 acceptance: the job list with search and filters (jobs.search_jobs, customers.search_ids,
-- the job indexes). Spec: agent-os/specs/2026-12-14-2130-search-filters
-- The API calls jobs.search_jobs as the role jovi_api with the caller's claims, positional:
--   (business, term, statuses, tech_ids, job_type_ids, customer, methods, min_cents, max_cents,
--    from_at, to_at, after_start, after_id, page_size)
-- It answers jsonb { items: [...], totals: [{ business_id, jobs, amount_cents }] } with up to
-- page_size items. A business the caller is not live in raises 42501 (insufficient_privilege).
-- Dates are in 2031 (no clock needed) except the closed jobs around now().
begin;
-- The helpers below call functions the migration makes; check them when called.
set local check_function_bodies = off;
create extension if not exists pgtap with schema extensions;
select plan(42);

-- Short ids: u('a','10') is a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-000' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- People: Lou owns L, Fay owns F, Tess owns T (Tim and Tam are her techs), Bob owns B, Pia owns
-- X and Y, Dis owns X and was turned off in B. Mike (10) is a tech in L, F and X.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), now()
    from unnest(array['1','2','3','4','5','6','8','9','10','11']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), nm
    from unnest(array['1','2','3','4','5','6','8','9','10','11'],
                array['Lou','Fay','Tess','Tim','Tam','Bob','Pia','Dis','Mike','Ann']) as t(n, nm);

-- Business n with an owner role (every permission), a technician role, two job types.
create function pg_temp.biz(n text, nm text) returns void language plpgsql as $$
begin
  insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (pg_temp.u('b', n), nm, 'America/Chicago', 40);
  insert into identity.roles (id, business_id, key, name) values
    (pg_temp.u('f', n || '1'), pg_temp.u('b', n), 'owner', 'Owner'),
    (pg_temp.u('f', n || '2'), pg_temp.u('b', n), 'technician', 'Technician');
  insert into identity.role_permissions (business_id, role_id, permission_key)
    select pg_temp.u('b', n), pg_temp.u('f', n || '1'), key from identity.permissions
    union all
    select pg_temp.u('b', n), pg_temp.u('f', n || '2'), k
      from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
  insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
    (pg_temp.u('d', n || '1'), pg_temp.u('b', n), 'car_lockout', 'Car lockout', 'car', 30),
    (pg_temp.u('d', n || '2'), pg_temp.u('b', n), 'rekey', 'Rekey', 'key', 60);
end $$;
-- Person `who` in business n as owner ('1') or technician ('2').
create function pg_temp.mem(n text, who text, role text, active boolean default true) returns void
language sql as $$
  insert into identity.memberships (business_id, user_id, role_id, active)
  values (pg_temp.u('b', n), pg_temp.u('a', who), pg_temp.u('f', n || role), active)
$$;
-- Customer k of business n.
create function pg_temp.cust(n text, k text, phone text, nm text) returns void language sql as $$
  insert into customers.customers (id, business_id, phone, name, last_address, job_count)
  values (pg_temp.u('c', n || k), pg_temp.u('b', n), phone, nm, 'Old address', 1)
$$;
-- Job `code` in business n for customer k, type t (1 or 2), held by user `tech` or nobody.
create function pg_temp.job(code text, n text, st text, tech text, t text, k text, addr text,
                            notes text, scheduled timestamptz) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, created_by,
                         created_at, scheduled_at, status, tech_id)
  values (pg_temp.u('e', code), pg_temp.u('b', n), pg_temp.u('c', n || k), pg_temp.u('d', n || t),
          addr, notes, pg_temp.u('a', coalesce(tech, '1')), '2031-01-01 00:00Z', scheduled, st,
          case when tech is null then null else pg_temp.u('a', tech) end)
$$;
-- Walks an accepted job to done, as the status trigger asks.
create function pg_temp.finish(code text, cents bigint, method text, closed timestamptz default null)
returns void language sql as $$
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'done', amount_cents = cents, payment_method = method,
         paid_to = 'tech', tech_percent = 40, tech_share_cents = cents * 40 / 100,
         business_share_cents = cents - cents * 40 / 100,
         closed_at = coalesce(closed, scheduled_at), closed_by = tech_id
   where id = pg_temp.u('e', code);
$$;

select pg_temp.biz(n, nm) from (values ('1', 'L Locks'), ('2', 'F Locks'), ('3', 'T Locks'),
  ('4', 'B Locks'), ('5', 'X Locks'), ('6', 'Y Locks')) v(n, nm);
select pg_temp.mem('1', '1', '1'), pg_temp.mem('1', '10', '2'), pg_temp.mem('2', '2', '1'),
       pg_temp.mem('2', '10', '2'), pg_temp.mem('2', '11', '2'), pg_temp.mem('3', '3', '1'),
       pg_temp.mem('3', '4', '2'), pg_temp.mem('3', '5', '2'), pg_temp.mem('4', '6', '1'),
       pg_temp.mem('5', '8', '1'), pg_temp.mem('5', '9', '1'), pg_temp.mem('5', '10', '2'),
       pg_temp.mem('6', '8', '1'), pg_temp.mem('6', '10', '2'), pg_temp.mem('4', '9', '1', false);
-- L: the plain list and the search. Starts, newest first: 107, 105, 104, 103, 102, 101, 108.
select pg_temp.cust('1', '1', '+15551234567', 'Maria Lopez'), pg_temp.cust('1', '2', '+15559876543', 'Tom Ray');
select pg_temp.job('101', '1', 'new', null, '1', '1', '2100 Ross Ave', null, '2031-03-01 10:00Z');
select pg_temp.job('102', '1', 'new', null, '1', '2', '5 Oak St', 'gate code at side door', '2031-03-02 10:00Z');
select pg_temp.job('103', '1', 'new', null, '1', '2', '7 Pine Rd', '50% deposit', '2031-03-03 10:00Z');
select pg_temp.job('104', '1', 'new', null, '1', '2', '9 Elm Ct', '500 deposit', '2031-03-04 10:00Z');
select pg_temp.job('105', '1', 'new', null, '1', '1', '3 Fir Way', null, '2031-03-05 10:00Z');
select pg_temp.job('106', '1', 'new', null, '1', '1', '2100 Ross Ave', null, '2031-03-06 10:00Z');
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '106');
select pg_temp.job('107', '1', 'accepted', '10', '1', '2', '11 Birch Ln', null, '2031-03-07 10:00Z');
select pg_temp.finish('107', 18000, 'cash');
select pg_temp.job('108', '1', 'accepted', '10', '1', '2', '12 Birch Ln', null, '2031-03-01 08:00Z');
select pg_temp.finish('108', 5000, 'card');

-- F: one group per filter, each in its own month so the groups never mix.
select pg_temp.cust('2', '1', '+15552000001', 'Fran One'), pg_temp.cust('2', '2', '+15552000002', 'Gil Two');
-- statuses (April): 201 new, 202 offered, 203 accepted, 204 on_the_way, 205 arrived, 206 done, 207 canceled
select pg_temp.job('201', '2', 'new', null, '1', '1', '1 A St', null, '2031-04-01 10:00Z');
select pg_temp.job('202', '2', 'offered', null, '1', '1', '2 A St', null, '2031-04-02 10:00Z');
select pg_temp.job('203', '2', 'accepted', '10', '1', '1', '3 A St', null, '2031-04-03 10:00Z');
select pg_temp.job('204', '2', 'accepted', '10', '1', '1', '4 A St', null, '2031-04-04 10:00Z');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '204');
select pg_temp.job('205', '2', 'accepted', '10', '1', '1', '5 A St', null, '2031-04-05 10:00Z');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', '205');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', '205');
select pg_temp.job('206', '2', 'accepted', '10', '1', '1', '6 A St', null, '2031-04-06 10:00Z');
select pg_temp.finish('206', 9000, 'cash');
select pg_temp.job('207', '2', 'new', null, '1', '1', '7 A St', null, '2031-04-07 10:00Z');
update jobs.jobs set status = 'canceled', closed_at = '2031-04-07 11:00Z', closed_by = pg_temp.u('a', '2'),
       cancel_reason = 'Customer called off' where id = pg_temp.u('e', '207');
-- tech + payment + month: 211 Mike cash Feb, 212 Mike cash Jan, 213 Mike card Feb, 214 Ann cash Feb
select pg_temp.job('211', '2', 'accepted', '10', '1', '1', '1 B St', null, '2031-02-10 10:00Z');
select pg_temp.finish('211', 10000, 'cash');
select pg_temp.job('212', '2', 'accepted', '10', '1', '1', '2 B St', null, '2031-01-10 10:00Z');
select pg_temp.finish('212', 10000, 'cash');
select pg_temp.job('213', '2', 'accepted', '10', '1', '1', '3 B St', null, '2031-02-11 10:00Z');
select pg_temp.finish('213', 10000, 'card');
select pg_temp.job('214', '2', 'accepted', '11', '1', '1', '4 B St', null, '2031-02-12 10:00Z');
select pg_temp.finish('214', 10000, 'cash');
-- job types (May): 221 type 1, 222 type 2
select pg_temp.job('221', '2', 'new', null, '1', '1', '1 C St', null, '2031-05-01 10:00Z');
select pg_temp.job('222', '2', 'new', null, '2', '1', '2 C St', null, '2031-05-02 10:00Z');
-- customers (June): 231 customer 1, 232 customer 2
select pg_temp.job('231', '2', 'new', null, '1', '1', '1 D St', null, '2031-06-01 10:00Z');
select pg_temp.job('232', '2', 'new', null, '1', '2', '2 D St', null, '2031-06-02 10:00Z');
-- amounts (July): 241 $40, 242 $50, 243 $300, 244 $301 done; 245 accepted, no amount
select pg_temp.job('241', '2', 'accepted', '10', '1', '1', '1 E St', null, '2031-07-01 10:00Z');
select pg_temp.finish('241', 4000, 'cash');
select pg_temp.job('242', '2', 'accepted', '10', '1', '1', '2 E St', null, '2031-07-02 10:00Z');
select pg_temp.finish('242', 5000, 'cash');
select pg_temp.job('243', '2', 'accepted', '10', '1', '1', '3 E St', null, '2031-07-03 10:00Z');
select pg_temp.finish('243', 30000, 'cash');
select pg_temp.job('244', '2', 'accepted', '10', '1', '1', '4 E St', null, '2031-07-04 10:00Z');
select pg_temp.finish('244', 30100, 'cash');
select pg_temp.job('245', '2', 'accepted', '10', '1', '1', '5 E St', null, '2031-07-05 10:00Z');
-- from and to (August 1st): 251 before from, 252 at from, 253 after, 254 at to
select pg_temp.job('251', '2', 'new', null, '1', '1', '1 F St', null, '2031-08-01 09:59:59Z');
select pg_temp.job('252', '2', 'new', null, '1', '1', '2 F St', null, '2031-08-01 10:00:00Z');
select pg_temp.job('253', '2', 'new', null, '1', '1', '3 F St', null, '2031-08-01 11:00:00Z');
select pg_temp.job('254', '2', 'new', null, '1', '1', '4 F St', null, '2031-08-01 12:00:00Z');
-- search and filters together (September): 261 Cedar done cash, 262 Cedar open, 263 Main done cash
select pg_temp.job('261', '2', 'accepted', '10', '1', '1', '9 Cedar Park', null, '2031-09-01 10:00Z');
select pg_temp.finish('261', 7000, 'cash');
select pg_temp.job('262', '2', 'new', null, '1', '1', '8 Cedar Park', null, '2031-09-02 10:00Z');
select pg_temp.job('263', '2', 'accepted', '10', '1', '1', '1 Main St', null, '2031-09-03 10:00Z');
select pg_temp.finish('263', 7000, 'cash');

-- T: a tech's own list, open and closed jobs around now().
select pg_temp.cust('3', '1', '+15551234567', 'Maria Lopez'), pg_temp.cust('3', '2', '+15558889999', 'Tam Client'),
       pg_temp.cust('3', '3', '+15552223344', 'Zara Newman'), pg_temp.cust('3', '4', '+15553334455', 'Old Owen'),
       pg_temp.cust('3', '5', '+15554445566', 'Edge Eve');
select pg_temp.job('301', '3', 'accepted', '4', '1', '1', '2100 Ross Ave', null, '2031-10-01 10:00Z');
select pg_temp.job('302', '3', 'accepted', '5', '1', '2', '8 Cedar Dr', null, '2031-10-02 10:00Z');
select pg_temp.job('303', '3', 'offered', null, '1', '1', '2100 Ross Ave', null, '2031-10-03 10:00Z');
select pg_temp.job('304', '3', 'accepted', '4', '1', '3', '1 Fresh St', 'spare key in lockbox', now() - interval '3 hours');
select pg_temp.finish('304', 6000, 'cash', now() - interval '1 minute');
select pg_temp.job('305', '3', 'accepted', '4', '1', '4', '1 Stale St', null, now() - interval '26 hours');
select pg_temp.finish('305', 6000, 'cash', now() - interval '25 hours');
select pg_temp.job('306', '3', 'accepted', '4', '1', '5', '1 Edge Rd', null, now() - interval '25 hours');
select pg_temp.finish('306', 6000, 'cash', now() - interval '24 hours');

-- B: the same customer phone, name and address as in L, for the isolation tests.
select pg_temp.cust('4', '1', '+15551234567', 'Maria Lopez');
select pg_temp.job('401', '4', 'new', null, '1', '1', '2100 Ross Ave', null, '2031-03-03 10:00Z');
-- X (Pia and Dis) and Y (Pia): one done job each, different amounts.
select pg_temp.cust('5', '1', '+15555000001', 'Xena'), pg_temp.cust('6', '1', '+15556000001', 'Yves');
select pg_temp.job('501', '5', 'accepted', '10', '1', '1', '1 X St', null, '2031-11-01 10:00Z');
select pg_temp.finish('501', 1000, 'cash');
select pg_temp.job('601', '6', 'accepted', '10', '1', '1', '1 Y St', null, '2031-11-02 10:00Z');
select pg_temp.finish('601', 2000, 'card');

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
-- The search with every filter left out unless named.
create function pg_temp.s(biz text default null, term text default null, statuses text[] default null,
    techs text[] default null, types text[] default null, cust text default null,
    methods text[] default null, min_c integer default null, max_c integer default null,
    from_at timestamptz default null, to_at timestamptz default null,
    after_start timestamptz default null, after_id text default null, size integer default 50)
returns jsonb language plpgsql as $$
begin
  return jobs.search_jobs(
    case when biz is null then null else pg_temp.u('b', biz) end, term, statuses,
    (select array_agg(pg_temp.u('a', t)) from unnest(techs) t),
    (select array_agg(pg_temp.u('d', t)) from unnest(types) t),
    case when cust is null then null else pg_temp.u('c', cust) end, methods, min_c, max_c,
    from_at, to_at, after_start,
    case when after_id is null then null else pg_temp.u('e', after_id) end, size);
exception when undefined_function then
  return jsonb_build_object('error', sqlerrm);
end
$$;
-- The last three digits of each job id, in list order.
create function pg_temp.ids(answer jsonb) returns text language sql as $$
  select case when answer ? 'error' then 'ERROR ' || (answer ->> 'error')
    else coalesce((select string_agg(right(i.value ->> 'id', 3), ',' order by i.ordinality)
                     from jsonb_array_elements(answer -> 'items') with ordinality i(value, ordinality)), '') end
$$;
-- A field of one job in the answer.
create function pg_temp.field(answer jsonb, code text, key text) returns text language sql as $$
  select i.value ->> key from jsonb_array_elements(answer -> 'items') i
   where right(i.value ->> 'id', 3) = code
$$;

-- The ids customers.search_ids finds (null while the function is missing).
create function pg_temp.sids(business uuid, term text, digits text) returns uuid[] language plpgsql as $$
begin
  return coalesce((select array_agg(id) from customers.search_ids(business, term, digits) id), '{}');
exception when undefined_function then
  return null;
end
$$;

-- Schema (run as the owner of the database).
select has_index('jobs', 'jobs', 'jobs_business_tech_start', 'Given the migration, when it ran, then jobs.jobs has the tech list index');
select has_index('jobs', 'jobs', 'jobs_customer_start', 'Given the migration, when it ran, then jobs.jobs has the customer history index');
select is(
  (select case when to_regprocedure('jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz, timestamptz, text[], timestamptz, timestamptz, boolean)') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz, timestamptz, text[], timestamptz, timestamptz, boolean)') is null
       or has_function_privilege(r, to_regprocedure('jobs.search_jobs(uuid, text, text[], uuid[], uuid[], uuid, text[], integer, integer, timestamptz, timestamptz, timestamptz, uuid, integer, text[], integer[], integer[], timestamptz, timestamptz, text[], timestamptz, timestamptz, boolean)')::oid, 'EXECUTE')),
  'jovi_api',
  'Given the migration, when it ran, then only jovi_api may call jobs.search_jobs'
);
select is(
  (select case when to_regprocedure('customers.search_ids(uuid, text, text)') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('customers.search_ids(uuid, text, text)') is null
       or has_function_privilege(r, to_regprocedure('customers.search_ids(uuid, text, text)')::oid, 'EXECUTE')),
  'none',
  'Given the migration, when it ran, then no API role may call customers.search_ids directly'
);

-- customers.search_ids (called as the database owner, as the definer function does).
select is(
  pg_temp.sids(pg_temp.u('b', '1'), 'LOP', null),
  array[pg_temp.u('c', '11')],
  'Given a customer named "Maria Lopez", when her name is searched with "LOP", then her id comes back (case does not matter)'
);
select is(
  pg_temp.sids(pg_temp.u('b', '1'), '555-12 34', '5551234'),
  array[pg_temp.u('c', '11')],
  'Given a customer with phone +15551234567, when the digits 5551234 are searched, then her id comes back'
);
select is(
  pg_temp.sids(pg_temp.u('b', '1'), '%', null) || pg_temp.sids(pg_temp.u('b', '1'), '_', null),
  '{}'::uuid[],
  'Given a term of % or _, when customers are searched, then it is matched as text, not as "anything"'
);
select is(
  pg_temp.sids(pg_temp.u('b', '4'), 'tom', null),
  '{}'::uuid[],
  'Given a term that matches a customer of another business, when one business is searched, then that customer does not come back'
);

select pg_temp.as_caller(pg_temp.u('a', '1'));
-- List
select is(
  pg_temp.ids(pg_temp.s(biz => '1')),
  '107,105,104,103,102,101,108',
  'Given an owner with jobs, when they search with no filters, then they get their business''s live jobs newest start first'
);
select is(
  (select pg_temp.ids(p1) || '|' || pg_temp.ids(p2)
     from (select pg_temp.s(biz => '1', size => 3) p1) a,
          lateral (select pg_temp.s(biz => '1', size => 5,
                     after_start => (p1 -> 'items' -> 2 ->> 'start')::timestamptz,
                     after_id => right(p1 -> 'items' -> 2 ->> 'id', 3)) p2) b),
  '107,105,104|103,102,101,108',
  'Given jobs on two pages, when the second page is read after the last job of the first, then no job is twice or missing'
);
select is(
  pg_temp.ids(pg_temp.s(biz => '1')) || '|' || (pg_temp.s(biz => '1') #>> '{totals,0,jobs}'),
  '107,105,104,103,102,101,108|7',
  'Given a deleted job, when the owner searches, then it is not in the list or the totals'
);
select is(
  pg_temp.field(pg_temp.s(biz => '1'), '107', 'amount_cents') || ','
    || pg_temp.field(pg_temp.s(biz => '1'), '107', 'payment_method') || ','
    || coalesce(pg_temp.field(pg_temp.s(biz => '1'), '105', 'amount_cents'), 'null') || ','
    || coalesce(pg_temp.field(pg_temp.s(biz => '1'), '105', 'payment_method'), 'null'),
  '18000,cash,null,null',
  'Given a done job, when it is listed, then it shows its amount and payment method; a job not done shows null for both'
);
select is(
  (pg_temp.s(biz => '1', size => 2) #>> '{totals,0,jobs}') || ',' || (pg_temp.s(biz => '1', size => 2) #>> '{totals,0,amount_cents}')
    || ',' || jsonb_array_length(pg_temp.s(biz => '1', size => 2) -> 'items'),
  '7,23000,2',
  'Given matching jobs on two pages, when the first page is read, then totals counts every matching job and sums the done amounts of every page'
);
-- Search
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '1234')), '105,101',
  'Given a customer with phone +15551234567, when the owner searches "1234", then that customer''s jobs are found');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '555-12 34')), '105,101',
  'Given a customer with phone +15551234567, when the owner searches "555-12 34", then that customer''s jobs are found (only digits count)');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '123')), '',
  'Given a search of 3 digits, when it runs, then it does not match phones (it may still match names, addresses and notes)');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => 'lop')), '105,101',
  'Given a customer named "Maria Lopez", when the owner searches "lop", then her jobs are found (case does not matter)');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => 'ross')), '101',
  'Given a job at "2100 Ross Ave", when the owner searches "ross", then the job is found');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => 'side door')), '102',
  'Given a job with notes "gate code at side door", when the owner searches "side door", then the job is found');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '50%')), '103',
  'Given a search "50%", when it runs, then % is matched as text, not as "anything"');

select pg_temp.as_caller(pg_temp.u('a', '2'));
-- Filters (F). Each group sits in its own month, so the month is part of the filter.
select is(pg_temp.ids(pg_temp.s(biz => '2', techs => array['10'], methods => array['cash'],
    from_at => '2031-02-01Z', to_at => '2031-03-01Z')), '211',
  'Given done jobs of two techs paid in cash and card in two months, when the owner filters tech + cash + this month, then only jobs matching all three come back');
select is(pg_temp.ids(pg_temp.s(biz => '2', statuses => array['done', 'canceled'],
    from_at => '2031-04-01Z', to_at => '2031-05-01Z')), '207,206',
  'Given jobs in every status, when the owner filters statuses done and canceled, then only those come back');
select is(pg_temp.ids(pg_temp.s(biz => '2', types => array['21'],
    from_at => '2031-05-01Z', to_at => '2031-06-01Z')), '221',
  'Given jobs of two job types, when the owner filters one job type, then only its jobs come back');
select is(pg_temp.ids(pg_temp.s(biz => '2', cust => '22',
    from_at => '2031-06-01Z', to_at => '2031-07-01Z')), '232',
  'Given jobs of two customers, when the owner filters one customerId, then only that customer''s jobs come back');
select is(pg_temp.ids(pg_temp.s(biz => '2', min_c => 5000, max_c => 30000,
    from_at => '2031-07-01Z', to_at => '2031-08-01Z')), '243,242',
  'Given done jobs of $40, $50, $300 and $301, when the owner filters 5000 to 30000 cents, then only the $50 and $300 jobs come back, and jobs not done never match an amount filter');
select is(pg_temp.ids(pg_temp.s(biz => '2', from_at => '2031-08-01 10:00Z', to_at => '2031-08-01 12:00Z')), '253,252',
  'Given jobs starting before, at and after from, and at to, when the owner filters from and to, then only jobs starting at or after from and before to come back');
select is(pg_temp.ids(pg_temp.s(biz => '2', term => 'cedar', statuses => array['done'], methods => array['cash'],
    from_at => '2031-09-01Z', to_at => '2031-10-01Z')), '261',
  'Given a search and filters together, when they run, then only jobs matching the search and every filter come back');

-- Permissions
select pg_temp.as_caller(pg_temp.u('a', '4'));
select is(pg_temp.ids(pg_temp.s()), '301,304,306,305',
  'Given a tech, when they search with no filters, then they get only jobs they hold, never another tech''s or one only offered to them');
select is(
  pg_temp.ids(pg_temp.s(techs => array['5'])) || '|' || pg_temp.ids(pg_temp.s(term => '8889999')),
  '|',
  'Given a tech, when they search another tech''s id or a phone of another tech''s customer, then they get none of that tech''s jobs'
);
select is(
  pg_temp.ids(pg_temp.s()) || ' ' || coalesce(pg_temp.field(pg_temp.s(), '304', 'customer_name'), 'null')
    || ',' || coalesce(pg_temp.field(pg_temp.s(), '304', 'address'), 'null')
    || ',' || coalesce(pg_temp.field(pg_temp.s(), '305', 'customer_name'), 'null')
    || ',' || coalesce(pg_temp.field(pg_temp.s(), '306', 'address'), 'null'),
  '301,304,306,305 null,null,null,null',
  'Given a tech closed a job a minute ago, when they list their jobs, then the row shows with customer name and address null'
);
select is(
  pg_temp.ids(pg_temp.s(term => 'Zara')) || '|' || pg_temp.ids(pg_temp.s(term => '2223344'))
    || '|' || pg_temp.ids(pg_temp.s(term => 'fresh')) || '|' || pg_temp.ids(pg_temp.s(term => 'lockbox')),
  '|||',
  'Given that job, when they search its customer''s name, phone digits, address or notes, then it is not found'
);
select is(
  pg_temp.field(pg_temp.s(), '301', 'customer_name') || ',' || pg_temp.field(pg_temp.s(), '301', 'address')
    || '|' || pg_temp.ids(pg_temp.s(term => 'ross')),
  'Maria Lopez,2100 Ross Ave|301',
  'Given a tech''s open job, when they list or search it, then name and address show as today'
);
-- Tim's role loses job.update_status (the live action for working own jobs); he still holds jobs.
reset role;
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.u('f', '32') and permission_key = 'job.update_status';
select pg_temp.as_caller(pg_temp.u('a', '4'));
select is(
  pg_temp.ids(pg_temp.s()) || '|' || jsonb_array_length(pg_temp.s() -> 'totals'),
  '|0',
  'Given a tech whose role no longer holds job.update_status, when they search, then they get none of the jobs they hold (a live action, not just membership)'
);
reset role;
update identity.role_permissions set deleted_at = null
 where role_id = pg_temp.u('f', '32') and permission_key = 'job.update_status';
select pg_temp.as_caller(pg_temp.u('a', '3'));
select is(
  pg_temp.field(pg_temp.s(), '304', 'customer_name') || ',' || pg_temp.field(pg_temp.s(), '304', 'address')
    || '|' || pg_temp.ids(pg_temp.s(term => 'Zara')) || '|' || pg_temp.ids(pg_temp.s(term => 'lockbox')),
  'Zara Newman,1 Fresh St|304|304',
  'Given that job, when the owner lists or searches it, then name and address show and it is found'
);

select pg_temp.as_caller(pg_temp.u('a', '1'));
select is(
  pg_temp.ids(pg_temp.s(term => 'ross')) || '|' || pg_temp.ids(pg_temp.s(term => 'lop', statuses => array['new']))
    || '|' || (select string_agg(t ->> 'business_id', ',') from jsonb_array_elements(pg_temp.s() -> 'totals') t),
  '101|105,101|' || pg_temp.u('b', '1'),
  'Given a user of business A, when they search with or without filters, then they never get a job or a total of business B'
);
select ok(
  pg_temp.fails_with(format('select pg_temp.s(biz => %L)', '4'), '42501'),
  'Given a user of business A, when they search with businessId of business B, then the database refuses (42501)'
);

select pg_temp.as_caller(pg_temp.u('a', '8'));
select is(
  pg_temp.ids(pg_temp.s()) || '|' || jsonb_array_length(pg_temp.s() -> 'totals') || '|'
    || (select string_agg((t ->> 'business_id') || '=' || (t ->> 'amount_cents'), ',' order by t ->> 'business_id')
          from jsonb_array_elements(pg_temp.s() -> 'totals') t),
  '601,501|2|' || pg_temp.u('b', '5') || '=1000,' || pg_temp.u('b', '6') || '=2000',
  'Given a person active in two businesses, when they search with no businessId, then jobs of both come in one list and totals has one line per business, never added together'
);
select is(
  pg_temp.ids(pg_temp.s(biz => '6')) || '|' || jsonb_array_length(pg_temp.s(biz => '6') -> 'totals')
    || '|' || (pg_temp.s(biz => '6') #>> '{totals,0,amount_cents}'),
  '601|1|2000',
  'Given a person active in two businesses, when they search with one businessId, then only that business''s jobs and totals come back'
);
select pg_temp.as_caller(pg_temp.u('a', '9'));
select is(
  pg_temp.ids(pg_temp.s()) || '|' || pg_temp.ids(pg_temp.s(term => 'ross')),
  '501|',
  'Given a person disabled in business B and active in A, when they search, then no job of B comes back'
);

-- B580: the quote of an open job. Spec: agent-os/specs/2026-12-24-0910-customers-last-served
reset role;
-- Quin (20) owns 7 and, without customer.view, 9. Rio (21) holds a job in 8 with customer.view.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), now() from unnest(array['20', '21']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), 'User ' || n from unnest(array['20', '21']) n;
select pg_temp.biz(n, 'Q' || n) from unnest(array['7', '8', '9']) n;
select pg_temp.mem('7', '20', '1'), pg_temp.mem('9', '20', '1'), pg_temp.mem('8', '21', '2');
insert into identity.role_permissions (business_id, role_id, permission_key)
  values (pg_temp.u('b', '8'), pg_temp.u('f', '82'), 'customer.view');
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.u('f', '91') and permission_key = 'customer.view';
select pg_temp.cust('7', '1', '+15557000001', 'Quote One'), pg_temp.cust('8', '1', '+15558000001', 'Quote Two'),
       pg_temp.cust('9', '1', '+15559000001', 'Quote Three');
-- 701 open quoted, 702 open no quote, 703 done, 704 canceled (both quoted), 705 quoted $0.
select pg_temp.job('701', '7', 'new', null, '1', '1', '1 Q St', 'gate code 1', '2031-03-05 10:00Z');
select pg_temp.job('702', '7', 'new', null, '1', '1', '1 Q St', null, '2031-03-04 10:00Z');
select pg_temp.job('703', '7', 'accepted', '20', '1', '1', '1 Q St', null, '2031-03-03 10:00Z');
select pg_temp.job('704', '7', 'new', null, '1', '1', '1 Q St', null, '2031-03-02 10:00Z');
select pg_temp.job('705', '7', 'new', null, '1', '1', '1 Q St', null, '2031-03-01 10:00Z');
select pg_temp.job('801', '8', 'accepted', '21', '1', '1', '1 Q St', 'gate code 8', '2031-03-01 10:00Z');
select pg_temp.job('901', '9', 'new', null, '1', '1', '1 Q St', 'gate code 9', '2031-03-01 10:00Z');
update jobs.jobs set quoted_price_cents = 13000
 where id in (pg_temp.u('e', '701'), pg_temp.u('e', '703'), pg_temp.u('e', '704'), pg_temp.u('e', '801'),
              pg_temp.u('e', '901'));
update jobs.jobs set quoted_price_cents = 0 where id = pg_temp.u('e', '705');
select pg_temp.finish('703', 18500, 'cash');
update jobs.jobs set status = 'canceled', closed_at = '2031-03-02 11:00Z', closed_by = pg_temp.u('a', '20'),
       cancel_reason = 'Customer called off' where id = pg_temp.u('e', '704');

-- A field of one row: 'missing' when the row has no such key, 'null' when it is null.
create function pg_temp.has(answer jsonb, code text, key text) returns text language sql as $$
  select coalesce(
    (select case when not (i ? key) then 'missing' else coalesce(i ->> key, 'null') end
       from jsonb_array_elements(answer -> 'items') i where right(i ->> 'id', 3) = code), 'no row')
$$;

select pg_temp.as_caller(pg_temp.u('a', '20'));
select is(
  (select string_agg(pg_temp.has(pg_temp.s(biz => '7'), c, 'quoted_price_cents'), ',' order by c)
     from unnest(array['701', '702', '703', '704']) c),
  '13000,null,null,null',
  'Given an open job quoted $130, when the owner lists jobs, then `quotedPriceCents` is 13000; with no quote, and on a done or canceled job, it is null'
);
select is(
  pg_temp.has(pg_temp.s(biz => '7'), '705', 'quoted_price_cents'),
  '0',
  'Given a quote of $0 on an open job, then `quotedPriceCents` is 0, not null'
);
select is(
  (select pg_temp.has(a, '901', 'quoted_price_cents') || '|' || pg_temp.has(a, '901', 'notes')
     from (select pg_temp.s(biz => '9', cust => '91') a) x)
  || ' ' || (select coalesce(string_agg(v, '|'), '') from (
       select pg_temp.has(pg_temp.s(biz => '8', cust => '81'), '801', k) v
         from pg_temp.as_caller(pg_temp.u('a', '21')), unnest(array['quoted_price_cents', 'notes']) k) y),
  '13000|null null|null',
  'Given a member with `customer.view` and no `job.view_all`, then both are null on their own job; given `job.view_all` and no `customer.view`, then the quote shows and `notes` is null'
);

select * from finish();
rollback;
