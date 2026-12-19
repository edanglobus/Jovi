-- B230 acceptance: erased customers are erased again after any restore.
-- Spec: agent-os/specs/2026-12-18-2231-re-erase-after-restore
-- The owner erases through customers.erase as the role jovi_api. A restored copy from before an
-- erase is simulated by putting the personal values back as the database owner, with triggers
-- off (replica mode), like a dump restore. platform.re_erase runs as the database owner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000230a0', '+15550023010', now()),
  ('00000000-0000-0000-0000-0000000230a1', '+15550023011', now()),
  ('00000000-0000-0000-0000-0000000230b0', '+15550023020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000230a0', '+15550023010', 'Olive'),
  ('00000000-0000-0000-0000-0000000230a1', '+15550023011', 'Ann'),
  ('00000000-0000-0000-0000-0000000230b0', '+15550023020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000230a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000230b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000230ad', '00000000-0000-0000-0000-00000000230a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000230ae', '00000000-0000-0000-0000-00000000230a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000230bd', '00000000-0000-0000-0000-00000000230b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000230a'::uuid, '00000000-0000-0000-0000-0000000230ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000230b', '00000000-0000-0000-0000-0000000230bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a0', '00000000-0000-0000-0000-0000000230ad', null),
  ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a1', '00000000-0000-0000-0000-0000000230ae', 40),
  ('00000000-0000-0000-0000-00000000230b', '00000000-0000-0000-0000-0000000230b0', '00000000-0000-0000-0000-0000000230bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000230e1', '00000000-0000-0000-0000-00000000230a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000230e2', '00000000-0000-0000-0000-00000000230b', 'rekey', 'Rekey', 'key', 60);

-- Carla (f1) has a done job (c1, with a ledger line and GPS points) and a canceled job (c2).
-- Dana (f2) has an open job (c3). Nell (f3) has an open job (c4). Otto (f4) was erased before
-- this change. Zed (z1) is Bob Locks' customer.
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000230f1', '00000000-0000-0000-0000-00000000230a', '+15552301001', 'Carla Ruiz', 'carla@example.com', '1 Main St, Austin', 2),
  ('00000000-0000-0000-0000-0000000230f2', '00000000-0000-0000-0000-00000000230a', '+15552301002', 'Dana Ray', 'dana@example.com', '2 Pine St, Austin', 1),
  ('00000000-0000-0000-0000-0000000230f3', '00000000-0000-0000-0000-00000000230a', '+15552301003', 'Nell New', null, '3 Lake Rd, Austin', 1),
  ('00000000-0000-0000-0000-0000000230b1', '00000000-0000-0000-0000-00000000230b', '+15552301009', 'Zed Park', 'zed@example.com', '9 Elm St, Dallas', 0);
insert into customers.customers (id, business_id, phone, name, email, last_address, job_count, deleted_at) values
  ('00000000-0000-0000-0000-0000000230f4', '00000000-0000-0000-0000-00000000230a', null, null, null, null, 0, '2026-01-02 03:04:05+00');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields,
                       created_by, status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by) values
  ('00000000-0000-0000-0000-0000000230c1', '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f1',
   '00000000-0000-0000-0000-0000000230e1', '1 Main St, Austin', 'Gate code 4411 for Carla', '{"plate": "7CARLA1"}',
   '00000000-0000-0000-0000-0000000230a0', 'done', '00000000-0000-0000-0000-0000000230a1',
   10000, 'cash', 'tech', 40, 4000, 6000, now(), '00000000-0000-0000-0000-0000000230a1');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields,
                       created_by, status, tech_id, closed_at, closed_by, cancel_reason) values
  ('00000000-0000-0000-0000-0000000230c2', '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f1',
   '00000000-0000-0000-0000-0000000230e1', '1 Main St, Austin', 'Carla Ruiz was away', '{}',
   '00000000-0000-0000-0000-0000000230a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000230a0',
   'Carla Ruiz was away');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields,
                       created_by, status, tech_id) values
  ('00000000-0000-0000-0000-0000000230c3', '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f2',
   '00000000-0000-0000-0000-0000000230e1', '2 Pine St, Austin', 'Ring twice for Dana', '{"plate": "7DANA11"}',
   '00000000-0000-0000-0000-0000000230a0', 'accepted', '00000000-0000-0000-0000-0000000230a1'),
  ('00000000-0000-0000-0000-0000000230c4', '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f3',
   '00000000-0000-0000-0000-0000000230e1', '3 Lake Rd, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000230a0', 'new', null);
insert into ledger.entries (business_id, tech_id, job_id, kind, cents) values
  ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a1', '00000000-0000-0000-0000-0000000230c1', 'job', -6000);
insert into jobs.job_events (business_id, job_id, from_status, to_status, user_id, lat, lng, accuracy_m)
  select '00000000-0000-0000-0000-00000000230a', j, s.from_status, s.to_status,
         '00000000-0000-0000-0000-0000000230a1', 30.2672, -97.7431, 5
    from unnest(array['00000000-0000-0000-0000-0000000230c1'::uuid, '00000000-0000-0000-0000-0000000230c3']) j
   cross join (values ('assigned', 'on_the_way'), ('on_the_way', 'arrived')) s(from_status, to_status);

-- Ann's saved answers: a close of Carla's job (holds it), and a settlement.
insert into platform.idempotency_keys (business_id, user_id, key, request_hash, answer) values
  ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a1', '00000000-0000-0000-0000-00000230ee01', repeat('a', 64),
   '{"job": {"id": "00000000-0000-0000-0000-0000000230c1", "address": "1 Main St, Austin", "notes": "Gate code 4411 for Carla"}, "close": {"amountCents": 10000}}'),
  ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a1', '00000000-0000-0000-0000-00000230ee02', repeat('b', 64),
   '{"settlement": {"id": "00000000-0000-0000-0000-00000230ee51", "amountCents": -6000}}');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- customers.erase as the current role; a refusal (or a missing function) comes back as its SQLSTATE.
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

-- A statement's single value as text, or its SQLSTATE prefixed with "error " when it fails.
create function pg_temp.value_or_state(statement text) returns text language plpgsql as $$
declare
  answer text;
begin
  execute statement into answer;
  return answer;
exception when others then
  return 'error ' || sqlstate;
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

-- The list rows of one customer as jsonb, or null when the table is missing.
create function pg_temp.listed(customer uuid) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select coalesce(jsonb_agg(to_jsonb(l) order by l.erased_at), ''[]'')
             from platform.erased_customers l where l.customer_id = $1'
    into answer using customer;
  return answer;
exception when undefined_table then
  return null;
end
$$;

-- A customer's jobs as text, without the columns an erase clears, to compare before and after.
create function pg_temp.kept_jobs(customer uuid) returns text language sql as $$
  select string_agg((to_jsonb(j) - 'address' - 'notes' - 'custom_fields' - 'cancel_reason' - 'updated_at')::text,
                    '|' order by j.id)
    from jobs.jobs j where j.customer_id = customer
$$;

-- The list

select pg_temp.as_caller('00000000-0000-0000-0000-0000000230a0');
create temp table carla_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f1') as answer;
reset role;

select is(
  pg_temp.listed('00000000-0000-0000-0000-0000000230f1'),
  jsonb_build_array(jsonb_build_object(
    'business_id', '00000000-0000-0000-0000-00000000230a',
    'customer_id', '00000000-0000-0000-0000-0000000230f1',
    'erased_at', (select deleted_at from customers.customers where id = '00000000-0000-0000-0000-0000000230f1'))),
  'Given a customer, when the owner erases them, then `platform.erased_customers` has one row with the business id, the customer id and the erase time, and nothing else'
);

create temp table first_listed as select pg_temp.listed('00000000-0000-0000-0000-0000000230f1') as rows;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000230a0');
create temp table carla_again as
  select pg_temp.erase('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f1') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from carla_again),
           jsonb_array_length(pg_temp.listed('00000000-0000-0000-0000-0000000230f1')),
           pg_temp.listed('00000000-0000-0000-0000-0000000230f1') = (select rows from first_listed)$$,
  $$values ('erased', 1, true)$$,
  'Given an erased customer, when the owner erases them again, then the list still has one row for them with the first erase time'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000230a0');
create temp table nell_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f3') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from nell_erase), pg_temp.listed('00000000-0000-0000-0000-0000000230f3')$$,
  $$values ('has_open_job', '[]'::jsonb)$$,
  'Given an erase that fails (open job), when the list is read, then it has no row for that customer'
);

-- Otto was erased before this change (phone null, deleted_at set). A fresh test database has no
-- customer from before the migration, so the migration's backfill step is run again here.
select pg_temp.fails_with_state('select platform.backfill_erased_customers()');
select is(
  pg_temp.listed('00000000-0000-0000-0000-0000000230f4'),
  jsonb_build_array(jsonb_build_object(
    'business_id', '00000000-0000-0000-0000-00000000230a',
    'customer_id', '00000000-0000-0000-0000-0000000230f4',
    'erased_at', '2026-01-02 03:04:05+00'::timestamptz)),
  'Given a customer erased before this change, when the migration runs, then the list has a row for them with their deleted_at as the erase time'
);

select columns_are(
  'platform', 'erased_customers',
  array['business_id', 'customer_id', 'erased_at'],
  'Given the list, when its columns are read, then it has no phone, name, email, address or other personal column'
);

select results_eq(
  $$select pg_temp.fails_with_state($q$update platform.erased_customers set erased_at = now()
                                       where customer_id = '00000000-0000-0000-0000-0000000230f1'$q$),
           pg_temp.fails_with_state($q$delete from platform.erased_customers
                                       where customer_id = '00000000-0000-0000-0000-0000000230f1'$q$),
           pg_temp.listed('00000000-0000-0000-0000-0000000230f1') = (select rows from first_listed)$$,
  $$values ('P0001', 'P0001', true)$$,
  'Given the list, when anyone (the database owner too) updates or deletes a row, then the database refuses (append-only)'
);

-- Re-erase

-- Dana was erased later (her job is open in this copy); a listed id has no row in the copy; a
-- row of Key Pro names Bob Locks' customer. Written as the database owner (insert is allowed).
do $$
begin
  if to_regclass('platform.erased_customers') is not null then
    execute $q$insert into platform.erased_customers (business_id, customer_id, erased_at) values
      ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230f2', now() - interval '1 day'),
      ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230ff', now() - interval '1 day'),
      ('00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230b1', now() - interval '1 day')$q$;
  end if;
end
$$;

-- The restored copy from before Carla's erase: her values come back, triggers off like a restore.
set local session_replication_role = replica;
update customers.customers
   set phone = '+15552301001', name = 'Carla Ruiz', email = 'carla@example.com',
       last_address = '1 Main St, Austin', deleted_at = null
 where id = '00000000-0000-0000-0000-0000000230f1';
update jobs.jobs set address = '1 Main St, Austin', notes = 'Gate code 4411 for Carla', custom_fields = '{"plate": "7CARLA1"}'
 where id = '00000000-0000-0000-0000-0000000230c1';
update jobs.jobs set address = '1 Main St, Austin', notes = 'Carla Ruiz was away', cancel_reason = 'Carla Ruiz was away'
 where id = '00000000-0000-0000-0000-0000000230c2';
update jobs.job_events set lat = 30.2672, lng = -97.7431, accuracy_m = 5
 where job_id = '00000000-0000-0000-0000-0000000230c1' and to_status in ('on_the_way', 'arrived');
update platform.idempotency_keys
   set answer = '{"job": {"id": "00000000-0000-0000-0000-0000000230c1", "address": "1 Main St, Austin", "notes": "Gate code 4411 for Carla"}, "close": {"amountCents": 10000}}'
 where key = '00000000-0000-0000-0000-00000230ee01';
set local session_replication_role = origin;

-- What must be kept, before the re-erase.
create temp table kept_before as
  select pg_temp.kept_jobs('00000000-0000-0000-0000-0000000230f1') as carla_jobs,
         pg_temp.kept_jobs('00000000-0000-0000-0000-0000000230f2') as dana_jobs,
         (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
           where e.business_id = '00000000-0000-0000-0000-00000000230a') as lines,
         (select job_count from customers.customers where id = '00000000-0000-0000-0000-0000000230f1') as job_count;
create temp table others_before as
  select id, row(c.*)::text as row_text from customers.customers c
   where c.id not in ('00000000-0000-0000-0000-0000000230f1', '00000000-0000-0000-0000-0000000230f2');
create temp table answers_before as select key, answer from platform.idempotency_keys;
create temp table audit_before as select id from audit.log;

create temp table first_run as select pg_temp.value_or_state('select platform.re_erase()') as answer;
create temp table audit_after_first as select id from audit.log;
create temp table second_run as select pg_temp.value_or_state('select platform.re_erase()') as answer;

select results_eq(
  $$select phone, name, email, last_address, deleted_at is not null
      from customers.customers where id = '00000000-0000-0000-0000-0000000230f1'$$,
  $$values (null::text, null::text, null::text, null::text, true)$$,
  'Given a copy restored from before an erase, with the customer''s phone, name, email and last address back, when `platform.re_erase()` runs, then they are null again and deleted_at is set'
);

select results_eq(
  $$select (select count(*)::int from jobs.jobs
             where customer_id = '00000000-0000-0000-0000-0000000230f1'
               and address = 'erased' and notes is null and cancel_reason is null and custom_fields = '{}'),
           (select count(*)::int from jobs.job_events
             where job_id in ('00000000-0000-0000-0000-0000000230c1', '00000000-0000-0000-0000-0000000230c2')
               and (lat is not null or lng is not null or accuracy_m is not null))$$,
  $$values (2, 0)$$,
  'Given that copy, when re-erase runs, then the customer''s jobs have address `erased`, null notes and cancel reason, empty custom fields and no GPS points on their events'
);

select results_eq(
  $$select k.key::text, k.answer is null, k.answer is not distinct from b.answer
      from platform.idempotency_keys k join answers_before b using (key)
     where k.key in ('00000000-0000-0000-0000-00000230ee01', '00000000-0000-0000-0000-00000230ee02')
     order by k.key$$,
  $$values ('00000000-0000-0000-0000-00000230ee01', true, false),
           ('00000000-0000-0000-0000-00000230ee02', false, true)$$,
  'Given that copy with a stored answer that holds the customer''s job, when re-erase runs, then that answer is null and other answers are unchanged'
);

select results_eq(
  $$select c.phone, c.name, c.email, c.last_address, c.deleted_at is not null,
           j.status, j.address, j.notes, j.custom_fields,
           (select count(*)::int from jobs.job_events e where e.job_id = j.id and e.lat is not null)
      from customers.customers c join jobs.jobs j on j.customer_id = c.id
     where c.id = '00000000-0000-0000-0000-0000000230f2'$$,
  $$values (null::text, null::text, null::text, null::text, true, 'accepted'::text, 'erased'::text, null::text, '{}'::jsonb, 0)$$,
  'Given that copy where the erased customer still has an open job, when re-erase runs, then the customer and the job details are erased anyway'
);

select results_eq(
  $$select (select answer from first_run), (select answer from second_run),
           (select count(*)::int from audit.log where id not in (select id from audit_after_first))$$,
  $$values ('2', '0', 0)$$,
  'Given that copy, when re-erase runs, then it answers the number of customers erased again, and a second run answers 0 and writes no audit row'
);

select results_eq(
  $$select (select answer from first_run) !~ '^error',
           (select count(*)::int from customers.customers where id = '00000000-0000-0000-0000-0000000230ff'),
           (select count(*)::int from others_before b
             where b.row_text is distinct from (select row(c.*)::text from customers.customers c where c.id = b.id))$$,
  $$values (true, 0, 0)$$,
  'Given a listed customer whose row is not in the copy, when re-erase runs, then nothing fails and nothing changes'
);

select results_eq(
  $$select count(*)::int,
           bool_and(l.changed_columns @> array['phone', 'name', 'email', 'last_address']),
           bool_and(l.before ->> 'phone' = 'changed' and l.after ->> 'phone' = 'changed'
                    and l.before ->> 'name' = 'changed' and l.after ->> 'name' = 'changed'
                    and l.before ->> 'email' = 'changed' and l.after ->> 'email' = 'changed'
                    and l.before ->> 'last_address' = 'changed' and l.after ->> 'last_address' = 'changed'),
           (select count(*)::int
              from audit.log a
             cross join lateral (
               select value from jsonb_each_text(coalesce(a.before, '{}'))
               union all select value from jsonb_each_text(coalesce(a.after, '{}'))) kv
             where kv.value ~ '(5552301001|Carla Ruiz|carla@example.com|1 Main St|Gate code 4411|7CARLA1)')
      from audit.log l
     where l.table_name = 'customers.customers' and l.action = 'customers.customers.update'
       and l.row_id = '00000000-0000-0000-0000-0000000230f1'
       and l.id not in (select id from audit_before)$$,
  $$values (1, true, true, 0)$$,
  'Given a re-erase, when the audit log is read, then the customer''s row shows phone, name, email and last address "changed" and no audit row holds the old values'
);

select results_eq(
  $$select k.carla_jobs = pg_temp.kept_jobs('00000000-0000-0000-0000-0000000230f1'),
           k.dana_jobs = pg_temp.kept_jobs('00000000-0000-0000-0000-0000000230f2'),
           k.lines = (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
                       where e.business_id = '00000000-0000-0000-0000-00000000230a'),
           k.job_count = (select job_count from customers.customers where id = '00000000-0000-0000-0000-0000000230f1'),
           (select deleted_at is not null from customers.customers where id = '00000000-0000-0000-0000-0000000230f1')
      from kept_before k$$,
  $$values (true, true, true, true, true)$$,
  'Given a re-erase, when jobs, job amounts, ledger lines and the job count of the customer are read, then they are unchanged'
);

-- Permissions

set local role jovi_api;
create temp table api_tries as
  select pg_temp.fails_with_state('select count(*) from platform.erased_customers') as reading,
         pg_temp.fails_with_state($q$insert into platform.erased_customers (business_id, customer_id, erased_at)
                                     values ('00000000-0000-0000-0000-00000000230a', gen_random_uuid(), now())$q$) as writing;
reset role;
select results_eq(
  'select reading, writing from api_tries',
  $$values ('42501', '42501')$$,
  'Given the API role, when it reads or writes `platform.erased_customers`, then it is refused'
);

create temp table member_reads (who text, answer text);
grant insert on member_reads to authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000230a0', 'role', 'authenticated',
  'business_id', '00000000-0000-0000-0000-00000000230a',
  'permissions', (select json_agg(key) from identity.permissions))::text, true);
set local role authenticated;
insert into member_reads select 'owner', pg_temp.value_or_state('select count(*) from platform.erased_customers');
reset role;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000230a1', 'role', 'authenticated',
  'business_id', '00000000-0000-0000-0000-00000000230a', 'permissions', json_build_array('job.accept'))::text, true);
set local role authenticated;
insert into member_reads select 'tech', pg_temp.value_or_state('select count(*) from platform.erased_customers');
reset role;
select results_eq(
  $$select (select string_agg(who || ' ' || coalesce(answer, 'null'), ', ' order by who) from member_reads),
           coalesce((select relrowsecurity from pg_class where oid = to_regclass('platform.erased_customers')), false),
           (select count(*)::int from pg_policies where schemaname = 'platform' and tablename = 'erased_customers')$$,
  $$values ('owner error 42501, tech error 42501', true, 0)$$,
  'Given a signed-in owner or tech, when they read `platform.erased_customers`, then they get no row (RLS, no policy, no grant)'
);

select results_eq(
  $$select pg_temp.runners('platform.re_erase()'),
           pg_temp.runners('customers.re_erase(uuid,uuid,timestamp with time zone)'),
           pg_temp.runners('platform.remember_erased(uuid,uuid,timestamp with time zone)')$$,
  $$values ('{}'::text[], '{}'::text[], '{}'::text[])$$,
  'Given the API role, when it calls `platform.re_erase`, `customers.re_erase` or `platform.remember_erased` directly, then it is refused (granted to no one)'
);

select results_eq(
  $$select (select answer from first_run) !~ '^error', phone, name, email, last_address, deleted_at
      from customers.customers where id = '00000000-0000-0000-0000-0000000230b1'$$,
  $$values (true, '+15552301009'::text, 'Zed Park'::text, 'zed@example.com'::text, '9 Elm St, Dallas'::text, null::timestamptz)$$,
  'Given a list row of business A that names a customer id of business B, when re-erase runs, then B''s customer is unchanged'
);

select * from finish();
rollback;
