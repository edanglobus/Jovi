-- B25 acceptance: the customers list and the customer card (customers.search, customers.by_id,
-- jobs.customer_spent). Spec: agent-os/specs/2026-12-15-0157-customer-history
-- The API calls both as the role jovi_api with the caller's claims, positional:
--   customers.search(business, term, digits, after_created, after_id, page_size)
--   customers.by_id(business, customer)
-- search answers jsonb { items: [{ id, business_id, name, phone, past_job_count, spent_cents,
-- created_at }], total } with up to page_size items, newest customer first. `digits` is the digits
-- of the term when it has 4 or more, else null (the API makes it). A business the caller has no
-- live customer.view in raises 42501 when named; with business null it is left out.
-- B105 (agent-os/specs/2026-12-15-0555-web-customers): each item also has last_address and
-- last_job ({ start, job_type } of the newest live job in its business by start, or null), read
-- through jobs.customer_last_job(business, ids).
-- by_id answers { outcome: 'found', id, business_id, phone, name, last_address, job_count, email,
-- spent_cents, last_job, created_at } (the last three as search answers them, B502) or
-- { outcome: 'not_found' }. Dates are in 2031 (no clock needed) except the closed jobs around now().
begin;
-- The helpers below call functions the migration makes; check them when called.
set local check_function_bodies = off;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- Short ids: u('a','10') is a user, 'b' business, 'c' customer, 'd' job type, 'e' job, 'f' role.
create function pg_temp.u(kind text, n text) returns uuid language sql as $$
  select ('00000000-0000-0000-000' || kind || '-' || lpad(n, 12, '0'))::uuid
$$;

-- People: Lou owns L, Mike (10) is its tech, Bob owns B, Dis owns X and was turned off in B,
-- Pia owns X and Y, Tess owns T and Tim (4) is her tech. Rae (11) owns R and is an owner in L (B105).
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), now()
    from unnest(array['1','3','4','6','8','9','10','11']) n;
insert into identity.users (id, phone, name)
  select pg_temp.u('a', n), '+1555000' || lpad(n, 4, '0'), nm
    from unnest(array['1','3','4','6','8','9','10','11'],
                array['Lou','Tess','Tim','Bob','Pia','Dis','Mike','Rae']) as t(n, nm);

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
    (pg_temp.u('d', n || '1'), pg_temp.u('b', n), 'car_lockout', 'Car lockout', 'car', 30);
end $$;
create function pg_temp.mem(n text, who text, role text, active boolean default true) returns void
language sql as $$
  insert into identity.memberships (business_id, user_id, role_id, active)
  values (pg_temp.u('b', n), pg_temp.u('a', who), pg_temp.u('f', n || role), active)
$$;
-- Customer k of business n, made at `made`, with a last address and a job count.
create function pg_temp.cust(n text, k text, phone text, nm text, addr text, made timestamptz,
                             jobs integer default 0) returns void language sql as $$
  insert into customers.customers (id, business_id, phone, name, last_address, job_count, created_at)
  values (pg_temp.u('c', n || k), pg_temp.u('b', n), phone, nm, addr, jobs, made)
$$;
create function pg_temp.job(code text, n text, st text, tech text, k text, addr text,
                            scheduled timestamptz) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by,
                         created_at, scheduled_at, status, tech_id)
  values (pg_temp.u('e', code), pg_temp.u('b', n), pg_temp.u('c', n || k), pg_temp.u('d', n || '1'),
          addr, pg_temp.u('a', coalesce(tech, '1')), '2031-01-01 00:00Z', scheduled, st,
          case when tech is null then null else pg_temp.u('a', tech) end)
$$;
create function pg_temp.finish(code text, cents bigint, closed timestamptz default null)
returns void language sql as $$
  update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'arrived' where id = pg_temp.u('e', code);
  update jobs.jobs set status = 'done', amount_cents = cents, payment_method = 'cash',
         paid_to = 'tech', tech_percent = 40, tech_share_cents = cents * 40 / 100,
         business_share_cents = cents - cents * 40 / 100,
         closed_at = coalesce(closed, scheduled_at), closed_by = tech_id
   where id = pg_temp.u('e', code);
$$;

select pg_temp.biz(n, nm) from (values ('1', 'L Locks'), ('3', 'T Locks'), ('4', 'B Locks'),
  ('5', 'X Locks'), ('6', 'Y Locks'), ('7', 'R Locks')) v(n, nm);
select pg_temp.mem('1', '1', '1'), pg_temp.mem('1', '10', '2'), pg_temp.mem('3', '3', '1'),
       pg_temp.mem('3', '4', '2'), pg_temp.mem('4', '6', '1'), pg_temp.mem('4', '9', '1', false),
       pg_temp.mem('5', '8', '1'), pg_temp.mem('5', '9', '1'), pg_temp.mem('6', '8', '1'),
       pg_temp.mem('7', '11', '1'), pg_temp.mem('1', '11', '1');

-- L, newest customer first: 11 Maria, 12 Tom, 13 "50% Club", 14 "500 Club"; 15 Erin is erased.
select pg_temp.cust('1', '1', '+15551234567', 'Maria Lopez', '2100 Ross Ave', '2031-01-05 10:00Z', 4),
       pg_temp.cust('1', '2', '+15559876543', 'Tom Ray', '5 Oak St', '2031-01-04 10:00Z', 2),
       pg_temp.cust('1', '3', '+15550000003', '50% Club', '7 Pine Rd', '2031-01-03 10:00Z'),
       pg_temp.cust('1', '4', '+15550000004', '500 Club', '9 Elm Ct', '2031-01-02 10:00Z'),
       pg_temp.cust('1', '5', '+15557770000', 'Erin Erased', '3 Fir Way', '2031-01-01 10:00Z');
update customers.customers set deleted_at = now() where id = pg_temp.u('c', '15');
-- Maria: done 18000 and 4550, a canceled job, an open job, and a deleted done job of 9900.
select pg_temp.job('101', '1', 'accepted', '10', '1', '2100 Ross Ave', '2031-03-01 10:00Z');
select pg_temp.finish('101', 18000);
select pg_temp.job('102', '1', 'accepted', '10', '1', '2100 Ross Ave', '2031-03-02 10:00Z');
select pg_temp.finish('102', 4550);
select pg_temp.job('103', '1', 'new', null, '1', '2100 Ross Ave', '2031-03-03 10:00Z');
update jobs.jobs set status = 'canceled', closed_at = '2031-03-03 11:00Z', closed_by = pg_temp.u('a', '1'),
       cancel_reason = 'Customer called off' where id = pg_temp.u('e', '103');
select pg_temp.job('104', '1', 'new', null, '1', '2100 Ross Ave', '2031-03-04 10:00Z');
select pg_temp.job('105', '1', 'accepted', '10', '1', '2100 Ross Ave', '2031-03-05 10:00Z');
select pg_temp.finish('105', 9900);
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '105');
-- Tom: a done job of 7000 and a deleted done job of 3000.
select pg_temp.job('111', '1', 'accepted', '10', '2', '5 Oak St', '2031-03-06 10:00Z');
select pg_temp.finish('111', 7000);
select pg_temp.job('112', '1', 'accepted', '10', '2', '5 Oak St', '2031-03-07 10:00Z');
select pg_temp.finish('112', 3000);
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '112');
-- The jobs and the customer counts were written above; keep Maria's count at 4 as the spec says.
update customers.customers set job_count = 4 where id = pg_temp.u('c', '11');

-- B: the same phone, name and address as Maria in L.
select pg_temp.cust('4', '1', '+15551234567', 'Maria Lopez', '2100 Ross Ave', '2031-01-06 10:00Z', 1);
-- X (Pia and Dis) and Y (Pia): the same person, one done job each, different amounts.
select pg_temp.cust('5', '1', '+15555000001', 'Xena', '1 X St', '2031-02-02 10:00Z', 1),
       pg_temp.cust('6', '1', '+15555000001', 'Yves', '1 Y St', '2031-02-01 10:00Z', 1);
select pg_temp.job('501', '5', 'accepted', '10', '1', '1 X St', '2031-11-01 10:00Z');
select pg_temp.finish('501', 1000);
select pg_temp.job('601', '6', 'accepted', '10', '1', '1 Y St', '2031-11-02 10:00Z');
select pg_temp.finish('601', 2000);
-- T: Tim's own jobs around now(): Zara closed a minute ago, Owen closed 25 hours ago.
select pg_temp.cust('3', '1', '+15552223344', 'Zara Newman', '1 Fresh St', '2031-01-01 10:00Z', 1),
       pg_temp.cust('3', '2', '+15553334455', 'Old Owen', '1 Stale St', '2031-01-02 10:00Z', 1);
select pg_temp.job('301', '3', 'accepted', '4', '1', '1 Fresh St', now() - interval '3 hours');
select pg_temp.finish('301', 6000, now() - interval '1 minute');
select pg_temp.job('302', '3', 'accepted', '4', '2', '1 Stale St', now() - interval '26 hours');
select pg_temp.finish('302', 6000, now() - interval '25 hours');

-- B105. B's Maria gets a job newer than any of L's: L's rows must never show it.
select pg_temp.job('401', '4', 'new', null, '1', '2100 Ross Ave', '2031-12-31 10:00Z');
-- R: job types Lockout and Rekey besides Car lockout.
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.u('d', '72'), pg_temp.u('b', '7'), 'lockout', 'Lockout', 'key', 30),
  (pg_temp.u('d', '73'), pg_temp.u('b', '7'), 'rekey', 'Rekey', 'key', 30);
-- 71 Ann (no address): done Lockout Dec 11, canceled Rekey Dec 15. 72 Gus: only a deleted job.
-- 73 Liv: a live Lockout Dec 1 and a newer deleted job. 74 Ned: no job.
select pg_temp.cust('7', '1', '+15556000001', 'Ann Null', null, '2031-02-10 10:00Z', 2),
       pg_temp.cust('7', '2', '+15556000002', 'Gus Gone', '8 Gone St', '2031-02-09 10:00Z', 1),
       pg_temp.cust('7', '3', '+15556000003', 'Liv Live', '6 Live St', '2031-02-08 10:00Z', 2),
       pg_temp.cust('7', '4', '+15556000004', 'Ned None', '4 None St', '2031-02-07 10:00Z');
select pg_temp.job('701', '7', 'accepted', '11', '1', '1 R St', '2031-12-11 10:00Z');
select pg_temp.finish('701', 12000);
select pg_temp.job('702', '7', 'new', null, '1', '1 R St', '2031-12-15 10:00Z');
update jobs.jobs set status = 'canceled', closed_at = '2031-12-15 11:00Z', closed_by = pg_temp.u('a', '11'),
       cancel_reason = 'Customer called off' where id = pg_temp.u('e', '702');
select pg_temp.job('703', '7', 'new', null, '2', '8 Gone St', '2031-12-20 10:00Z');
select pg_temp.job('704', '7', 'new', null, '3', '6 Live St', '2031-12-01 10:00Z');
select pg_temp.job('705', '7', 'new', null, '3', '6 Live St', '2031-12-20 10:00Z');
update jobs.jobs set deleted_at = now() where id in (pg_temp.u('e', '703'), pg_temp.u('e', '705'));
update jobs.jobs set job_type_id = pg_temp.u('d', '72') where id in (pg_temp.u('e', '701'), pg_temp.u('e', '704'));
update jobs.jobs set job_type_id = pg_temp.u('d', '73') where id = pg_temp.u('e', '702');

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
-- The list with the term's digits worked out as the API does (4 or more digits, else null).
create function pg_temp.s(biz text default null, term text default null,
    after_created timestamptz default null, after_id text default null, size integer default 50)
returns jsonb language plpgsql as $$
declare d text := regexp_replace(coalesce(term, ''), '\D', '', 'g');
begin
  return customers.search(
    case when biz is null then null else pg_temp.u('b', biz) end, term,
    case when length(d) >= 4 then d end, after_created,
    case when after_id is null then null else pg_temp.u('c', after_id) end, size);
exception when undefined_function then
  return jsonb_build_object('error', sqlerrm);
end
$$;
-- The last two digits of each customer id, in list order.
create function pg_temp.ids(answer jsonb) returns text language sql as $$
  select case when answer ? 'error' then 'ERROR ' || (answer ->> 'error')
    else coalesce((select string_agg(right(i.value ->> 'id', 2), ',' order by i.ordinality)
                     from jsonb_array_elements(answer -> 'items') with ordinality i(value, ordinality)), '') end
$$;
create function pg_temp.field(answer jsonb, code text, key text) returns text language sql as $$
  select i.value ->> key from jsonb_array_elements(answer -> 'items') i
   where right(i.value ->> 'id', 2) = code
$$;
-- A customer's last_job as "YYYY-MM-DD HH:MI job type" (UTC), 'null' when null, 'missing' when
-- the item has no last_job key.
create function pg_temp.last_job(answer jsonb, code text) returns text language sql as $$
  select case when not (i.value ? 'last_job') then 'missing'
    when jsonb_typeof(i.value -> 'last_job') = 'null' then 'null'
    else to_char((i.value #>> '{last_job,start}')::timestamptz at time zone 'UTC', 'YYYY-MM-DD HH24:MI')
         || ' ' || (i.value #>> '{last_job,job_type}') end
    from jsonb_array_elements(answer -> 'items') i
   where right(i.value ->> 'id', 2) = code
$$;
create function pg_temp.card(biz text, cust text) returns jsonb language plpgsql as $$
begin
  return customers.by_id(pg_temp.u('b', biz), pg_temp.u('c', cust));
exception when undefined_function then
  return jsonb_build_object('error', sqlerrm);
end
$$;

-- Schema (run as the owner of the database).
select is(
  (select case when to_regprocedure('customers.search(uuid, text, text, timestamptz, uuid, integer, boolean)') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('customers.search(uuid, text, text, timestamptz, uuid, integer, boolean)') is null
       or has_function_privilege(r, to_regprocedure('customers.search(uuid, text, text, timestamptz, uuid, integer, boolean)')::oid, 'EXECUTE')),
  'jovi_api',
  'Given the migration, when it ran, then only jovi_api may call customers.search'
);
select is(
  (select case when to_regprocedure('customers.by_id(uuid, uuid)') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('customers.by_id(uuid, uuid)') is null
       or has_function_privilege(r, to_regprocedure('customers.by_id(uuid, uuid)')::oid, 'EXECUTE')),
  'jovi_api',
  'Given the migration, when it ran, then only jovi_api may call customers.by_id'
);
select is(
  (select case when to_regprocedure('jobs.customer_spent(uuid, uuid[])') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('jobs.customer_spent(uuid, uuid[])') is null
       or has_function_privilege(r, to_regprocedure('jobs.customer_spent(uuid, uuid[])')::oid, 'EXECUTE')),
  'none',
  'Given the migration, when it ran, then no API role may call jobs.customer_spent directly (only definer functions do)'
);
select is(
  (select coalesce(string_agg(customer_id::text || ':' || spent_cents, ',' order by customer_id), 'none')
     from jobs.customer_spent(pg_temp.u('b', '1'), array[pg_temp.u('c', '11'), pg_temp.u('c', '12')])),
  pg_temp.u('c', '11')::text || ':22550,' || pg_temp.u('c', '12')::text || ':7000',
  'Given customers with done jobs, when jobs.customer_spent sums them, then only live done jobs count, per customer'
);
select is(
  (select case when to_regprocedure('jobs.customer_last_job(uuid, uuid[])') is null then 'missing'
     else coalesce(string_agg(r, ',' order by r), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
    where to_regprocedure('jobs.customer_last_job(uuid, uuid[])') is null
       or has_function_privilege(r, to_regprocedure('jobs.customer_last_job(uuid, uuid[])')::oid, 'EXECUTE')),
  'none',
  'Given the B105 migration, when it ran, then no API role may call jobs.customer_last_job directly (only definer functions do)'
);

-- B105: last address and last job (as Rae, owner in L and R).
select pg_temp.as_caller(pg_temp.u('a', '11'));
select is(
  coalesce(pg_temp.field(pg_temp.s(biz => '1'), '11', 'last_address'), 'none') || '|'
    || (select case when not (i.value ? 'last_address') then 'missing'
             else coalesce(i.value ->> 'last_address', 'null') end
          from jsonb_array_elements(pg_temp.s(biz => '7') -> 'items') i
         where right(i.value ->> 'id', 2) = '71'),
  '2100 Ross Ave|null',
  'Given a customer whose last address is "2100 Ross Ave", when the owner lists customers, then the row''s lastAddress is "2100 Ross Ave"; a customer with no saved address has lastAddress null'
);
select is(
  pg_temp.last_job(pg_temp.s(biz => '7'), '71'),
  '2031-12-11 10:00 Lockout',
  'Given a customer with a done job starting Dec 11 (Lockout) and a canceled job starting Dec 15 (Rekey), when listed, then lastJob is the Dec 11 start with jobType "Lockout" (B891)'
);
select is(
  pg_temp.last_job(pg_temp.s(biz => '7'), '73') || ',' || pg_temp.last_job(pg_temp.s(biz => '1'), '11')
    || ',' || pg_temp.last_job(pg_temp.s(biz => '1'), '12') || ',' || pg_temp.last_job(pg_temp.s(biz => '7'), '72')
    || ',' || pg_temp.last_job(pg_temp.s(biz => '7'), '74'),
  '2031-12-01 10:00 Lockout,2031-03-04 10:00 Car lockout,2031-03-06 10:00 Car lockout,null,null',
  'Given a customer whose newest job is deleted, when listed, then lastJob is their newest live job; with no live job, then lastJob is null'
);
select is(
  (select (pg_temp.s(biz => '7') ->> 'total') || ',' || pg_temp.ids(pg_temp.s(biz => '7', size => 2))
       || ',' || pg_temp.ids(pg_temp.s(biz => '7', term => 'live'))),
  '4,71,72,73',
  'Given the B105 change, when R is listed and searched, then the order, total and search are unchanged'
);

-- B502: the card has the list's money, last job and since when.
-- Spec: agent-os/specs/2026-12-23-0651-calendar-customers
create function pg_temp.money_of(item jsonb) returns jsonb language sql as $$
  select jsonb_build_object('id', item -> 'id', 'spent_cents', item -> 'spent_cents',
    'last_job', item -> 'last_job', 'created_at', item -> 'created_at')
$$;
-- The same customers read one by one, in the list's order.
create function pg_temp.cards_of(biz text, answer jsonb) returns jsonb language sql as $$
  select jsonb_agg(pg_temp.money_of(customers.by_id(pg_temp.u('b', biz), (i.value ->> 'id')::uuid))
                   order by i.ordinality)
    from jsonb_array_elements(answer -> 'items') with ordinality i(value, ordinality)
$$;
create function pg_temp.rows_of(answer jsonb) returns jsonb language sql as $$
  select jsonb_agg(pg_temp.money_of(i.value) order by i.ordinality)
    from jsonb_array_elements(answer -> 'items') with ordinality i(value, ordinality)
$$;
select is(
  pg_temp.cards_of('1', pg_temp.s(biz => '1')), pg_temp.rows_of(pg_temp.s(biz => '1')),
  'Given customers with done, canceled, open and deleted jobs, when each is read, then spentCents, lastJob and createdAt match the customers list'
);
select is(
  pg_temp.cards_of('7', pg_temp.s(biz => '7')), pg_temp.rows_of(pg_temp.s(biz => '7')),
  'and they match where the newest job is canceled or deleted, or there is none'
);
select is(
  (pg_temp.card('1', '11') ->> 'spent_cents') || '|'
    || pg_temp.last_job(jsonb_build_object('items', jsonb_build_array(pg_temp.card('1', '11'))), '11')
    || '|' || pg_temp.last_job(jsonb_build_object('items', jsonb_build_array(pg_temp.card('7', '74'))), '74'),
  '22550|2031-03-04 10:00 Car lockout|null',
  'Given a customer with done jobs of 18000 and 4550 cents, when they are read, then spentCents is 22550 with their newest job; with no job, lastJob is null'
);

select pg_temp.as_caller(pg_temp.u('a', '1'));
-- List
select is(
  pg_temp.ids(pg_temp.s(biz => '1')),
  '11,12,13,14',
  'Given an owner with customers, when they list with no search, then they get their business''s customers newest first'
);
select is(
  (select pg_temp.ids(p1) || '|' || pg_temp.ids(p2) || '|' || ids_last
     from (select pg_temp.s(biz => '1', size => 3) p1) a,
          lateral (select pg_temp.s(biz => '1', size => 5,
                     after_created => (p1 -> 'items' -> 2 ->> 'created_at')::timestamptz,
                     after_id => right(p1 -> 'items' -> 2 ->> 'id', 2)) p2) b,
          lateral (select pg_temp.ids(pg_temp.s(biz => '1', size => 5,
                     after_created => (p2 -> 'items' -> 0 ->> 'created_at')::timestamptz,
                     after_id => right(p2 -> 'items' -> 0 ->> 'id', 2))) ids_last) c),
  '11,12,13|14|',
  'Given customers on two pages, when the second page is read after the last customer of the first, then no customer is twice or missing and the page after the last is empty'
);
select is(
  (pg_temp.s(biz => '1', size => 2) ->> 'total') || ',' || jsonb_array_length(pg_temp.s(biz => '1', size => 2) -> 'items'),
  '4,2',
  'Given matching customers on two pages, when the first page is read, then total counts every matching customer'
);
-- Search
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '1234')), '11',
  'Given a customer with phone +15551234567, when the owner searches "1234", then that customer is found');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '555-12 34')), '11',
  'Given a customer with phone +15551234567, when the owner searches "555-12 34", then that customer is found (only digits count)');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '123')), '',
  'Given a search of 3 digits, when it runs, then it does not match phones');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => 'lop')), '11',
  'Given a customer named "Maria Lopez", when the owner searches "lop", then she is found');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => 'LOP')), '11',
  'Given a customer named "Maria Lopez", when the owner searches "LOP", then she is found (case does not matter)');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => 'ross')), '11',
  'Given a customer whose last address is "2100 Ross Ave", when the owner searches "ross", then the customer is found');
select is(pg_temp.ids(pg_temp.s(biz => '1', term => '50%')), '13',
  'Given a search "50%", when it runs, then % is matched as text, not as "anything"');
select is(pg_temp.field(pg_temp.s(biz => '1'), '11', 'past_job_count') || ',' || pg_temp.field(pg_temp.s(biz => '1'), '11', 'spent_cents'),
  '4,22550',
  'Given a customer with done jobs of 18000 and 4550 cents, a canceled job and an open job, when listed, then pastJobCount is 4 and spentCents is 22550');
select is(pg_temp.field(pg_temp.s(biz => '1'), '12', 'spent_cents'), '7000',
  'Given a customer with a deleted done job, when listed, then its amount is not in spentCents');
select is(
  pg_temp.ids(pg_temp.s(biz => '1')) || '|' || pg_temp.ids(pg_temp.s(biz => '1', term => '5557770')) || '|'
    || (pg_temp.s(biz => '1') ->> 'total'),
  '11,12,13,14||4',
  'Given an erased customer (B59), when the owner lists or searches their old phone, then they are not in the list or total'
);
-- Card
select is(
  (pg_temp.card('1', '11') ->> 'outcome') || ',' || (pg_temp.card('1', '11') ->> 'name') || ','
    || (pg_temp.card('1', '11') ->> 'phone') || ',' || (pg_temp.card('1', '11') ->> 'last_address') || ','
    || (pg_temp.card('1', '11') ->> 'job_count'),
  'found,Maria Lopez,+15551234567,2100 Ross Ave,4',
  'Given an owner and a customer of their business, when they get the customer, then they get name, phone, last address and past job count'
);
select is(pg_temp.card('1', '15') ->> 'outcome', 'not_found',
  'Given an erased customer, when the owner gets them, then not_found');
select is(pg_temp.card('1', '41') ->> 'outcome', 'not_found',
  'Given a customer of business B asked with business L, when the owner of L gets them, then not_found');
select is(
  (select jobs.search_jobs(pg_temp.u('b', '1'), null, null, null, null, pg_temp.u('c', '11'), null, null,
                           null, null, null, null, null, 50) #>> '{totals,0,jobs}')
    || ',' || (select jobs.search_jobs(pg_temp.u('b', '1'), null, null, null, null, pg_temp.u('c', '11'), null,
                           null, null, null, null, null, null, 50) #>> '{totals,0,amount_cents}')
    || ',' || (select string_agg(right(i ->> 'id', 3), ',' order by o)
                 from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '1'), null, null, null, null,
                        pg_temp.u('c', '11'), null, null, null, null, null, null, null, 50) -> 'items')
                      with ordinality t(i, o)),
  '4,22550,104,103,102,101',
  'Given a customer with jobs, when the owner searches jobs with that customerId, then only that customer''s jobs come back newest first, and totals gives the job count and the sum of their done amounts'
);

-- Permissions
select pg_temp.as_caller(pg_temp.u('a', '10'));
select is(
  pg_temp.ids(pg_temp.s()) || '|' || (pg_temp.s() ->> 'total'),
  '|0',
  'Given a tech (no customer.view), when they list customers, then they get no customer and total 0'
);
select ok(pg_temp.fails_with(format('select customers.by_id(%L, %L)', pg_temp.u('b', '1'), pg_temp.u('c', '11')), '42501'),
  'Given a tech, when they get a customer of their own job, then the database refuses with 42501');

select pg_temp.as_caller(pg_temp.u('a', '1'));
select is(
  pg_temp.ids(pg_temp.s()) || '|' || pg_temp.ids(pg_temp.s(term => 'lop')) || '|'
    || (pg_temp.s() ->> 'total'),
  '11,12,13,14|11|4',
  'Given a user of business A, when they list customers with or without a search, then they never get a customer of business B'
);
select is(
  (select string_agg(distinct right(i ->> 'business_id', 1), ',') from jsonb_array_elements(pg_temp.s(biz => '1') -> 'items') i)
    || '|' || pg_temp.last_job(pg_temp.s(biz => '1'), '11'),
  '1|2031-03-04 10:00 Car lockout',
  'Given a user of business A, when they list customers with businessId A, then no row and no lastJob of business B comes back'
);
select ok(pg_temp.fails_with(format('select pg_temp.s(biz => %L)', '4'), '42501'),
  'Given a user of business A, when they list with business B named, then the database refuses with 42501');
select ok(pg_temp.fails_with(format('select customers.by_id(%L, %L)', pg_temp.u('b', '4'), pg_temp.u('c', '41')), '42501'),
  'Given a user of business A, when they get a customer of business B, then the database refuses with 42501');

select pg_temp.as_caller(pg_temp.u('a', '8'));
select is(
  (select string_agg(right(i ->> 'business_id', 1) || ':' || (i ->> 'spent_cents'), ',' order by right(i ->> 'business_id', 1))
     from jsonb_array_elements(pg_temp.s() -> 'items') i),
  '5:1000,6:2000',
  'Given a person with customer.view in X and Y, when they list with no businessId, then customers of both come in one list, each with its own businessId and spentCents of that business only'
);
select is(
  pg_temp.last_job(pg_temp.s(), '51') || ',' || pg_temp.last_job(pg_temp.s(), '61'),
  '2031-11-01 10:00 Car lockout,2031-11-02 10:00 Car lockout',
  'Given a person with customer.view in A and B and one customer in each with jobs, when they list with no businessId, then each row''s lastJob comes from its own business only'
);

select pg_temp.as_caller(pg_temp.u('a', '9'));
select is(
  (select string_agg(right(i ->> 'business_id', 1), ',') from jsonb_array_elements(pg_temp.s() -> 'items') i)
    || '|' || (pg_temp.s() ->> 'total'),
  '5|1',
  'Given a person disabled in business B and active in X, when they list customers, then no customer of B comes back'
);

select pg_temp.as_caller(pg_temp.u('a', '4'));
-- The tech's own jobs (B24 rules, kept for the card's history): Zara closed a minute ago, Owen 25 h ago.
select is(
  (select string_agg(coalesce(i ->> 'customer_name', 'null') || '/' || coalesce(i ->> 'address', 'null'), ',' order by i ->> 'address')
     from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), null, null, null, null, null, null,
            null, null, null, null, null, null, 50) -> 'items') i)
    || '|' || (select bool_or(i ? 'phone' or i ? 'customer_phone')::text
                 from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), null, null, null, null, null,
                        null, null, null, null, null, null, null, 50) -> 'items') i),
  'null/null,null/null|false',
  'Given a tech closed a job a minute ago, when they list their jobs, then the row shows with customer name and address null'
);
select is(
  (select count(*)::text from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), 'owen', null,
          null, null, null, null, null, null, null, null, null, null, 50) -> 'items'))
    || (select count(*)::text from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), '3334455', null,
          null, null, null, null, null, null, null, null, null, null, 50) -> 'items'))
    || (select count(*)::text from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), 'stale', null,
          null, null, null, null, null, null, null, null, null, null, 50) -> 'items'))
    || (select count(*)::text from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), 'zara', null,
          null, null, null, null, null, null, null, null, null, null, 50) -> 'items'))
    || (select count(*)::text from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), '2223344', null,
          null, null, null, null, null, null, null, null, null, null, 50) -> 'items'))
    || (select count(*)::text from jsonb_array_elements(jobs.search_jobs(pg_temp.u('b', '3'), 'fresh', null,
          null, null, null, null, null, null, null, null, null, null, 50) -> 'items')),
  '000000',
  'Given that job, when they search its customer''s name, phone digits, address or notes, then it is not found'
);

-- B580: the list by last job (`by_last_job`). Spec: agent-os/specs/2026-12-24-0910-customers-last-served
reset role;
-- Quin (20) owns businesses 8, 9 and 13 to 16, one per line, so no line sees another's customers.
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.u('a', '20'), '+15550000020', now());
insert into identity.users (id, phone, name) values (pg_temp.u('a', '20'), '+15550000020', 'Quin');
select pg_temp.biz(n, 'Q' || n), pg_temp.mem(n, '20', '1') from (values ('8'), ('9'), ('13'), ('14'), ('15'), ('16')) v(n);

-- 8: 81 no job, 82 only a deleted job, 83 saved first with a live job between them.
select pg_temp.cust('8', '1', '+15558000001', 'No Job', null, '2031-04-10 10:00Z'),
       pg_temp.cust('8', '2', '+15558000002', 'Only Deleted', null, '2031-04-08 10:00Z', 1),
       pg_temp.cust('8', '3', '+15558000003', 'Live', null, '2031-04-01 10:00Z', 1);
select pg_temp.job('821', '8', 'new', null, '2', '1 Q St', '2031-12-01 10:00Z');
select pg_temp.job('831', '8', 'new', null, '3', '1 Q St', '2031-04-09 10:00Z');
update jobs.jobs set deleted_at = now() where id = pg_temp.u('e', '821');
-- 9: 91 booked for next week, 92 whose newest job is canceled, 93 saved yesterday with no job.
-- 16: 161 saved first and with only a canceled job, planned after 162 was saved (B891).
select pg_temp.cust('9', '1', '+15559000001', 'Booked', null, now() - interval '30 days', 1),
       pg_temp.cust('9', '2', '+15559000002', 'Canceled', null, now() - interval '30 days', 2),
       pg_temp.cust('9', '3', '+15559000003', 'Saved', null, now() - interval '1 day');
select pg_temp.job('911', '9', 'new', null, '1', '1 Q St', now() + interval '7 days');
select pg_temp.job('921', '9', 'new', null, '2', '1 Q St', now() - interval '10 days');
select pg_temp.job('922', '9', 'new', null, '2', '1 Q St', now() - interval '2 days');
update jobs.jobs set status = 'canceled', closed_at = now() - interval '2 days', closed_by = pg_temp.u('a', '20'),
       cancel_reason = 'Customer called off' where id = pg_temp.u('e', '922');
select pg_temp.cust('16', '1', '+15551600001', 'Called Off', null, '2031-01-01 10:00Z', 1),
       pg_temp.cust('16', '2', '+15551600002', 'Saved Later', null, '2031-01-02 10:00Z');
select pg_temp.job('1611', '16', 'new', null, '1', '1 Q St', '2031-10-10 10:00Z');
update jobs.jobs set status = 'canceled', closed_at = '2031-01-03 10:00Z', closed_by = pg_temp.u('a', '20'),
       cancel_reason = 'Customer called off' where id = pg_temp.u('e', '1611');
-- 13: two Lopez and one other, saved in the opposite order of their last jobs.
select pg_temp.cust('13', '1', '+15553000001', 'Lopez Ann', null, '2031-01-01 10:00Z', 1),
       pg_temp.cust('13', '2', '+15553000002', 'Lopez Bo', null, '2031-01-02 10:00Z', 1),
       pg_temp.cust('13', '3', '+15553000003', 'Ray Cole', null, '2031-01-03 10:00Z', 1);
select pg_temp.job('1311', '13', 'new', null, '1', '1 Q St', '2031-08-05 10:00Z');
select pg_temp.job('1321', '13', 'new', null, '2', '1 Q St', '2031-08-01 10:00Z');
select pg_temp.job('1331', '13', 'new', null, '3', '1 Q St', '2031-08-09 10:00Z');
-- 15: 151's job was planned after 152's but done early, two days before it (B627).
select pg_temp.cust('15', '1', '+15551500001', 'Early', null, '2031-01-02 10:00Z', 1),
       pg_temp.cust('15', '2', '+15551500002', 'On Time', null, '2031-01-01 10:00Z', 1);
select pg_temp.job('1511', '15', 'accepted', '20', '1', '1 Q St', '2031-10-20 16:00Z');
select pg_temp.finish('1511', 9000, '2031-10-08 16:00Z');
select pg_temp.job('1521', '15', 'new', null, '2', '1 Q St', '2031-10-10 16:00Z');
-- 14: two customers with no job of their own; a job of business 4 carries the id of 141.
select pg_temp.cust('14', '1', '+15554000001', 'Older', null, '2031-09-01 10:00Z'),
       pg_temp.cust('14', '2', '+15554000002', 'Newer', null, '2031-09-05 10:00Z');
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, created_at,
                       scheduled_at, status, number, duration_minutes)
  values (pg_temp.u('e', '1499'), pg_temp.u('b', '4'), pg_temp.u('c', '141'), pg_temp.u('d', '41'), '1 B St',
          pg_temp.u('a', '6'), '2031-01-01 00:00Z', '2031-12-31 10:00Z', 'new', 9999, 30);
set local session_replication_role = origin;

create function pg_temp.by_last_job(biz text, term text default null) returns jsonb
language plpgsql as $$
begin
  return customers.search(pg_temp.u('b', biz), term, null, null, null, 50, true);
exception when undefined_function then
  return jsonb_build_object('error', sqlerrm);
end
$$;

select is(
  (select case when to_regprocedure(f) is null then f || ' is missing'
     else coalesce((select string_agg(r, ',' order by r)
                      from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
                     where has_function_privilege(r, to_regprocedure(f)::oid, 'EXECUTE')), 'none') end
     from (values ('customers.search(uuid, text, text, timestamptz, uuid, integer, boolean)')) v(f))
  || '|' || (select case when to_regprocedure(f) is null then f || ' is missing'
     else coalesce((select string_agg(r, ',' order by r)
                      from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r
                     where has_function_privilege(r, to_regprocedure(f)::oid, 'EXECUTE')), 'none') end
     from (values ('jobs.customer_last_start(uuid, uuid[])')) v(f))
  || '|' || (select string_agg(r, ',' order by r)
       from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) r, pg_proc p
      where p.pronamespace = 'jobs'::regnamespace and p.proname = 'search_jobs'
        and has_function_privilege(r, p.oid, 'EXECUTE')),
  'jovi_api|none|jovi_api',
  'Given the new door and the replaced functions, then `anon`, `authenticated` and `service_role` can run none of them, and `jovi_api` only `customers.search` and `jobs.search_jobs`'
);

select pg_temp.as_caller(pg_temp.u('a', '20'));
select is(
  pg_temp.ids(pg_temp.by_last_job('8')) || '|' || coalesce(pg_temp.last_job(pg_temp.by_last_job('8'), '81'), '-')
    || ',' || coalesce(pg_temp.last_job(pg_temp.by_last_job('8'), '82'), '-'),
  '81,83,82|null,null',
  'Given a customer with no live job (none, or only a deleted one), when the list is asked by last job, then they stand at the time they were saved, with `lastJob` null'
);
select is(
  pg_temp.ids(pg_temp.by_last_job('9')) || '|' || coalesce(
    (select bool_and((i ->> 'at')::timestamptz = (i #>> '{last_job,start}')::timestamptz)::text
       from jsonb_array_elements(pg_temp.by_last_job('9') -> 'items') i
      where right(i ->> 'id', 2) in ('91', '92')), 'no rows')
    || '|' || coalesce((select (i #>> '{last_job,start}')::timestamptz < now() - interval '9 days'
       from jsonb_array_elements(pg_temp.by_last_job('9') -> 'items') i
      where right(i ->> 'id', 2) = '92')::text, 'no row'),
  '91,93,92|true|true',
  'Given a customer whose newest job is booked for next week, or canceled after an older one, when asked by last job, then they stand at their newest job that was not canceled, the one `lastJob` shows'
);
select is(
  pg_temp.ids(pg_temp.by_last_job('16')) || '|' || coalesce(pg_temp.last_job(pg_temp.by_last_job('16'), '61'), '-'),
  '62,61|null',
  'Given a customer whose only job was canceled, when asked by last job, then they stand at the time they were saved, with `lastJob` null (B891)'
);
select is(
  pg_temp.ids(pg_temp.by_last_job('13', 'lopez')) || '|' || (pg_temp.by_last_job('13', 'lopez') ->> 'total'),
  '31,32|2',
  'Given a search text, when asked by last job, then only matching customers come, in that order'
);
select is(
  pg_temp.ids(pg_temp.by_last_job('14')) || '|' || coalesce(pg_temp.last_job(pg_temp.by_last_job('14'), '41'), '-'),
  '42,41|null',
  'Given a customer of A and a job of B that carries the same customer id, when A''s owner asks by last job, then B''s job does not move them'
);

select is(
  pg_temp.ids(pg_temp.by_last_job('15')) || '|' || coalesce(
    (select bool_and((i ->> 'at')::timestamptz = (i #>> '{last_job,start}')::timestamptz)::text
       from jsonb_array_elements(pg_temp.by_last_job('15') -> 'items') i), 'no rows'),
  '52,51|true',
  'Given a customer whose job was done days before its planned day, when asked by last job, then they stand at its close, the start `lastJob` shows'
);

select * from finish();
rollback;
