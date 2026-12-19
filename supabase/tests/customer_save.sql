-- B60 acceptance: customer save (a retried create job counts once, edits are logged).
-- Spec: agent-os/specs/2026-12-14-2350-customer-save-tests
-- The API calls create_job as the role jovi_api, with the caller's token claims set. The audit
-- log is read as the database owner (no app role may read it).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000060a0', '+15550006010', now()),
  ('00000000-0000-0000-0000-0000000060a1', '+15550006011', now()),
  ('00000000-0000-0000-0000-0000000060b0', '+15550006020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000060a0', '+15550006010', 'Olive'),
  ('00000000-0000-0000-0000-0000000060a1', '+15550006011', 'Ann'),
  ('00000000-0000-0000-0000-0000000060b0', '+15550006020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000600a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000600b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000060ad', '00000000-0000-0000-0000-00000000600a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000060ae', '00000000-0000-0000-0000-00000000600a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000060bd', '00000000-0000-0000-0000-00000000600b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000600a'::uuid, '00000000-0000-0000-0000-0000000060ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000600b', '00000000-0000-0000-0000-0000000060bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060a0', '00000000-0000-0000-0000-0000000060ad', null),
  ('00000000-0000-0000-0000-00000000600a', '00000000-0000-0000-0000-0000000060a1', '00000000-0000-0000-0000-0000000060ae', 35),
  ('00000000-0000-0000-0000-00000000600b', '00000000-0000-0000-0000-0000000060b0', '00000000-0000-0000-0000-0000000060bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, fields) values
  ('00000000-0000-0000-0000-0000000060e1', '00000000-0000-0000-0000-00000000600a', 'car_lockout', 'Car lockout', 'car', 30, '[]'),
  ('00000000-0000-0000-0000-0000000060e3', '00000000-0000-0000-0000-00000000600b', 'rekey', 'Rekey', 'key', 60, '[]');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- A Key Pro job. The open-job warning is allowed, so a second job for one phone goes through.
create function pg_temp.key_pro_job(job uuid, phone text, name text, address text) returns jsonb
language sql as $$
  select jobs.create_job(job, '00000000-0000-0000-0000-00000000600a', phone, name, address,
    '00000000-0000-0000-0000-0000000060e1', null, false, null, null, null, '{}', true)
$$;

-- The SQLSTATE a statement fails with, or null when it works.
create function pg_temp.fails_with(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;

create function pg_temp.customer_id(business uuid, customer_phone text) returns uuid
language sql as $$
  select id from customers.customers
   where business_id = customer_id.business and phone = customer_id.customer_phone and deleted_at is null
$$;

-- Retried create job

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c1', '+15556000001', 'Carla', '1 Main St, Austin');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c1', '+15556000001', 'Carla', '1 Main St, Austin');
reset role;
select results_eq(
  $$select count(*)::int, max(job_count) from customers.customers
     where business_id = '00000000-0000-0000-0000-00000000600a' and phone = '+15556000001'$$,
  $$values (1, 1)$$,
  'Given a job created for a new phone, when the same job id is sent again, then the business has one customer for the phone with a job count of 1'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
create temp table third_send as select pg_temp.key_pro_job(
  '00000000-0000-0000-0000-0000000060c1', '+15556000001', 'Carlos', '9 Oak Ave, Austin') as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', c.name, c.last_address, c.job_count
      from third_send a, customers.customers c
     where c.business_id = '00000000-0000-0000-0000-00000000600a' and c.phone = '+15556000001'$$,
  $$values ('existing', 'Carla', '1 Main St, Austin', 1)$$,
  'Given a job created for a new phone, when the same job id is sent again with another name and address, then the answer is existing and the customer keeps the first name and last address'
);

select results_eq(
  $$select count(*) filter (where action = 'customers.customers.insert')::int,
           count(*) filter (where action = 'customers.customers.update')::int
      from audit.log
     where table_name = 'customers.customers'
       and row_id = pg_temp.customer_id('00000000-0000-0000-0000-00000000600a', '+15556000001')$$,
  $$values (1, 0)$$,
  'Given a job sent three times with the same id, when the audit log is read, then it has one customer insert and no customer update'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c2', '+15556000001', 'Carla', '1 Main St, Austin');
reset role;
select is(
  (select job_count from customers.customers
    where business_id = '00000000-0000-0000-0000-00000000600a' and phone = '+15556000001'),
  2,
  'Given a retried job, when a new job with a new id is created for the same phone, then the job count is 2'
);

-- Audit of a customer change

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c3', '+15556000002', 'Dana', '2 Pine St, Austin');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c4', '+15556000002', 'Dana Ray', '3 Lake Rd, Austin');
reset role;
create temp table name_change as
  select l.changed_columns, l.before, l.after from audit.log l
   where l.action = 'customers.customers.update'
     and l.row_id = pg_temp.customer_id('00000000-0000-0000-0000-00000000600a', '+15556000002');

select results_eq(
  $$select changed_columns @> array['last_address', 'name'],
           before ->> 'name', after ->> 'name', before ->> 'last_address', after ->> 'last_address'
      from name_change$$,
  $$values (true, 'changed', 'changed', 'changed', 'changed')$$,
  'Given a saved customer, when a new job saves a new name and address, then the audit row lists `last_address` and `name` among the changed columns with "changed" before and after, never the values'
);

select results_eq(
  $$select (before ->> 'job_count')::int, (after ->> 'job_count')::int from name_change$$,
  $$values (1, 2)$$,
  'Given a saved customer, when a new job saves a new name and address, then the audit row keeps the job count before and after (1 and 2)'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c5', '+15556000003', 'Eve', '4 Hill St, Austin');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c6', '+15556000003', null, '4 Hill St, Austin');
reset role;
select results_eq(
  $$select 'job_count' = any(changed_columns),
           changed_columns && array['name', 'last_address', 'phone']
      from audit.log
     where action = 'customers.customers.update'
       and row_id = pg_temp.customer_id('00000000-0000-0000-0000-00000000600a', '+15556000003')$$,
  $$values (true, false)$$,
  'Given a saved customer, when a new job saves the phone with no name and the same address, then the audit row lists `job_count` and no `name`, `last_address` or `phone`'
);

select results_eq(
  $$select count(distinct l.id)::int > 0,
           count(*) filter (where kv.key in ('phone', 'name', 'last_address') and kv.value <> 'changed')::int,
           count(*) filter (where kv.value ~ '(\+1555|Carl|Dana|Eve|Finn|St, Austin|Ave, Austin|Rd, Austin)')::int
      from audit.log l
      cross join lateral (
        select key, value from jsonb_each_text(coalesce(l.before, '{}'))
        union all select key, value from jsonb_each_text(coalesce(l.after, '{}'))) kv
     where l.table_name = 'customers.customers'$$,
  $$values (true, 0, 0)$$,
  'Given customer updates, when every customer audit row is read, then no before or after holds the phone, a name or an address value'
);

-- Permissions

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a0');
select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c9', '+15556000004', 'Finn', '6 Bay St, Austin');
reset role;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000060b0');
create temp table bob_send as select jobs.create_job(
  '00000000-0000-0000-0000-0000000060c9', '00000000-0000-0000-0000-00000000600b', '+15556000004',
  'Finn', '6 Bay St, Dallas', '00000000-0000-0000-0000-0000000060e3', null, false, null, null,
  null, '{}', true) as answer;
reset role;
select results_eq(
  $$select a.answer, c.job_count,
           (select count(*)::int from customers.customers
             where business_id = '00000000-0000-0000-0000-00000000600b')
      from bob_send a, customers.customers c
     where c.business_id = '00000000-0000-0000-0000-00000000600a' and c.phone = '+15556000004'$$,
  $$values ('{"outcome": "id_taken"}'::jsonb, 1, 0)$$,
  'Given another business''s owner, when they send the same job id, then the answer is id taken and the first business''s customer still has a job count of 1'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000060a1');
create temp table tech_sends as select
  pg_temp.fails_with($$select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c7', '+15556000009', 'Zed', '5 Elm St')$$) as new_phone,
  pg_temp.fails_with($$select pg_temp.key_pro_job('00000000-0000-0000-0000-0000000060c8', '+15556000001', 'Zed', '5 Elm St')$$) as saved_phone;
reset role;
select results_eq(
  $$select t.new_phone, t.saved_phone,
           (select count(*)::int from customers.customers where phone = '+15556000009'),
           (select job_count from customers.customers
             where business_id = '00000000-0000-0000-0000-00000000600a' and phone = '+15556000001'),
           (select count(*)::int from jobs.jobs
             where id in ('00000000-0000-0000-0000-0000000060c7', '00000000-0000-0000-0000-0000000060c8'))
      from tech_sends t$$,
  $$values ('42501', '42501', 0, 2, 0)$$,
  'Given a tech, when they send a create job, then the database rejects it and no customer is saved or counted'
);

select * from finish();
rollback;
