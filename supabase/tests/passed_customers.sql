-- B661 part a: the customer of a passed job is in none of the receiver's lists. Spec:
-- agent-os/specs/2026-12-26-1000-pass-to-business/b661.md ("The customer").
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b661 ' || name)::uuid $$;

-- A, Lone Star Locks, sends (Olive). B, North Key, takes (Bea owner, Ben tech, Hal assigns only,
-- Mae manages the team only, Meg holds both). C is a third business (Cy).
create temp table people (n int, who text);
insert into people select n, who from unnest(array['olive','bea','ben','hal','mae','meg','cy','nia'])
  with ordinality x(who, n);
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(who), '+1555661000' || n, now() from people;
insert into identity.users (id, phone, name)
  select pg_temp.id(who), '+1555661000' || n, initcap(who) from people;
insert into identity.businesses (id, name, phone, time_zone, default_tech_percent) values
  (pg_temp.id('a'), 'Lone Star Locks', '+15125550100', 'America/Chicago', 40),
  (pg_temp.id('b'), 'North Key', '+15125550200', 'America/New_York', 45),
  (pg_temp.id('c'), 'Third Lock', '+15125550300', 'America/New_York', 30);
insert into identity.roles (id, business_id, key, name)
  select pg_temp.id(b || ' ' || k), pg_temp.id(b), k, initcap(k)
    from unnest(array['a','b','c']) b, unnest(array['owner','technician','dispatcher','manager','both']) k;
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id(b), pg_temp.id(b || ' owner'), p.key from unnest(array['a','b','c']) b, identity.permissions p
  union all select pg_temp.id('b'), pg_temp.id('b technician'), k
    from unnest(array['job.accept','job.update_status','job.close','job.add_own']) k
  union all select pg_temp.id('b'), pg_temp.id('b dispatcher'), k from unnest(array['job.assign','job.view_all']) k
  union all select pg_temp.id('b'), pg_temp.id('b manager'), 'team.manage'
  union all select pg_temp.id('b'), pg_temp.id('b both'), k from unnest(array['job.assign','team.manage']) k;
insert into identity.memberships (business_id, user_id, role_id)
  select pg_temp.id(b), pg_temp.id(who), pg_temp.id(b || ' ' || role)
    from (values ('a','olive','owner'), ('b','bea','owner'), ('b','ben','technician'), ('b','hal','dispatcher'),
                 ('b','mae','manager'), ('b','meg','both'), ('c','cy','owner')) m(b, who, role);

-- One statement for one caller, or for nobody (null). A failure answers {error: SQLSTATE}.
create function pg_temp.call(person uuid, statement text, as_role text default 'jovi_api') returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims', case when person is null then '' else
                     json_build_object('sub', person, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', as_role);
  begin
    execute statement into answer;
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  return coalesce(answer, 'null'::jsonb);
end
$$;
create function pg_temp.as(who text, statement text) returns jsonb language sql as
  $$ select pg_temp.call(pg_temp.id(who), statement) $$;
-- A value as text, or the SQLSTATE it fails with, so what is missing fails only its own line.
create function pg_temp.value_of(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return sqlstate;
end
$$;
grant usage on schema extensions to jovi_api;

insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields, tech_percent)
select pg_temp.id(b || ' ' || key), pg_temp.id(b), key, name, icon, 45, fields::jsonb, percent
  from (values
    ('a','rekey','Rekey','key','[{"key":"cylinders","label":"Cylinders","type":"number","required":false}]',null::smallint),
    ('a','safe','Safe','lock','[{"key":"brand","label":"Brand","type":"text","required":false}]',null),
    ('a','gate','Gate','car','[{"key":"gate","label":"Gate","type":"text","required":false}]',null),
    ('b','rekey','Rekey','home','[{"key":"cylinders","label":"Cylinders","type":"number","required":false}]',null),
    ('b','safe','Safe','key','[{"key":"model","label":"Model","type":"text","required":false}]',25)
  ) t(b, key, name, icon, fields, percent);

insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('grace'), pg_temp.id('a'), '+15556614101', 'Grace Kim', 'grace@example.com', '7 Cedar Ct', 1);

-- A job of A with everything on it.
create function pg_temp.job(tag text, type text default 'rekey') returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, scheduled_at, urgent,
                         notes, quoted_price_cents, tax_basis_points, duration_minutes, lead_source, custom_fields)
  values (pg_temp.id(tag), pg_temp.id('a'), pg_temp.id('grace'), pg_temp.id('a ' || type), '7 Cedar Ct',
          pg_temp.id('olive'), date_trunc('hour', now()) + interval '2 days', true, 'Gate code 4417', 18500, 825, 75,
          'yelp', case type when 'rekey' then '{"cylinders": 3}' when 'safe' then '{"brand": "Acme"}'
                  else '{"gate": "North"}' end::jsonb);
  insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
  values (pg_temp.id('a'), pg_temp.id(tag), 'Austin', '78702', 30.26, -97.71);
$$;
create function pg_temp.send(tag text, name text default 'Rosa', phone text default '+15556619101') returns jsonb
language sql as $$
  select pg_temp.as('olive', format('select to_jsonb(dispatch.send_link(%L, %L, null, %L, %L, 55::smallint, sha256(%L)))',
    pg_temp.id('a'), pg_temp.id(tag), name, phone, tag || '-link'))
$$;
create function pg_temp.accept(tag text, digits text default '9101') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.accept_job_link(sha256(%L), sha256(''phone''), %L)', tag || '-link', digits))
$$;
create function pg_temp.page(tag text, browser text default 'phone') returns jsonb language sql as $$
  select pg_temp.call(null, format('select dispatch.job_link_page(sha256(%L), sha256(%L))', tag || '-link', browser))
$$;
create function pg_temp.make_code(tag text, code text, browser text default 'phone') returns jsonb
language sql as $$
  select pg_temp.call(null, format('select dispatch.make_pass_code(sha256(%L), %s, sha256(%L))', tag || '-link',
    case when browser is null then 'null' else format('sha256(%L)', browser) end, code))
$$;
-- A job sent to Rosa, accepted in the browser 'phone', with the code `<tag>-code`.
create function pg_temp.ready(tag text, type text default 'rekey') returns void language plpgsql as $$
begin
  perform pg_temp.job(tag, type);
  perform pg_temp.send(tag);
  perform pg_temp.accept(tag);
  perform pg_temp.make_code(tag, tag || '-code');
end
$$;
create function pg_temp.take(who text, business text, code text) returns jsonb language sql as $$
  select pg_temp.as(who, format('select dispatch.take_pass(%L, sha256(%L))', pg_temp.id(business), code))
$$;
create function pg_temp.look(who text, code text) returns jsonb language sql as $$
  select pg_temp.as(who, format('select dispatch.look_at_pass(sha256(%L))', code))
$$;
-- The copy of the job `tag`; null while there is none.
create function pg_temp.copy(tag text) returns uuid language plpgsql as $$
declare
  answer uuid;
begin
  execute 'select to_job_id from dispatch.passes where job_id = $1' into answer using pg_temp.id(tag);
  return answer;
exception when others then
  return null;
end
$$;

-- What the receiver reads, as text: true when the passed customer shows in it.
create function pg_temp.shows(answer text) returns boolean language sql as
  $$ select answer ~ 'Grace|6614101|grace@example|Cedar' $$;
create function pg_temp.hidden() returns uuid language sql as
  $$ select customer_id from jobs.jobs where id = pg_temp.copy('open') $$;
-- Runs as the owner of the functions, with a signed-in person: for readers that are not definers.
create function pg_temp.claimed(who text, statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
  answer := pg_temp.value_of(statement);
  perform set_config('request.jwt.claims', '', true);
  return answer;
end
$$;
create function pg_temp.matches(term text, type uuid default null) returns text language sql as $$
  select pg_temp.claimed('bea', format('select count(*)::text from jobs.matching_jobs(%L, %L, null, null, %L,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null) m where (m.job).id = %L',
    pg_temp.id('b'), term, case when type is not null then array[type] end, pg_temp.copy('open')))
$$;
create function pg_temp.search(term text, digits text default null) returns text language sql as $$
  select pg_temp.as('bea', format('select customers.search(%L, %L, %L, null, null, 50, false)', pg_temp.id('b'), term, digits))::text
$$;

select pg_temp.ready('open');
select pg_temp.take('bea', 'b', 'open-code');

select is(
  case when pg_temp.copy('open') is null then 'no copy' else concat_ws(' ',
    pg_temp.shows(pg_temp.search(null)), pg_temp.shows(pg_temp.search('Grace')), pg_temp.shows(pg_temp.search(null, '6614101')),
    pg_temp.call(pg_temp.id('bea'), 'select to_jsonb(count(*)) from customers.customers', 'authenticated')::text,
    pg_temp.shows(pg_temp.as('bea', format('select analytics.returning_customers(%L, to_char(now(), ''YYYY-MM''))', pg_temp.id('b')))::text),
    pg_temp.value_of(format('select count(*)::text from jobs.customers_with_open_job(%L) x where x = %L', pg_temp.id('b'), pg_temp.hidden())),
    pg_temp.claimed('bea', format('select (jobs.list_row(j, j.created_at, true, null) ->> ''is_copy'') from jobs.jobs j where j.id = %L', pg_temp.copy('open'))))
  end,
  'f f f 0 f 0 true',
  'Given an open copy, when the receiver reads Customers, search, exports, returning customers or reminders, then the customer is in none');

-- Reminders: moving and closing a copy queues nothing to the customer (written as b and B723 will).
create function pg_temp.moved() returns text language plpgsql as $$
declare
  copy uuid := pg_temp.copy('open');
  seen int;
  answer text;
begin
  if copy is null then
    return 'no copy';
  end if;
  begin
    perform jobs.start_copying(copy);
    update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('ben'), accepted_at = now() where id = copy;
    update jobs.jobs set status = 'on_the_way' where id = copy;
    update jobs.jobs set status = 'arrived' where id = copy;
    update jobs.jobs set status = 'done', closed_at = now(), closed_by = tech_id where id = copy;
    select (select count(*) from messaging.review_requests r where r.job_id = copy)
         + (select count(*) from platform.outbox o where o.name = 'JobMovedOnTheWay' and o.payload ->> 'jobId' = copy::text)
         + (select count(*) from messaging.untold_moves u where u.job_id = copy)
         + (select count(*) from jobs.done_by_customer(pg_temp.id('b'), now() + interval '1 day') d where d.id = copy)
      into seen;
    answer := seen::text;
    raise exception 'undo';
  exception when others then
    answer := coalesce(answer, sqlstate);
  end;
  return answer;
end
$$;
select is(pg_temp.moved(), '0', 'A copy sends no on-the-way or review message, and is no past job of a returning customer');

select is(
  concat_ws(' ',
    pg_temp.matches((select number::text from jobs.jobs where id = pg_temp.copy('open'))), pg_temp.matches(null, pg_temp.id('b rekey')),
    pg_temp.matches('Grace'), pg_temp.matches('6614101'), pg_temp.matches('Cedar'), pg_temp.matches('4417')),
  '1 1 0 0 0 0',
  'Given an open copy, when jobs are searched, then its number and type find it, and the name, phone, address and notes do not');

-- The receiver knows the same phone already, under another name.
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  (pg_temp.id('known'), pg_temp.id('b'), '+15556614101', 'Mrs K', 'k@example.com', '9 Known Rd', 2);
create temp table known_before as select c::text as row from customers.customers c where c.id = pg_temp.id('known');
create temp table a_before as select c::text as row from customers.customers c where c.id = pg_temp.id('grace');
select pg_temp.ready('second');
create temp table took as select pg_temp.take('bea', 'b', 'second-code') as answer;
select is(
  concat_ws(' ',
    (select (c::text = row) from customers.customers c, known_before where c.id = pg_temp.id('known')),
    (select (c::text = row) from customers.customers c, a_before where c.id = pg_temp.id('grace')),
    (select (j.customer_id not in (pg_temp.id('known'), pg_temp.id('grace')))::text from jobs.jobs j where j.id = pg_temp.copy('second')),
    (select (answer::text ~ concat_ws('|', pg_temp.id('known'), 'Mrs K', 'open_job')) from took),
    (select (pg_temp.as('bea', format('select jobs.job_detail(%L, %L)', pg_temp.id('b'), pg_temp.copy('second')))::text
       ~ concat_ws('|', pg_temp.id('known'), 'Mrs K', 'k@example', '9 Known')))),
  't t true f f',
  'Given the receiver has a customer with that phone, when the job is passed, then neither changes and nothing says they are the same');

create function pg_temp.new_job(tag text) returns jsonb language sql as $$
  select pg_temp.as('bea', format('select jobs.create_job(%L, %L, ''+15556614101'', ''Walk In'', ''2 New St'', %L, null, true,
    null, null, null, ''{}'', false)', pg_temp.id(tag), pg_temp.id('b'), pg_temp.id('b rekey')))
$$;
create temp table normal as select pg_temp.new_job('normal') as answer;
-- And with no customer of their own for it: a tech adds one.
update customers.customers set deleted_at = now(), phone = null, name = null, email = null, last_address = null
 where id = pg_temp.id('known');
update jobs.jobs set status = 'canceled', closed_at = now(), closed_by = pg_temp.id('bea'), cancel_reason = 'x'
 where id = pg_temp.id('normal');
create temp table added as
  select pg_temp.as('ben', format('select jobs.add_own_job(%L, %L, ''+15556614101'', ''Walk In'', null, ''3 New St'', %L,
    null, null, null, ''{}'', false, null)', pg_temp.id('added'), pg_temp.id('b'), pg_temp.id('b rekey'))) as answer;
select is(
  case when pg_temp.copy('open') is null then 'no copy' else concat_ws(' ',
    (select answer ->> 'outcome' from normal),
    (select (customer_id = pg_temp.id('known'))::text from jobs.jobs where id = pg_temp.id('normal')),
    (select answer ->> 'outcome' from added),
    (select (j.customer_id <> pg_temp.hidden() and j.customer_id <> (select customer_id from jobs.jobs where id = pg_temp.copy('second')))::text
       from jobs.jobs j where j.id = pg_temp.id('added')),
    (select count(*) from jobs.tech_adds where job_id = pg_temp.id('added') and customer_had_open_job)) end,
  'created true created true 0',
  'Given that phone, when the receiver makes a normal job for it, or a tech adds one, then it goes to its own customer, or a new one, and no open job is told');

create temp table owner_reads as
  select pg_temp.as('bea', format('select jobs.job_detail(%L, %L)', pg_temp.id('b'), pg_temp.copy('open'))) -> 'job' -> 'customer' as customer;
select is(
  (select concat_ws(' ', customer ->> 'name', customer ->> 'phone', customer ->> 'id', coalesce(customer ->> 'email', 'no email')) from owner_reads),
  'Grace Kim +15556614101 00000000-0000-0000-0000-000000000000 no email',
  'Given the owner of the receiver, when they read the copy, then they see the name and phone, and the customer''s id is all zeros');

create function pg_temp.door(statement text) returns text language sql as $$
  select case when pg_temp.copy('open') is null then 'no copy' else
    pg_temp.as('bea', format(statement, pg_temp.id('b'), pg_temp.hidden())) ->> 'outcome' end
$$;
select is(
  concat_ws(', ',
    pg_temp.door('select customers.by_id(%L, %L)'),
    pg_temp.door('select customers.edit(%L, %L, ''{"name": "New"}'')'),
    pg_temp.door('select customers.erase(%L, %L)'),
    -- A door of other modules, granted to no one: null is "no such customer".
    coalesce(pg_temp.value_of(format('select customers.set_email(%L, %L, ''x@example.com'')::text', pg_temp.id('b'), pg_temp.hidden())), 'not_found'),
    pg_temp.value_of(format('select coalesce(name, ''erased'') || '' '' || coalesce(email, ''no email'') from customers.customers where id = %L', pg_temp.hidden()))),
  'not_found, not_found, not_found, not_found, Grace Kim no email',
  'Given the id of the hidden customer, when it is opened, edited or erased, or gets an email, then 404');

-- Every reader of the table, by name. A new one fails here until it is sorted.
create temp table readers (name text, kind text);
insert into readers
  select n, 'hidden' from unnest(array['customers.by_id', 'customers.find_by_phone', 'customers.id_for_phone',
    'customers.answer_by_id', 'customers.list', 'customers.filtered_ids', 'customers.search_ids', 'customers.edit', 'customers.erase',
    'customers.set_email', 'customers.fill_email', 'customers.lock_customer', 'customers.email_of', 'customers.name_of',
    'customers.person_name_of', 'customers.known_phones', 'customers.save_imported']) n
  union all select n, 'allowed' from unnest(array['customers.contact_by_id', 'customers.contacts_of', 'jobs.settled_rows',
    'customers.re_erase', 'platform.backfill_erased_customers', 'customers.save_for_job', 'customers.fill_for_job',
    'customers.unfill_for_job', 'customers.email_added_by', 'customers.make_passed', 'customers.remove_imported',
    'customers.lock_customers']) n;
create temp view found as
  select n.nspname || '.' || p.proname as name, p.prosrc
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_temp'
     and regexp_replace(p.prosrc, '--[^\n]*', '', 'g') ~ 'customers\.customers\M';
select is(
  concat_ws(' | ',
    'unsorted: ' || coalesce((select string_agg(name, ' ' order by name) from found where name not in (select name from readers)), ''),
    'gone: ' || coalesce((select string_agg(name, ' ' order by name) from readers where name not in (select name from found)), ''),
    'not hiding: ' || coalesce((select string_agg(f.name, ' ' order by f.name) from found f join readers r using (name)
       where r.kind = 'hidden' and regexp_replace(f.prosrc, '--[^\n]*', '', 'g') !~ '\mpassed\M'), '')),
  'unsorted:  | gone:  | not hiding: ',
  'Given every function that reads `customers.customers`, when the catalog is read, then each is in the list of the test, as hidden or as allowed, so a new one fails');

select * from finish();
rollback;
