-- B620 acceptance in the database: a client's company and properties are saved, found, shown and erased.
-- Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties
-- Who may edit a client, and the other fields: edit_customer.sql. The routes: customer-edit.routes.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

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

select throws_ok(
  format('select customers.edit(%L, %L, %L)', pg_temp.id('00a'), pg_temp.id('d01'), '{"properties": {}}'),
  '23514', null, 'Properties are always a list');

select customers.erase(pg_temp.id('00a'), pg_temp.id('d01'));
select is((select row(company, properties)::text from customers.customers where id = pg_temp.id('d01')), '(,[])',
          'An erase takes the company and the properties');
select is(
  (select count(*)::integer from audit.log l
    where l.row_id = pg_temp.id('d01') and (l.before::text || coalesce(l.after::text, '')) ~ 'Oak|Elm|Pine'),
  0, 'The audit log never holds them');
select * from finish();
rollback;
