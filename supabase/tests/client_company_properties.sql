-- B620 acceptance in the database: a client's company and properties are saved, found, shown and erased.
-- Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties
-- Who may edit a client, and the other fields: edit_customer.sql. The routes: customer-edit.routes.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000620' || tag)::uuid
$$;
insert into auth.users (id, phone, phone_confirmed_at) values (pg_temp.id('a00'), '+15550062000', now());
insert into identity.users (id, phone, name) values (pg_temp.id('a00'), '+15550062000', 'Ann');
insert into identity.businesses (id, name, time_zone) values (pg_temp.id('00a'), 'Key Pro', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'));
insert into customers.customers (id, business_id, phone, name, last_address) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551620001', 'Grace', '7 Cedar Ct'),
  (pg_temp.id('d02'), pg_temp.id('00a'), '+15551620002', null, null);
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);

create temp table edited as
  select customers.edit(pg_temp.id('00a'), pg_temp.id('d01'),
    '{"company": " Oak Management ", "properties": [{"label": "Building A", "address": "12 Elm St"},
                                                    {"label": null, "address": "40 Pine Rd"}]}') as a;
select is((select a ->> 'outcome' from edited), 'edited', 'Given a company and two properties, then they are saved');
select is((select a ->> 'company' from edited), 'Oak Management', 'The answer has the company, trimmed');
select is((select a -> 'properties' -> 1 ->> 'address' from edited), '40 Pine Rd', 'And the properties in their order');
select is((select a ->> 'name' from edited), 'Grace', 'A field that was not sent stays');

create function pg_temp.found(term text) returns integer language sql as $$
  select (customers.search(pg_temp.id('00a'), term, null, null, null, 25) ->> 'total')::integer
$$;
select is(array[pg_temp.found('oak man'), pg_temp.found('pine'), pg_temp.found('building a'), pg_temp.found('nothing')],
          array[1, 1, 1, 0], 'The list finds them by company, by an address and by a label');
select is((select count(*)::integer from customers.search_ids(pg_temp.id('00a'), 'oak', null)), 1,
          'The search of jobs finds them by company');

select customers.edit(pg_temp.id('00a'), pg_temp.id('d02'), '{"company": "Pine LLC"}');
select is(customers.contact_by_id(pg_temp.id('00a'), pg_temp.id('d02')) ->> 'name', 'Pine LLC',
          'A client with only a company goes by it');
select is(array[customers.name_of(pg_temp.id('00a'), pg_temp.id('d02')),
                customers.person_name_of(pg_temp.id('00a'), pg_temp.id('d02'))],
          array['Pine LLC', null], 'On an invoice too, but no greeting shortens it');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e00'), pg_temp.id('00a'), 'lockout', 'Lockout', 'key', 60);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, number, duration_minutes)
  values (pg_temp.id('c01'), pg_temp.id('00a'), pg_temp.id('d02'), pg_temp.id('e00'), '1 Main St',
          pg_temp.id('a00'), 1001, 60);
select is((select customer_name from jobs.settled_rows(pg_temp.id('00a'), array[pg_temp.id('c01')])), 'Pine LLC',
          'And in the settlement export');

select throws_ok(
  format('select customers.edit(%L, %L, %L)', pg_temp.id('00a'), pg_temp.id('d01'), '{"properties": {}}'),
  '23514', null, 'Properties are always a list');

select throws_ok(
  format('select customers.edit(%L, %L, %L)', pg_temp.id('00a'), pg_temp.id('d01'),
         jsonb_build_object('properties', (select jsonb_agg('{"label": null, "address": "1 Main St"}'::jsonb)
                                             from generate_series(1, 101)))),
  '23514', null, 'And 100 at most');
select ok(
  (select array_agg(c) @> array['company', 'properties'] from audit.log l, unnest(l.changed_columns) c
    where l.row_id = pg_temp.id('d01')), 'The audit log says that both changed');

-- A tech with a job of Grace: the company is not shown to them, so it finds nothing.
delete from identity.role_permissions where role_id = pg_temp.id('ad0') and permission_key = 'customer.view';
select is(array[(select count(*) from customers.search_ids(pg_temp.id('00a'), 'oak man', null)),
                (select count(*) from customers.search_ids(pg_temp.id('00a'), 'pine llc', null))]::integer[],
          array[0, 1], 'Without customer.view a company finds only a client who goes by it');
insert into identity.role_permissions (business_id, role_id, permission_key)
  values (pg_temp.id('00a'), pg_temp.id('ad0'), 'customer.view');

select customers.erase(pg_temp.id('00a'), pg_temp.id('d01'));
select is((select row(company, properties)::text from customers.customers where id = pg_temp.id('d01')), '(,[])',
          'An erase takes the company and the properties');
-- As in a copy restored from before the erase.
update customers.customers set company = 'Oak Management', properties = '[{"label": null, "address": "40 Pine Rd"}]'
 where id = pg_temp.id('d01');
select platform.re_erase();
select is((select row(company, properties)::text from customers.customers where id = pg_temp.id('d01')), '(,[])',
          'And an erase after a restore takes them again');
select is(
  (select count(*)::integer from audit.log l
    where l.row_id = pg_temp.id('d01') and (l.before::text || coalesce(l.after::text, '')) ~ 'Oak|Elm|Pine'),
  0, 'The audit log never holds them');
select * from finish();
rollback;
