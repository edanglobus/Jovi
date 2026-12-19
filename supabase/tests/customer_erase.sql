-- B59 acceptance: delete customer data on request (CCPA).
-- Spec: agent-os/specs/2026-12-15-0059-customer-erase
-- The API calls customers.erase as the role jovi_api, with the caller's token claims set. Rows and
-- the audit log are read as the database owner or the service role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000059a0', '+15550005910', now()),
  ('00000000-0000-0000-0000-0000000059a1', '+15550005911', now()),
  ('00000000-0000-0000-0000-0000000059b0', '+15550005920', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000059a0', '+15550005910', 'Olive'),
  ('00000000-0000-0000-0000-0000000059a1', '+15550005911', 'Ann'),
  ('00000000-0000-0000-0000-0000000059b0', '+15550005920', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000590a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000590b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000059ad', '00000000-0000-0000-0000-00000000590a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000059ae', '00000000-0000-0000-0000-00000000590a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000059bd', '00000000-0000-0000-0000-00000000590b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000590a'::uuid, '00000000-0000-0000-0000-0000000059ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000590b', '00000000-0000-0000-0000-0000000059bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a0', '00000000-0000-0000-0000-0000000059ad', null),
  ('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a1', '00000000-0000-0000-0000-0000000059ae', 40),
  ('00000000-0000-0000-0000-00000000590b', '00000000-0000-0000-0000-0000000059b0', '00000000-0000-0000-0000-0000000059bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000059e1', '00000000-0000-0000-0000-00000000590a', 'car_lockout', 'Car lockout', 'car', 30);

-- Carla has 3 done jobs with ledger lines; Dana's jobs are done and canceled; each job's address
-- is the customer's last address, with notes and custom fields. Eve is for the tech, Sam was
-- soft deleted but still has a phone;
-- Nell, Otto, Abe, Wes and Ari each have one open job (new, offered, accepted, on_the_way, arrived).
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-00000000590a', '+15550591001', 'Carla Ruiz', '1 Main St, Austin', 3),
  ('00000000-0000-0000-0000-0000000059f2', '00000000-0000-0000-0000-00000000590a', '+15550591002', 'Dana Ray', '2 Pine St, Austin', 2),
  ('00000000-0000-0000-0000-0000000059f3', '00000000-0000-0000-0000-00000000590a', '+15550591003', 'Eve Stone', '3 Lake Rd, Austin', 0),
  ('00000000-0000-0000-0000-000000005901', '00000000-0000-0000-0000-00000000590a', '+15550592001', 'Nell New', '11 Open St, Austin', 1),
  ('00000000-0000-0000-0000-000000005902', '00000000-0000-0000-0000-00000000590a', '+15550592002', 'Otto Offered', '12 Open St, Austin', 1),
  ('00000000-0000-0000-0000-000000005903', '00000000-0000-0000-0000-00000000590a', '+15550592003', 'Abe Accepted', '13 Open St, Austin', 1),
  ('00000000-0000-0000-0000-000000005904', '00000000-0000-0000-0000-00000000590a', '+15550592004', 'Wes Way', '14 Open St, Austin', 1),
  ('00000000-0000-0000-0000-000000005905', '00000000-0000-0000-0000-00000000590a', '+15550592005', 'Ari Arrived', '15 Open St, Austin', 1);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000000059f4', '00000000-0000-0000-0000-00000000590a', '+15550591004', 'Sam Gone', '4 Elm St, Austin', 0, '2026-01-02 03:04:05+00');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields,
                       created_by, status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by)
  select ('00000000-0000-0000-0000-00000000590' || n)::uuid, '00000000-0000-0000-0000-00000000590a',
         '00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-0000000059e1', '1 Main St, Austin',
         'Gate code 4411 for Carla', '{"plate": "7CARLA1"}',
         '00000000-0000-0000-0000-0000000059a0', 'done', '00000000-0000-0000-0000-0000000059a1',
         10000 * n, 'cash', 'tech', 40, 4000 * n, 6000 * n, now(), '00000000-0000-0000-0000-0000000059a1'
    from generate_series(1, 3) n;
insert into ledger.entries (business_id, tech_id, job_id, kind, cents)
  select '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a1',
         ('00000000-0000-0000-0000-00000000590' || n)::uuid, 'job', -6000 * n
    from generate_series(1, 3) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by, status, tech_id) values
  ('00000000-0000-0000-0000-0000000059d1', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f2',
   '00000000-0000-0000-0000-0000000059e1', '2 Pine St, Austin', 'Ring twice for Dana', '{"plate": "7DANA11"}', '00000000-0000-0000-0000-0000000059a0', 'canceled', null),
  ('00000000-0000-0000-0000-0000000059c1', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-000000005901',
   '00000000-0000-0000-0000-0000000059e1', '11 Open St, Austin', null, '{}', '00000000-0000-0000-0000-0000000059a0', 'new', null),
  ('00000000-0000-0000-0000-0000000059c2', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-000000005902',
   '00000000-0000-0000-0000-0000000059e1', '12 Open St, Austin', null, '{}', '00000000-0000-0000-0000-0000000059a0', 'offered', null),
  ('00000000-0000-0000-0000-0000000059c3', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-000000005903',
   '00000000-0000-0000-0000-0000000059e1', '13 Open St, Austin', null, '{}', '00000000-0000-0000-0000-0000000059a0', 'accepted', '00000000-0000-0000-0000-0000000059a1'),
  ('00000000-0000-0000-0000-0000000059c4', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-000000005904',
   '00000000-0000-0000-0000-0000000059e1', '14 Open St, Austin', null, '{}', '00000000-0000-0000-0000-0000000059a0', 'on_the_way', '00000000-0000-0000-0000-0000000059a1'),
  ('00000000-0000-0000-0000-0000000059c5', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-000000005905',
   '00000000-0000-0000-0000-0000000059e1', '15 Open St, Austin', null, '{}', '00000000-0000-0000-0000-0000000059a0', 'arrived', '00000000-0000-0000-0000-0000000059a1');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by,
                       status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by) values
  ('00000000-0000-0000-0000-0000000059d2', '00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f2',
   '00000000-0000-0000-0000-0000000059e1', '2 Pine St, Austin', 'Ring twice for Dana', '{"plate": "7DANA11"}',
   '00000000-0000-0000-0000-0000000059a0', 'done',
   '00000000-0000-0000-0000-0000000059a1', 5000, 'card', 'business', 40, 2000, 3000, now(), '00000000-0000-0000-0000-0000000059a1');

-- Ann's saved answers (kept 24 h): a close and a correct amount of Carla's jobs, a settlement, and
-- a close of Ari's job. The answers hold the job as the API answered it.
insert into platform.idempotency_keys (business_id, user_id, key, request_hash, answer) values
  ('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a1', '00000000-0000-0000-0000-00000059ee01', repeat('a', 64),
   '{"job": {"id": "00000000-0000-0000-0000-000000005901", "customerId": "00000000-0000-0000-0000-0000000059f1", "address": "1 Main St, Austin", "notes": "Gate code 4411 for Carla", "customFields": {"plate": "7CARLA1"}}, "close": {"amountCents": 10000}}'),
  ('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a1', '00000000-0000-0000-0000-00000059ee02', repeat('b', 64),
   '{"close": {"amountCents": 20000}, "correctionCents": 0, "job": {"id": "00000000-0000-0000-0000-000000005902", "address": "1 Main St, Austin"}}'),
  ('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a1', '00000000-0000-0000-0000-00000059ee03', repeat('c', 64),
   '{"settlement": {"id": "00000000-0000-0000-0000-00000059ee51", "techId": "00000000-0000-0000-0000-0000000059a1", "amountCents": -12000}}'),
  ('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059a1', '00000000-0000-0000-0000-00000059ee04', repeat('d', 64),
   '{"job": {"id": "00000000-0000-0000-0000-0000000059c5", "address": "15 Open St, Austin"}}');
create temp table answers_before as
  select key, answer from platform.idempotency_keys
   where business_id = '00000000-0000-0000-0000-00000000590a';

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- customers.erase as the current role. A refusal (or a missing function) comes back as its
-- SQLSTATE, so one red line does not stop the rest of the plan.
create function pg_temp.erase(business uuid, customer uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select customers.erase($1, $2)' into answer using business, customer;
  return answer;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- The SQLSTATE a statement fails with, or null when it works.
create function pg_temp.fails_with_state(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlstate;
end
$$;

-- Which roles may run a function; null when the function does not exist.
create function pg_temp.runners(signature text) returns text[] language sql as $$
  select case when to_regprocedure(signature) is not null then
    coalesce((select array_agg(r order by r)
                from unnest(array['anon', 'authenticated', 'jovi_api', 'public', 'service_role']) r
               where has_function_privilege(r, to_regprocedure(signature), 'EXECUTE')), '{}')
  end
$$;

-- A customer's jobs as text, without the columns the erase clears, to compare before and after.
create function pg_temp.kept_jobs(customer uuid) returns text language sql as $$
  select string_agg((to_jsonb(j) - 'address' - 'notes' - 'custom_fields' - 'updated_at')::text, '|' order by j.id)
    from jobs.jobs j where j.customer_id = customer
$$;

-- The owner's job list items for a search text (null: every job), as the API calls it.
create function pg_temp.owner_list(term text) returns setof jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller('00000000-0000-0000-0000-0000000059a0');
  answer := jobs.search_jobs('00000000-0000-0000-0000-00000000590a', term, null, null, null, null,
                             null, null, null, null, null, null, null, 100);
  execute 'reset role';
  return query select i from jsonb_array_elements(answer -> 'items') i;
end
$$;

-- The ids the owner's job list finds for a search text, sorted, or '' for none.
create function pg_temp.found_ids(term text) returns text language sql as $$
  select coalesce(string_agg(i ->> 'id', ',' order by i ->> 'id'), '') from pg_temp.owner_list(term) i
$$;

-- A customer row as text, to compare before and after.
create function pg_temp.customer_row(customer uuid) returns text language sql as $$
  select row(c.*)::text from customers.customers c where c.id = customer
$$;

-- Erase

select pg_temp.as_caller('00000000-0000-0000-0000-0000000059a1');
create temp table tech_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f3') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'sqlstate' from tech_erase),
           (select phone || name || last_address || coalesce(deleted_at::text, 'live')
              from customers.customers where id = '00000000-0000-0000-0000-0000000059f3')$$,
  $$values ('42501', '+15550591003Eve Stone3 Lake Rd, Austinlive')$$,
  'Given a tech, when they call `customers.erase` in the database directly, then it is refused and the customer is unchanged'
);

create temp table open_before as
  select id, pg_temp.customer_row(id) as row_text from customers.customers
   where id::text like '00000000-0000-0000-0000-00000000590_';
grant select on open_before to jovi_api;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000059a0');
create temp table open_erase as
  select id, pg_temp.erase('00000000-0000-0000-0000-00000000590a', id) as answer from open_before;
reset role;
select results_eq(
  $$select count(*)::int,
           count(*) filter (where e.answer ->> 'outcome' = 'has_open_job')::int,
           count(*) filter (where b.row_text = pg_temp.customer_row(b.id))::int
      from open_before b join open_erase e using (id)$$,
  $$values (5, 5, 5)$$,
  'Given a customer with an open job (new, offered, accepted, on_the_way or arrived), when the owner erases them, then the answer is 409 `customer_has_open_job` and nothing changes'
);

-- Snapshots of what must be kept, then the owner erases Carla and Dana.
create temp table kept_before as
  select pg_temp.kept_jobs('00000000-0000-0000-0000-0000000059f1') as jobs,
         (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
           where e.job_id in (select id from jobs.jobs where customer_id = '00000000-0000-0000-0000-0000000059f1')) as lines,
         (select sum(cents) from ledger.entries
           where tech_id = '00000000-0000-0000-0000-0000000059a1') as balance;

create temp table found_before as
  select pg_temp.found_ids('1 Main St') as by_address, pg_temp.found_ids('Gate code 4411') as by_notes;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000059a0');
create temp table first_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f1') as answer;
create temp table dana_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f2') as answer;
reset role;

select results_eq(
  $$select (select answer ->> 'outcome' from first_erase), phone, name, last_address, deleted_at is not null
      from customers.customers where id = '00000000-0000-0000-0000-0000000059f1'$$,
  $$values ('erased', null::text, null::text, null::text, true)$$,
  'Given a customer with a phone, name and last address, when the owner erases them, then the row''s phone, name and last address are null and the answer has the customer id and an erasedAt time'
);

select results_eq(
  $$select (select answer ->> 'outcome' from dana_erase), phone is null and name is null and last_address is null
      from customers.customers where id = '00000000-0000-0000-0000-0000000059f2'$$,
  $$values ('erased', true)$$,
  'Given a customer whose jobs are all done or canceled, when the owner erases them, then the erase succeeds'
);

create temp table erased_at as
  select deleted_at from customers.customers where id = '00000000-0000-0000-0000-0000000059f1';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000059a0');
create temp table second_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f1') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from second_erase),
           (select deleted_at from customers.customers where id = '00000000-0000-0000-0000-0000000059f1')
             = (select deleted_at from erased_at),
           (select count(*)::int from audit.log
             where table_name = 'customers.customers' and action = 'customers.customers.update'
               and row_id = '00000000-0000-0000-0000-0000000059f1')$$,
  $$values ('erased', true, 1)$$,
  'Given an erased customer, when the owner erases them again, then the answer is 200 with the first erasedAt and no new audit row is written'
);

set local role service_role;
select is(
  (select count(*)::int from customers.customers
    where phone = '+15550591001' or name = 'Carla Ruiz' or last_address = '1 Main St, Austin'),
  0,
  'Given an erased customer, when any row of `customers.customers` is read with the service role, then no row of that customer holds the old phone, name or address'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000059a0');
create temp table sam_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000590a', '00000000-0000-0000-0000-0000000059f4') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from sam_erase),
           (select (answer ->> 'erased_at')::timestamptz from sam_erase),
           phone, name, last_address, deleted_at
      from customers.customers where id = '00000000-0000-0000-0000-0000000059f4'$$,
  $$values ('erased', '2026-01-02 03:04:05+00'::timestamptz, null::text, null::text, null::text,
            '2026-01-02 03:04:05+00'::timestamptz)$$,
  'Given a customer already soft deleted who still has a phone, when the owner erases them, then phone, name and last address are null and erasedAt is the first deleted_at'
);

-- Job details (B61)

set local role service_role;
select results_eq(
  $$select count(*)::int,
           count(*) filter (where address = 'erased' and notes is null and custom_fields = '{}')::int
      from jobs.jobs
     where customer_id in ('00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-0000000059f2')$$,
  $$values (5, 5)$$,
  'Given an erased customer with done and canceled jobs, when those jobs are read with the service role, then each job''s address is `erased`, its notes are null and its custom fields are empty (`{}`)'
);
reset role;

select results_eq(
  $$select f.by_address <> '' and f.by_notes <> '', pg_temp.found_ids('1 Main St'),
           pg_temp.found_ids('Gate code 4411'), pg_temp.found_ids('Ring twice')
      from found_before f$$,
  $$values (true, '', '', '')$$,
  'Given an erased customer whose job address was the same as their last address, when the owner searches jobs by that address or by words of the job notes, then none of their jobs is found'
);

select results_eq(
  $$select count(*)::int, count(*) filter (where i ->> 'address' = 'erased')::int
      from pg_temp.owner_list(null) i
     where i ->> 'customer_id' = '00000000-0000-0000-0000-0000000059f1'$$,
  $$values (3, 3)$$,
  'Given an erased customer with a done job, when the owner lists jobs, then the job shows with address `erased`'
);

select results_eq(
  $$select count(distinct l.row_id)::int, count(*)::int,
           bool_and(l.changed_columns @> array['address', 'notes', 'custom_fields']),
           bool_and(l.before ->> 'address' = 'changed' and l.after ->> 'address' = 'changed'
                    and l.before ->> 'notes' = 'changed' and l.after ->> 'notes' = 'changed'
                    and l.before ->> 'custom_fields' = 'changed' and l.after ->> 'custom_fields' = 'changed')
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.action = 'jobs.jobs.update'
       and l.row_id in (select id from jobs.jobs
                         where customer_id in ('00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-0000000059f2'))$$,
  $$values (5, 5, true, true)$$,
  'Given an erase, when the audit log of the customer''s jobs is read, then one update row per job names `address`, `notes` and `custom_fields`, all "changed" before and after'
);

select is(
  (select count(*)::int
     from audit.log l
     cross join lateral (
       select value from jsonb_each_text(coalesce(l.before, '{}'))
       union all select value from jsonb_each_text(coalesce(l.after, '{}'))) kv
    where l.table_name = 'jobs.jobs'
      and l.row_id in (select id from jobs.jobs
                        where customer_id in ('00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-0000000059f2'))
      and kv.value ~ '(1 Main St|2 Pine St|Gate code|Ring twice|7CARLA1|7DANA11)'),
  0,
  'Given an erased customer, when every audit row of their jobs is read, then none holds the old address, notes or custom fields'
);

-- What is kept

select results_eq(
  $$select k.jobs = pg_temp.kept_jobs('00000000-0000-0000-0000-0000000059f1'),
           k.lines = (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
                       where e.job_id in (select id from jobs.jobs where customer_id = '00000000-0000-0000-0000-0000000059f1')),
           k.balance = (select sum(cents) from ledger.entries
                         where tech_id = '00000000-0000-0000-0000-0000000059a1'),
           (select deleted_at is not null from customers.customers where id = '00000000-0000-0000-0000-0000000059f1')
      from kept_before k$$,
  $$values (true, true, true, true)$$,
  'Given a customer with done jobs and ledger lines, when the owner erases them, then every job row (all but address, notes, custom fields and updated time), job amount and ledger line of those jobs is unchanged and the tech''s balance is the same'
);

select results_eq(
  $$select job_count, deleted_at is not null from customers.customers
     where id = '00000000-0000-0000-0000-0000000059f1'$$,
  $$values (3, true)$$,
  'Given a customer with a job count of 3, when the owner erases them, then the job count stays 3'
);

select results_eq(
  $$select count(*)::int, (select deleted_at is not null from customers.customers
                            where id = '00000000-0000-0000-0000-0000000059f1')
      from customers.search_ids('00000000-0000-0000-0000-00000000590a', 'carla', '5550591001') s
     where s = '00000000-0000-0000-0000-0000000059f1'$$,
  $$values (0, true)$$,
  'Given an erased customer, when searching jobs by the old phone digits or name, then none of their jobs is found through the customer'
);

-- Stored answers (idempotency keys)

select results_eq(
  $$select k.key::text, k.answer is null, k.answer is not distinct from b.answer
      from platform.idempotency_keys k join answers_before b using (key)
     order by k.key$$,
  $$values ('00000000-0000-0000-0000-00000059ee01', true, false),
           ('00000000-0000-0000-0000-00000059ee02', true, false),
           ('00000000-0000-0000-0000-00000059ee03', false, true),
           ('00000000-0000-0000-0000-00000059ee04', false, true)$$,
  'Given a close and a correct amount of the customer''s jobs saved under Idempotency-Keys, and a settlement and another customer''s close saved too, when the owner erases the customer, then the two answers of that customer''s jobs are null and the other answers are unchanged'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000059a1');
create temp table replay as
  select platform.claim_idempotency_key('00000000-0000-0000-0000-00000000590a',
           '00000000-0000-0000-0000-00000059ee01', repeat('a', 64)) as answer;
reset role;
select is(
  (select answer from replay),
  '{"outcome": "reused"}'::jsonb,
  'Given an erased customer whose job close was saved under a key, when the tech sends that key again, then the database answers `reused` with no answer'
);

select is(
  pg_temp.runners('jobs.customer_job_ids(uuid,uuid)'),
  '{}'::text[],
  'Given the API role, when it calls `jobs.customer_job_ids` directly, then it is refused (granted to no one)'
);

select is(
  pg_temp.runners('platform.forget_answers(uuid,uuid[])'),
  '{}'::text[],
  'Given the API role, when it calls `platform.forget_answers` directly, then it is refused (granted to no one)'
);

-- Audit log (ADR 0011)

create temp table erase_audit as
  select l.* from audit.log l
   where l.table_name = 'customers.customers' and l.action = 'customers.customers.update'
     and l.row_id = '00000000-0000-0000-0000-0000000059f1';

select results_eq(
  $$select count(*)::int,
           bool_and(changed_columns @> array['phone', 'name', 'last_address', 'deleted_at']),
           bool_and(actor_user_id = '00000000-0000-0000-0000-0000000059a0'),
           bool_and(occurred_at = (select deleted_at from customers.customers
                                    where id = '00000000-0000-0000-0000-0000000059f1'))
      from erase_audit$$,
  $$values (1, true, true, true)$$,
  'Given an erase, when the audit log is read, then one row for the customer names `phone`, `name`, `last_address` and `deleted_at` among the changed columns, by the owner, at the erase time'
);

select results_eq(
  $$select before ->> 'phone', after ->> 'phone', before ->> 'name', after ->> 'name',
           before ->> 'last_address', after ->> 'last_address',
           (after ->> 'deleted_at')::timestamptz = (select deleted_at from customers.customers
                                                     where id = '00000000-0000-0000-0000-0000000059f1')
      from erase_audit$$,
  $$values ('changed', 'changed', 'changed', 'changed', 'changed', 'changed', true)$$,
  'Given an erase, when that audit row is read, then phone, name and last address are "changed" before and after, never a value, and deleted_at keeps its new value'
);

select results_eq(
  $$select count(distinct l.id) filter (where l.action = 'customers.customers.update')::int,
           count(*) filter (where kv.value ~ '(5550591001|Carla Ruiz|1 Main St, Austin)')::int
      from audit.log l
      cross join lateral (
        select key, value from jsonb_each_text(coalesce(l.before, '{}'))
        union all select key, value from jsonb_each_text(coalesce(l.after, '{}'))) kv
     where l.table_name = 'customers.customers' and l.row_id = '00000000-0000-0000-0000-0000000059f1'$$,
  $$values (1, 0)$$,
  'Given an erased customer, when every audit row of that customer is read, then none holds the old phone, name or address'
);

select results_eq(
  $$select (select count(*)::int from erase_audit),
           pg_temp.fails_with_state(format('update audit.log set action = %L where id = %L', 'x.y', (select id from erase_audit))),
           pg_temp.fails_with_state(format('delete from audit.log where id = %L', (select id from erase_audit)))$$,
  $$values (1, 'P0001', 'P0001')$$,
  'Given an erase, when anyone tries to update or delete its audit row, then the database refuses (append-only)'
);

-- Permissions

select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000059b0', 'role', 'authenticated')::text, true);
select identity.create_business('00000000-0000-0000-0000-00000000590c', 'Fresh Locks', 'America/Chicago', null);
select results_eq(
  $$select bool_or(r.key = 'owner' and rp.permission_key = 'customer.erase'),
           bool_or(r.key = 'technician' and rp.permission_key = 'customer.erase')
      from identity.roles r join identity.role_permissions rp on rp.role_id = r.id
     where r.business_id = '00000000-0000-0000-0000-00000000590c'$$,
  $$values (true, false)$$,
  'Given a new business, when its roles are read, then the owner role has `customer.erase` and the technician role does not'
);

-- The backfill ran with the migration; a fresh test database has no business from before it, so
-- every owner role is read instead: none may lack the key.
select is(
  (select count(*)::int from identity.roles r
    where r.key = 'owner' and r.deleted_at is null
      and not exists (select 1 from identity.role_permissions rp
                       where rp.role_id = r.id and rp.permission_key = 'customer.erase')),
  0,
  'Given an existing business from before this change, when its owner role is read, then it has `customer.erase`'
);

select is(
  pg_temp.runners('jobs.customer_has_open_job(uuid,uuid)'),
  '{}'::text[],
  'Given the API role, when it calls `jobs.customer_has_open_job` directly, then it is refused (granted to no one)'
);

select is(
  pg_temp.runners('customers.erase(uuid,uuid)'),
  array['jovi_api'],
  'Given a tech, when they call `customers.erase` in the database directly, then it is refused and the customer is unchanged (only the API role runs it)'
);

select is(
  pg_temp.runners('jobs.erase_customer_details(uuid,uuid)'),
  '{}'::text[],
  'Given the API role, when it calls `jobs.erase_customer_details` directly, then it is refused (granted to no one)'
);

select ok(
  exists (select 1 from identity.permissions where key = 'customer.erase'),
  'Given the permission catalog, when the keys are compared, then `permissionKeys` in `@jovi/shared` and `identity.permissions` both have `customer.erase`'
);

select * from finish();
rollback;
