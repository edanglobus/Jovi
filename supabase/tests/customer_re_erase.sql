-- B230 acceptance: erased customers are erased again after any restore.
-- Spec: agent-os/specs/2026-12-18-2231-re-erase-after-restore, and for the open jobs (B742)
-- agent-os/specs/2026-12-26-1810-unreadable-answers
-- The owner erases through customers.erase as the role jovi_api. A restored copy from before an
-- erase is simulated by putting the personal values back as the database owner, with triggers
-- off (replica mode), like a dump restore. platform.re_erase runs as the database owner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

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

-- The same for an open job, without its end too: the re-erase cancels it (B742).
create function pg_temp.kept_open_jobs(customer uuid) returns text language sql as $$
  select string_agg((to_jsonb(j) - 'address' - 'notes' - 'custom_fields' - 'cancel_reason' - 'updated_at'
                     - 'status' - 'status_changed_at' - 'closed_at')::text, '|' order by j.id)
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
         pg_temp.kept_open_jobs('00000000-0000-0000-0000-0000000230f2') as dana_jobs,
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
  $$values (null::text, null::text, null::text, null::text, true, 'canceled'::text, 'erased'::text, null::text, '{}'::jsonb, 0)$$,
  'Given that copy where the erased customer still has an open job, when re-erase runs, then the customer and the job details are erased anyway, and the job is canceled (B742)'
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
           k.dana_jobs = pg_temp.kept_open_jobs('00000000-0000-0000-0000-0000000230f2'),
           k.lines = (select string_agg(row(e.*)::text, '|' order by e.id) from ledger.entries e
                       where e.business_id = '00000000-0000-0000-0000-00000000230a'),
           k.job_count = (select job_count from customers.customers where id = '00000000-0000-0000-0000-0000000230f1'),
           (select deleted_at is not null from customers.customers where id = '00000000-0000-0000-0000-0000000230f1')
      from kept_before k$$,
  $$values (true, true, true, true, true)$$,
  'Given a re-erase, when jobs, job amounts, ledger lines and the job count of the customer are read, then they are unchanged'
);

-- B742: the replay ends the open jobs. Pat was erased a day ago; this copy is from before, with five
-- open jobs, a done, a canceled and a deleted one. Quin is already clean but has an open job. Rob is
-- not listed. Zoe is Bob Locks' customer, named by a row of Key Pro.
create function pg_temp.id(name text) returns uuid language sql immutable as
  $$ select md5('b742 re-erase ' || name)::uuid $$;
create function pg_temp.pat_erased_at() returns timestamptz language sql stable as
  $$ select now() - interval '1 day' $$;
create function pg_temp.quin_erased_at() returns timestamptz language sql stable as
  $$ select now() - interval '3 days' $$;

insert into customers.customers (id, business_id, phone, name, email, last_address, job_count, deleted_at) values
  (pg_temp.id('pat'), '00000000-0000-0000-0000-00000000230a', '+15557420001', 'Pat Poe', 'pat@example.com', '5 Bay St, Austin', 8, null),
  (pg_temp.id('quin'), '00000000-0000-0000-0000-00000000230a', null, null, null, null, 1, pg_temp.quin_erased_at()),
  (pg_temp.id('rob'), '00000000-0000-0000-0000-00000000230a', '+15557420003', 'Rob Roe', null, '6 Bay St, Austin', 1, null),
  (pg_temp.id('zoe'), '00000000-0000-0000-0000-00000000230b', '+15557420004', 'Zoe Zane', null, '7 Elm St, Dallas', 1, null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by, status, tech_id, deleted_at)
  select pg_temp.id(x.name), '00000000-0000-0000-0000-00000000230a', pg_temp.id(x.customer),
         '00000000-0000-0000-0000-0000000230e1', x.address, x.notes, x.fields::jsonb,
         '00000000-0000-0000-0000-0000000230a0', x.status, x.tech, x.gone
    from (values
      ('new', 'pat', '5 Bay St, Austin', 'Pat gate 7420', '{"plate": "7PATPOE"}', 'new', null::uuid, null::timestamptz),
      ('offered', 'pat', '5 Bay St, Austin', 'Pat gate 7420', '{}', 'offered', null, null),
      ('accepted', 'pat', '5 Bay St, Austin', 'Pat gate 7420', '{}', 'accepted', '00000000-0000-0000-0000-0000000230a1', null),
      ('on_the_way', 'pat', '5 Bay St, Austin', null, '{}', 'on_the_way', '00000000-0000-0000-0000-0000000230a1', null),
      ('arrived', 'pat', '5 Bay St, Austin', null, '{}', 'arrived', '00000000-0000-0000-0000-0000000230a1', null),
      ('deleted', 'pat', '5 Bay St, Austin', null, '{}', 'new', null, now() - interval '2 days'),
      ('quin job', 'quin', 'erased', null, '{}', 'accepted', '00000000-0000-0000-0000-0000000230a1', null),
      ('rob job', 'rob', '6 Bay St, Austin', 'Rob side door', '{}', 'accepted', '00000000-0000-0000-0000-0000000230a1', null)
    ) x(name, customer, address, notes, fields, status, tech, gone);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, created_by, status) values
  (pg_temp.id('zoe job'), '00000000-0000-0000-0000-00000000230b', pg_temp.id('zoe'), '00000000-0000-0000-0000-0000000230e2',
   '7 Elm St, Dallas', 'Zoe side door', '00000000-0000-0000-0000-0000000230b0', 'new');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, amount_cents,
                       payment_method, paid_to, tech_percent, tech_share_cents, business_share_cents, closed_at, closed_by) values
  (pg_temp.id('done'), '00000000-0000-0000-0000-00000000230a', pg_temp.id('pat'), '00000000-0000-0000-0000-0000000230e1',
   '5 Bay St, Austin', '00000000-0000-0000-0000-0000000230a0', 'done', '00000000-0000-0000-0000-0000000230a1', 20000,
   'cash', 'tech', 40, 8000, 12000, now() - interval '5 days', '00000000-0000-0000-0000-0000000230a1');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, closed_at, closed_by) values
  (pg_temp.id('canceled'), '00000000-0000-0000-0000-00000000230a', pg_temp.id('pat'), '00000000-0000-0000-0000-0000000230e1',
   '5 Bay St, Austin', '00000000-0000-0000-0000-0000000230a0', 'canceled', now() - interval '6 days', '00000000-0000-0000-0000-0000000230a0');
insert into ledger.entries (id, business_id, tech_id, job_id, kind, cents) values
  (pg_temp.id('entry'), '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a1', pg_temp.id('done'), 'job', -12000);
insert into ledger.settlements (id, business_id, tech_id, amount_cents, entry_count) values
  (pg_temp.id('settle-up'), '00000000-0000-0000-0000-00000000230a', '00000000-0000-0000-0000-0000000230a1', -12000, 1);
insert into ledger.settlement_entries (business_id, settlement_id, entry_id) values
  ('00000000-0000-0000-0000-00000000230a', pg_temp.id('settle-up'), pg_temp.id('entry'));

-- The offered job waits for Ann with a link; Olive said no to it. Ann accepted the accepted job.
insert into dispatch.job_offers (id, business_id, job_id, tech_id, sent_by, answer, answered_at) values
  (pg_temp.id('open offer'), '00000000-0000-0000-0000-00000000230a', pg_temp.id('offered'), '00000000-0000-0000-0000-0000000230a1', '00000000-0000-0000-0000-0000000230a0', null, null),
  (pg_temp.id('declined offer'), '00000000-0000-0000-0000-00000000230a', pg_temp.id('offered'), '00000000-0000-0000-0000-0000000230a0', '00000000-0000-0000-0000-0000000230a0', 'declined', now()),
  (pg_temp.id('accepted offer'), '00000000-0000-0000-0000-00000000230a', pg_temp.id('accepted'), '00000000-0000-0000-0000-0000000230a1', '00000000-0000-0000-0000-0000000230a0', 'accepted', now());
insert into dispatch.job_links (id, business_id, job_id, offer_id, tech_id, tech_percent, token_hash, made_by, ends_at) values
  (pg_temp.id('link'), '00000000-0000-0000-0000-00000000230a', pg_temp.id('offered'), pg_temp.id('open offer'),
   '00000000-0000-0000-0000-0000000230a1', 40, sha256('b742'), '00000000-0000-0000-0000-0000000230a0', now() + interval '1 hour');

-- Live, an open job still refuses the erase. Before Pat is on the list.
create function pg_temp.pat_state() returns text language sql as $$
  select concat_ws('#', (select row(c.*)::text from customers.customers c where c.id = pg_temp.id('pat')),
    (select string_agg(row(j.*)::text, '|' order by j.id) from jobs.jobs j where j.customer_id = pg_temp.id('pat')),
    (select string_agg(row(o.*)::text, '|' order by o.id) from dispatch.job_offers o where o.business_id = '00000000-0000-0000-0000-00000000230a'),
    (select count(*) from jobs.job_events), (select count(*) from audit.log),
    (select count(*) from platform.erased_customers))
$$;
create temp table live_try as select pg_temp.pat_state() as before;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000230a0');
create temp table live_answer as
  select pg_temp.erase('00000000-0000-0000-0000-00000000230a', pg_temp.id('pat')) as answer;
reset role;
select results_eq(
  $$select a.answer ->> 'outcome', t.before = pg_temp.pat_state() from live_answer a, live_try t$$,
  $$values ('has_open_job', true)$$,
  'Given a customer with an open job, when the owner erases them live, then the answer is still `has_open_job` and nothing changes'
);

insert into platform.erased_customers (business_id, customer_id, erased_at) values
  ('00000000-0000-0000-0000-00000000230a', pg_temp.id('pat'), pg_temp.pat_erased_at()),
  ('00000000-0000-0000-0000-00000000230a', pg_temp.id('quin'), pg_temp.quin_erased_at()),
  ('00000000-0000-0000-0000-00000000230a', pg_temp.id('zoe'), now() - interval '1 day');

-- A replay has no signed-in caller.
select set_config('request.jwt.claims', '', true);

-- Rows of a statement as sorted texts; '{}' when there are none, never null.
create function pg_temp.rows_of(statement text) returns text[] language plpgsql as $$
declare
  answer text[];
begin
  execute format('select coalesce(array_agg(x::text order by x::text), ''{}'') from (%s) x', statement) into answer;
  return answer;
end
$$;
-- The rows of Rob and Zoe and their jobs, whole; and what must stay of Pat's closed jobs: all
-- but the details every erase clears.
create function pg_temp.others() returns text[] language sql as $$
  select pg_temp.rows_of($q$select row(c.*)::text from customers.customers c where c.id in (pg_temp.id('rob'), pg_temp.id('zoe'))
                  union all select row(j.*)::text from jobs.jobs j where j.id in (pg_temp.id('rob job'), pg_temp.id('zoe job'))$q$)
$$;
create function pg_temp.closed_and_money() returns text[] language sql as $$
  select pg_temp.rows_of($q$select (to_jsonb(j) - 'address' - 'notes' - 'custom_fields' - 'updated_at')::text from jobs.jobs j
                                   where j.id in (pg_temp.id('done'), pg_temp.id('canceled'), pg_temp.id('deleted'))
                  union all select row(e.*)::text from ledger.entries e
                  union all select row(s.*)::text from ledger.settlements s
                  union all select row(t.*)::text from ledger.settlement_entries t$q$)
$$;
create function pg_temp.messages() returns text[] language sql as $$
  select pg_temp.rows_of($q$select 'notification ' || id from messaging.notifications
                  union all select 'outbox ' || id from platform.outbox
                  union all select 'queue ' || id from platform.queue$q$)
$$;
-- How many of Pat's five open jobs are canceled: a line that says "nothing else changed" needs it,
-- or it would pass on a replay that does nothing.
create function pg_temp.pat_ended() returns integer language sql as $$
  select count(*)::int from jobs.jobs j
   where j.status = 'canceled'
     and j.id in (select pg_temp.id(n) from unnest(array['new', 'offered', 'accepted', 'on_the_way', 'arrived']) n)
$$;

create temp table open_before as
  select pg_temp.others() as others, pg_temp.closed_and_money() as closed_and_money, pg_temp.messages() as messages;
create temp table events_before as select id from jobs.job_events;
create temp table open_audit_before as select id from audit.log;
create temp table open_first as select pg_temp.value_or_state('select platform.re_erase()') as answer;
create temp table events_first as select id from jobs.job_events;
create temp table open_audit_first as select id from audit.log;
create temp table open_after as
  select pg_temp.others() as others, pg_temp.closed_and_money() as closed_and_money, pg_temp.messages() as messages;
create temp table open_second as select pg_temp.value_or_state('select platform.re_erase()') as answer;

select results_eq(
  $$select n, j.status, j.closed_at = pg_temp.pat_erased_at(), j.closed_by, j.cancel_reason, j.tech_id
      from unnest(array['new', 'offered', 'accepted', 'on_the_way', 'arrived']) with ordinality x(n, nr)
      join jobs.jobs j on j.id = pg_temp.id(n) order by nr$$,
  $$values ('new', 'canceled', true, null::uuid, null::text, null::uuid),
           ('offered', 'canceled', true, null, null, null),
           ('accepted', 'canceled', true, null, null, '00000000-0000-0000-0000-0000000230a1'),
           ('on_the_way', 'canceled', true, null, null, '00000000-0000-0000-0000-0000000230a1'),
           ('arrived', 'canceled', true, null, null, '00000000-0000-0000-0000-0000000230a1')$$,
  'Given a copy where a listed customer has a new, an offered, an accepted, an on the way and an arrived job, when `platform.re_erase()` runs, then all five are canceled, closed at the listed erase time by no one, with no reason, and keep the tech they had'
);

select results_eq(
  $$select n, o.answer, l.end_reason, l.ended_at is not null
      from unnest(array['open offer', 'accepted offer', 'declined offer']) with ordinality x(n, nr)
      join dispatch.job_offers o on o.id = pg_temp.id(n)
      left join dispatch.job_links l on l.offer_id = o.id order by nr$$,
  $$values ('open offer', 'canceled', 'canceled', true), ('accepted offer', 'canceled', null, false),
           ('declined offer', 'declined', null, false)$$,
  'Given those jobs had an open offer, an accepted offer and a waiting job link, when the replay runs, then the offers are canceled and the link has ended'
);

select results_eq(
  $$select n, count(e.id)::int, min(e.from_status), min(e.to_status), count(e.user_id)::int
      from unnest(array['new', 'offered', 'accepted', 'on_the_way', 'arrived']) with ordinality x(n, nr)
      left join jobs.job_events e on e.job_id = pg_temp.id(n) and e.id not in (select id from events_before)
     group by n, nr order by nr$$,
  $$values ('new', 1, 'new', 'canceled', 0), ('offered', 1, 'offered', 'canceled', 0),
           ('accepted', 1, 'accepted', 'canceled', 0), ('on_the_way', 1, 'on_the_way', 'canceled', 0),
           ('arrived', 1, 'arrived', 'canceled', 0)$$,
  'Given the replay, when the job events are read, then each job has one event to canceled with no person'
);

select results_eq(
  $$select (select count(distinct l.row_id)::int from audit.log l
             where l.table_name = 'jobs.jobs' and l.after ->> 'status' = 'canceled'
               and l.id not in (select id from open_audit_before)
               and l.row_id in (select pg_temp.id(n) from unnest(array['new', 'offered', 'accepted', 'on_the_way', 'arrived']) n)),
           (select count(*)::int from audit.log l
             where concat(l.before, l.after) ~ '(5557420001|Pat Poe|pat@example.com|5 Bay St|Pat gate|7PATPOE)')$$,
  $$values (5, 0)$$,
  'Given the replay, when the audit log is read, then it has each cancel and no audit row holds the customer''s old values'
);

select results_eq(
  $$select pg_temp.pat_ended(), a.messages = b.messages from open_before b, open_after a$$,
  $$values (5, true)$$,
  'Given the replay, when notifications, the outbox and the queue are read, then no row was added'
);

select results_eq(
  $$select pg_temp.pat_ended(), a.closed_and_money = b.closed_and_money, cardinality(b.closed_and_money) >= 6
      from open_before b, open_after a$$,
  $$values (5, true, true)$$,
  'Given the replay, when jobs, ledger lines and settle-ups are read, then done and canceled jobs, deleted jobs and all money are as before'
);

select results_eq(
  $$select j.status, j.closed_at = pg_temp.quin_erased_at(), c.deleted_at = pg_temp.quin_erased_at(), (select answer from open_first)
      from jobs.jobs j join customers.customers c on c.id = j.customer_id where j.id = pg_temp.id('quin job')$$,
  $$values ('canceled', true, true, '2')$$,
  'Given a listed customer who is already clean but has an open job, when the replay runs, then the job is canceled and the customer is counted'
);

select results_eq(
  $$select pg_temp.pat_ended(), (select answer from open_second),
           (select count(*)::int from jobs.job_events where id not in (select id from events_first)),
           (select count(*)::int from audit.log where id not in (select id from open_audit_first))$$,
  $$values (5, '0', 0, 0)$$,
  'Given the replay ran, when it runs again, then it answers 0 and writes no event and no audit row'
);

select results_eq(
  $$select pg_temp.pat_ended(), a.others = b.others, cardinality(b.others),
           (select status from jobs.jobs where id = pg_temp.id('rob job'))
      from open_before b, open_after a$$,
  $$values (5, true, 4, 'accepted')$$,
  'Given another customer of the business with an open job, when the replay runs, then that job is as before'
);

select results_eq(
  $$select pg_temp.pat_ended(), c.name, c.deleted_at, j.status, j.address, j.closed_at
      from customers.customers c join jobs.jobs j on j.customer_id = c.id where c.id = pg_temp.id('zoe')$$,
  $$values (5, 'Zoe Zane', null::timestamptz, 'new', '7 Elm St, Dallas', null::timestamptz)$$,
  'Given a list row of business A that names a customer of business B, when the replay runs, then B''s customer and their open job are as before'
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

-- Each role really calls both. A missing function would say 42883, or 42501 for its schema, so it
-- must be there too.
create temp table door_tries (who text, door text, state text);
grant insert on door_tries to anon, authenticated, service_role, jovi_api;
do $$
declare
  who text;
begin
  foreach who in array array['anon', 'authenticated', 'service_role', 'jovi_api'] loop
    execute format('set local role %I', who);
    insert into door_tries values
      (who, 'jobs.end_open_jobs', pg_temp.fails_with_state($q$select jobs.end_open_jobs(gen_random_uuid(), gen_random_uuid(), now())$q$)),
      (who, 'customers.re_erase', pg_temp.fails_with_state($q$select customers.re_erase(gen_random_uuid(), gen_random_uuid(), now())$q$));
    reset role;
  end loop;
end
$$;
select results_eq(
  $$select pg_temp.runners('jobs.end_open_jobs(uuid,uuid,timestamp with time zone)'),
           pg_temp.runners('customers.re_erase(uuid,uuid,timestamp with time zone)'),
           (select count(*)::int from door_tries), (select count(*)::int from door_tries where state = '42501')$$,
  $$values ('{}'::text[], '{}'::text[], 8, 8)$$,
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they call `jobs.end_open_jobs` or `customers.re_erase`, then 42501'
);

select results_eq(
  $$select (select answer from first_run) !~ '^error', phone, name, email, last_address, deleted_at
      from customers.customers where id = '00000000-0000-0000-0000-0000000230b1'$$,
  $$values (true, '+15552301009'::text, 'Zed Park'::text, 'zed@example.com'::text, '9 Elm St, Dallas'::text, null::timestamptz)$$,
  'Given a list row of business A that names a customer id of business B, when re-erase runs, then B''s customer is unchanged'
);

select * from finish();
rollback;
