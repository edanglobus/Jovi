-- B09 acceptance: customers lookup. Spec: agent-os/specs/2026-12-13-2115-customers-lookup
-- The API calls the lookup as the role jovi_api, with the caller's token claims set. Create job
-- (B10) calls save_for_job from its own definer function, so here it runs as the database owner
-- with the caller's claims.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000009a0', '+15550000910', now()),
  ('00000000-0000-0000-0000-0000000009a1', '+15550000911', now()),
  ('00000000-0000-0000-0000-0000000009b0', '+15550000920', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000009a0', '+15550000910', 'Olive'),
  ('00000000-0000-0000-0000-0000000009a1', '+15550000911', 'Ann'),
  ('00000000-0000-0000-0000-0000000009b0', '+15550000920', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000090a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000090b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000009ad', '00000000-0000-0000-0000-00000000090a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000009ae', '00000000-0000-0000-0000-00000000090a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000009bd', '00000000-0000-0000-0000-00000000090b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000090a'::uuid, '00000000-0000-0000-0000-0000000009ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000090b', '00000000-0000-0000-0000-0000000009bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000090a', '00000000-0000-0000-0000-0000000009ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000090a', '00000000-0000-0000-0000-0000000009a0', '00000000-0000-0000-0000-0000000009ad', null),
  ('00000000-0000-0000-0000-00000000090a', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009ae', 35),
  ('00000000-0000-0000-0000-00000000090b', '00000000-0000-0000-0000-0000000009b0', '00000000-0000-0000-0000-0000000009bd', null);

-- pgTAP lives in extensions; Supabase grants that to its own roles, the test grants it here.
grant usage on schema extensions to jovi_api;

create function pg_temp.claims(person uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true)
$$;
-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform pg_temp.claims(person);
  execute 'set local role jovi_api';
end
$$;

-- Saving (as create job will, with Olive's claims)

select pg_temp.claims('00000000-0000-0000-0000-0000000009a0');
create temp table first_save as select customers.save_for_job(
  '00000000-0000-0000-0000-00000000090a', '+15551234567', 'Carla', '1 Main St, Austin') as answer;

select results_eq(
  $$select phone, name, last_address, job_count
      from customers.customers where business_id = '00000000-0000-0000-0000-00000000090a'$$,
  $$values ('+15551234567', 'Carla', '1 Main St, Austin', 1)$$,
  'Given a new phone, when a job saves its customer, then a customer is saved with the phone, name and address, and a job count of 1'
);

create temp table second_save as select customers.save_for_job(
  '00000000-0000-0000-0000-00000000090a', '+15551234567', null, '9 Oak Ave, Austin') as answer;

select results_eq(
  $$select count(*)::int, max(job_count), max(last_address),
           bool_and(id = (select (answer ->> 'id')::uuid from first_save)
                    and id = (select (answer ->> 'id')::uuid from second_save))
      from customers.customers where business_id = '00000000-0000-0000-0000-00000000090a'$$,
  $$values (1, 2, '9 Oak Ave, Austin', true)$$,
  'Given an existing customer, when a job saves the same phone, then no second customer is added, the job count goes up by 1 and the last address is the new one'
);

select is(
  (select name from customers.customers where phone = '+15551234567'
      and business_id = '00000000-0000-0000-0000-00000000090a'),
  'Carla',
  'Given an existing customer with a name, when a job saves the phone with no name, then the name stays'
);

select customers.save_for_job('00000000-0000-0000-0000-00000000090a', '+15551234567', null, null);
select results_eq(
  $$select last_address, job_count from customers.customers
     where phone = '+15551234567' and business_id = '00000000-0000-0000-0000-00000000090a'$$,
  $$values ('9 Oak Ave, Austin', 3)$$,
  'Given an existing customer, when a job saves the phone with no address, then the last address stays'
);
select customers.save_for_job('00000000-0000-0000-0000-00000000090a', '+15551234567', null, '  ');
select is(
  (select last_address from customers.customers
     where phone = '+15551234567' and business_id = '00000000-0000-0000-0000-00000000090a'),
  '9 Oak Ave, Austin',
  'Given an existing customer, when a job saves the phone with a blank address, then the last address stays'
);
-- Back to two jobs, so the lookup below reads the count the lines above built.
update customers.customers set job_count = 2 where phone = '+15551234567';

select throws_ok(
  $$select customers.save_for_job('00000000-0000-0000-0000-00000000090a', '(555) 123-4567', 'Carla', '1 Main St')$$,
  '23514', null,
  'Given a phone that is not E.164, when a customer is saved, then the database rejects it'
);

select pg_temp.claims('00000000-0000-0000-0000-0000000009b0');
select customers.save_for_job('00000000-0000-0000-0000-00000000090b', '+15551234567', 'Carla B', '5 Elm St, Dallas');
select results_eq(
  $$select business_id::text, name from customers.customers where phone = '+15551234567' order by business_id$$,
  $$values ('00000000-0000-0000-0000-00000000090a', 'Carla'), ('00000000-0000-0000-0000-00000000090b', 'Carla B')$$,
  'Given the same phone in two businesses, when each saves it, then each business has its own customer'
);

select pg_temp.claims('00000000-0000-0000-0000-0000000009a1');
select throws_ok(
  $$select customers.save_for_job('00000000-0000-0000-0000-00000000090a', '+15559999999', 'Zed', '2 Main St')$$,
  '42501', null,
  'Given a tech, when they save a customer, then the database rejects it'
);

-- Looking up (as the API)

select pg_temp.as_caller('00000000-0000-0000-0000-0000000009a0');
select is(
  customers.find_by_phone('00000000-0000-0000-0000-00000000090a', '+15551234567')
    - 'id' - 'business_id',
  jsonb_build_object('outcome', 'found', 'phone', '+15551234567', 'name', 'Carla',
                     'last_address', '9 Oak Ave, Austin', 'job_count', 2,
                     'last_job_amount_cents', null, 'email', null,
                     'company', null, 'properties', '[]'::jsonb),
  'Given an owner, when they look up a saved phone, then they get the name, last address and past job count'
);
select is(
  customers.find_by_phone('00000000-0000-0000-0000-00000000090a', '+15550000000'),
  '{"outcome": "not_found"}'::jsonb,
  'Given an owner, when they look up a phone with no customer, then the answer is not found'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000009a1');
select throws_ok(
  $$select customers.find_by_phone('00000000-0000-0000-0000-00000000090a', '+15551234567')$$,
  '42501', null,
  'Given a tech, when they look up a customer, then the database rejects it'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000009b0');
select throws_ok(
  $$select customers.find_by_phone('00000000-0000-0000-0000-00000000090a', '+15551234567')$$,
  '42501', null,
  'Given an owner of another business, when they look up this business''s customer, then the database rejects it'
);
reset role;

-- Reading the table as a signed-in user
select pg_temp.claims('00000000-0000-0000-0000-0000000009a1');
set local role authenticated;
create temp table ann_sees as select count(*)::int as n from customers.customers;
reset role;
select pg_temp.claims('00000000-0000-0000-0000-0000000009a0');
set local role authenticated;
create temp table olive_sees as select array_agg(distinct business_id) as ids from customers.customers;
reset role;
select results_eq(
  $$select a.n, o.ids from ann_sees a, olive_sees o$$,
  $$values (0, array['00000000-0000-0000-0000-00000000090a'::uuid])$$,
  'Given customers, when a tech of the business reads the table, then they see none; the owner sees their own business''s only'
);

select is(
  (select coalesce(array_agg(format('%s %s', f, r) order by 1), '{}')
     from unnest(array['customers.find_by_phone(uuid,text)',
                       'customers.save_for_job(uuid,text,text,text)']) f
    cross join (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, f::regprocedure, 'EXECUTE')
          <> (r = 'jovi_api' and f = 'customers.find_by_phone(uuid,text)')),
  '{}'::text[],
  'Given the customer functions, when their grants are checked, then the API role runs only the lookup'
);

select results_eq(
  $$select l.actor_user_id, l.after ->> 'phone', l.after ->> 'name', l.after ->> 'last_address',
           l.after ->> 'job_count'
      from audit.log l join customers.customers c on c.id = l.row_id
     where l.table_name = 'customers.customers' and l.action = 'customers.customers.insert'
       and c.business_id = '00000000-0000-0000-0000-00000000090a'$$,
  $$values ('00000000-0000-0000-0000-0000000009a0'::uuid, 'changed', 'changed', 'changed', '1')$$,
  'Given a saved customer, when the audit log is read, then it keeps no phone, name or address value'
);

select * from finish();
rollback;
