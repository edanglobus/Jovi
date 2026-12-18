-- B161 acceptance: a deletion request also erases cancel_reason on the customer's canceled jobs.
-- Spec: agent-os/specs/2026-12-15-0552-erase-cancel-reason
-- The API calls customers.erase as the role jovi_api, with the caller's token claims set. Rows and
-- the audit log are read as the database owner or the service role.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000161a0', '+15550016110', now()),
  ('00000000-0000-0000-0000-0000000161a1', '+15550016111', now()),
  ('00000000-0000-0000-0000-0000000161b0', '+15550016120', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000161a0', '+15550016110', 'Olive'),
  ('00000000-0000-0000-0000-0000000161a1', '+15550016111', 'Ann'),
  ('00000000-0000-0000-0000-0000000161b0', '+15550016120', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000610a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000610b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000161ad', '00000000-0000-0000-0000-00000000610a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000161ae', '00000000-0000-0000-0000-00000000610a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000161bd', '00000000-0000-0000-0000-00000000610b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000610a'::uuid, '00000000-0000-0000-0000-0000000161ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000610b', '00000000-0000-0000-0000-0000000161bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161a0', '00000000-0000-0000-0000-0000000161ad', null),
  ('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161a1', '00000000-0000-0000-0000-0000000161ae', 40),
  ('00000000-0000-0000-0000-00000000610b', '00000000-0000-0000-0000-0000000161b0', '00000000-0000-0000-0000-0000000161bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000161e1', '00000000-0000-0000-0000-00000000610a', 'car_lockout', 'Car lockout', 'car', 30);

-- Carla (f1) has a job the owner canceled (c1, no tech) and a job closed as customer canceled
-- (c2, Ann's). Dana (f2) is another customer of Key Pro with a canceled job. Eve (f3) is for the
-- tech, Zed (f4) is for Bob, Lena (f5) has a canceled and a done job for the lock lines. The same
-- personal text is in the cancel reason, the notes and the stored answers. c1 has a custom field,
-- so its erase row names all four columns.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000161f1', '00000000-0000-0000-0000-00000000610a', '+15550611001', 'Carla Ruiz', '1 Main St, Austin', 2),
  ('00000000-0000-0000-0000-0000000161f2', '00000000-0000-0000-0000-00000000610a', '+15550611002', 'Dana Ray', '2 Pine St, Austin', 1),
  ('00000000-0000-0000-0000-0000000161f3', '00000000-0000-0000-0000-00000000610a', '+15550611003', 'Eve Stone', '3 Lake Rd, Austin', 1),
  ('00000000-0000-0000-0000-0000000161f4', '00000000-0000-0000-0000-00000000610a', '+15550611004', 'Zed Park', '4 Elm St, Austin', 1),
  ('00000000-0000-0000-0000-0000000161f5', '00000000-0000-0000-0000-00000000610a', '+15550611005', 'Lena Fox', '5 Oak St, Austin', 2);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by,
                       status, tech_id, closed_at, closed_by, cancel_reason) values
  ('00000000-0000-0000-0000-0000000161c1', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f1',
   '00000000-0000-0000-0000-0000000161e1', '1 Main St, Austin', 'Carla Ruiz was away', '{"gate_code": "4512"}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Carla Ruiz was away'),
  ('00000000-0000-0000-0000-0000000161c2', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f1',
   '00000000-0000-0000-0000-0000000161e1', '1 Main St, Austin', 'Carla Ruiz was away', '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', '00000000-0000-0000-0000-0000000161a1', now(),
   '00000000-0000-0000-0000-0000000161a1', 'Carla Ruiz was away'),
  ('00000000-0000-0000-0000-0000000161d1', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f2',
   '00000000-0000-0000-0000-0000000161e1', '2 Pine St, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Dana Ray moved away'),
  ('00000000-0000-0000-0000-0000000161d3', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f3',
   '00000000-0000-0000-0000-0000000161e1', '3 Lake Rd, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Eve Stone called back'),
  ('00000000-0000-0000-0000-0000000161d4', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f4',
   '00000000-0000-0000-0000-0000000161e1', '4 Elm St, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Zed Park changed his mind'),
  ('00000000-0000-0000-0000-0000000161d5', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f5',
   '00000000-0000-0000-0000-0000000161e1', '5 Oak St, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'canceled', null, now(), '00000000-0000-0000-0000-0000000161a0',
   'Lena Fox is sick');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, custom_fields, created_by,
                       status, tech_id, amount_cents, payment_method, paid_to, tech_percent,
                       tech_share_cents, business_share_cents, closed_at, closed_by) values
  ('00000000-0000-0000-0000-0000000161d6', '00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f5',
   '00000000-0000-0000-0000-0000000161e1', '5 Oak St, Austin', null, '{}',
   '00000000-0000-0000-0000-0000000161a0', 'done', '00000000-0000-0000-0000-0000000161a1',
   5000, 'card', 'business', 40, 2000, 3000, now(), '00000000-0000-0000-0000-0000000161a1');

-- Ann's saved close of Carla's customer-canceled job (it holds the cancel reason), and a saved
-- close of Dana's job.
insert into platform.idempotency_keys (business_id, user_id, key, request_hash, answer) values
  ('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161a1', '00000000-0000-0000-0000-00000161ee01', repeat('a', 64),
   '{"job": {"id": "00000000-0000-0000-0000-0000000161c2", "status": "canceled"}, "close": {"result": "customer_canceled", "cancel_reason": "Carla Ruiz was away"}}'),
  ('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161a1', '00000000-0000-0000-0000-00000161ee02', repeat('b', 64),
   '{"job": {"id": "00000000-0000-0000-0000-0000000161d1", "status": "canceled"}, "close": {"result": "customer_canceled", "cancel_reason": "Dana Ray moved away"}}');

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

-- jobs.cancel_job as the current role; a refusal comes back as its SQLSTATE.
create function pg_temp.cancel(business uuid, job uuid, reason text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute 'select jobs.cancel_job($1, $2, $3)' into answer using business, job, reason;
  return answer;
exception when others then
  return jsonb_build_object('sqlstate', sqlstate);
end
$$;

-- The SQLSTATE a statement fails with, or null when it works. The flag, when given, is set first
-- as the current role (a failure rolls both back).
create function pg_temp.fails_with_state(statement text, erasing boolean default false) returns text
language plpgsql as $$
begin
  if erasing then
    perform set_config('jobs.erasing', 'on', true);
  end if;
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

-- A job's cancel reason.
create function pg_temp.reason_of(job uuid) returns text language sql as $$
  select cancel_reason from jobs.jobs where id = job
$$;

-- A customer's jobs as text, without the columns the erase clears, to compare before and after.
create function pg_temp.kept_jobs(customer uuid) returns text language sql as $$
  select string_agg((to_jsonb(j) - 'address' - 'notes' - 'custom_fields' - 'cancel_reason' - 'updated_at')::text,
                    '|' order by j.id)
    from jobs.jobs j where j.customer_id = customer
$$;

-- Permissions: tech and the owner of another business, each in their own statement

select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a1');
create temp table tech_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f3') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'sqlstate' from tech_erase),
           pg_temp.reason_of('00000000-0000-0000-0000-0000000161d3')$$,
  $$values ('42501', 'Eve Stone called back')$$,
  'Given a tech, when they call `customers.erase` in the database directly, then it is refused and the cancel reason is unchanged'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000161b0');
create temp table other_business_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610b', '00000000-0000-0000-0000-0000000161f4') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from other_business_erase),
           pg_temp.reason_of('00000000-0000-0000-0000-0000000161d4')$$,
  $$values ('not_found', 'Zed Park changed his mind')$$,
  'Given the owner of business B, when they erase a customer id of business A, then the answer is not found and A''s cancel reason is unchanged'
);

select is(
  pg_temp.runners('jobs.erase_customer_details(uuid,uuid)'),
  '{}'::text[],
  'Given the API role, when it calls `jobs.erase_customer_details` directly, then it is refused (granted to no one)'
);

-- Closed money stays locked (before any erase)

set local role service_role;
select results_eq(
  $$select pg_temp.fails_with_state(format('update jobs.jobs set cancel_reason = %L where id = %L',
           'another text', '00000000-0000-0000-0000-0000000161d5')),
         pg_temp.fails_with_state(format('update jobs.jobs set cancel_reason = null where id = %L',
           '00000000-0000-0000-0000-0000000161d5')),
         pg_temp.reason_of('00000000-0000-0000-0000-0000000161d5')$$,
  $$values ('55000', '55000', 'Lena Fox is sick')$$,
  'Given a canceled job, when the service role sets its cancel reason to another text or to null, then the database refuses'
);

select results_eq(
  $$select pg_temp.fails_with_state(format('update jobs.jobs set cancel_reason = null where id = %L',
           '00000000-0000-0000-0000-0000000161d5'), true),
         pg_temp.reason_of('00000000-0000-0000-0000-0000000161d5')$$,
  $$values ('55000', 'Lena Fox is sick')$$,
  'Given a canceled job, when the service role sets `jobs.erasing` to on and sets its cancel reason to null, then the database refuses (only the erase door may)'
);

select results_eq(
  $$select pg_temp.fails_with_state(format('update jobs.jobs set closed_by = %L where id = %L',
           '00000000-0000-0000-0000-0000000161a0', '00000000-0000-0000-0000-0000000161d6'), true),
         pg_temp.fails_with_state(format('update jobs.jobs set tech_id = %L where id = %L',
           '00000000-0000-0000-0000-0000000161a0', '00000000-0000-0000-0000-0000000161d6'), true)$$,
  $$values ('55000', '55000')$$,
  'Given a done job, when the service role sets `jobs.erasing` to on and changes its closed by or tech, then the database refuses'
);
reset role;

-- Erase: snapshots, then the owner erases Carla in her own statement

create temp table kept_before as
  select pg_temp.kept_jobs('00000000-0000-0000-0000-0000000161f1') as jobs,
         (select count(*)::int from audit.log where table_name = 'jobs.jobs'
             and row_id in ('00000000-0000-0000-0000-0000000161c1', '00000000-0000-0000-0000-0000000161c2')) as audit_rows;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a0');
create temp table first_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f1') as answer;
reset role;

select results_eq(
  $$select (select answer ->> 'outcome' from first_erase),
           pg_temp.reason_of('00000000-0000-0000-0000-0000000161c1')$$,
  $$values ('erased', null::text)$$,
  'Given a customer with a canceled job that has a cancel reason, when the owner erases them, then that job''s cancel reason is null'
);

grant select on kept_before, first_erase to service_role;
set local role service_role;
select results_eq(
  $$select (select answer ->> 'outcome' from first_erase),
           k.jobs = pg_temp.kept_jobs('00000000-0000-0000-0000-0000000161f1')
      from kept_before k$$,
  $$values ('erased', true)$$,
  'Given that erase, when the canceled job is read with the service role, then its status, closed at, closed by, tech and money are the same as before'
);
reset role;

select results_eq(
  $$select pg_temp.reason_of('00000000-0000-0000-0000-0000000161c1'),
           pg_temp.reason_of('00000000-0000-0000-0000-0000000161c2')$$,
  $$values (null::text, null::text)$$,
  'Given a customer with a job canceled by the owner (B66) and one closed as customer canceled, when the owner erases them, then both jobs'' cancel reasons are null'
);

select results_eq(
  $$select (select answer ->> 'outcome' from first_erase),
           pg_temp.reason_of('00000000-0000-0000-0000-0000000161d1')$$,
  $$values ('erased', 'Dana Ray moved away')$$,
  'Given another customer of the same business with a canceled job, when the owner erases the first customer, then the other customer''s cancel reason is unchanged'
);

-- Same cancel again, as the owner, on the erased customer's owner-canceled job
create temp table jobs_before_cancel as
  select pg_temp.kept_jobs('00000000-0000-0000-0000-0000000161f1') as jobs,
         (select row(j.*)::text from jobs.jobs j where j.id = '00000000-0000-0000-0000-0000000161c1') as row_text;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a0');
create temp table recancel as
  select pg_temp.cancel('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161c1',
                        'Carla Ruiz was away') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from recancel),
           (select answer -> 'job' ->> 'cancel_reason' from recancel) is null,
           pg_temp.reason_of('00000000-0000-0000-0000-0000000161c1') is null,
           b.row_text = (select row(j.*)::text from jobs.jobs j where j.id = '00000000-0000-0000-0000-0000000161c1')
      from jobs_before_cancel b$$,
  $$values ('canceled', true, true, true)$$,
  'Given an erased customer''s job canceled by the owner, when the owner sends the same cancel again, then the answer is canceled with a null cancel reason and the job is unchanged'
);

-- Audit log (ADR 0011)

select results_eq(
  $$select count(*)::int,
           bool_and(l.changed_columns @> array['cancel_reason', 'address', 'notes', 'custom_fields']),
           bool_and(l.before ->> 'cancel_reason' = 'changed' and l.after ->> 'cancel_reason' = 'changed'
                    and l.before ->> 'address' = 'changed' and l.after ->> 'address' = 'changed'
                    and l.before ->> 'notes' = 'changed' and l.after ->> 'notes' = 'changed'
                    and l.before ->> 'custom_fields' = 'changed' and l.after ->> 'custom_fields' = 'changed')
      from audit.log l
     where l.table_name = 'jobs.jobs' and l.action = 'jobs.jobs.update'
       and l.row_id = '00000000-0000-0000-0000-0000000161c1'$$,
  $$values (1, true, true)$$,
  'Given an erase, when the audit log of the customer''s canceled job is read, then its one erase row names `cancel_reason` with `address`, `notes` and `custom_fields`, all "changed" before and after'
);

select is(
  (select count(*)::int
     from audit.log l
     cross join lateral (
       select value from jsonb_each_text(coalesce(l.before, '{}'))
       union all select value from jsonb_each_text(coalesce(l.after, '{}'))) kv
    where l.table_name = 'jobs.jobs'
      and l.row_id in ('00000000-0000-0000-0000-0000000161c1', '00000000-0000-0000-0000-0000000161c2')
      and kv.value ~ '(Carla Ruiz|was away)'),
  0,
  'Given an erased customer, when every audit row of their canceled jobs is read, then none holds the old cancel reason'
);

-- Erase Carla again, in its own statement, then count
create temp table audit_before_second as
  select count(*)::int as n from audit.log
   where table_name = 'jobs.jobs'
     and row_id in ('00000000-0000-0000-0000-0000000161c1', '00000000-0000-0000-0000-0000000161c2');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000161a0');
create temp table second_erase as
  select pg_temp.erase('00000000-0000-0000-0000-00000000610a', '00000000-0000-0000-0000-0000000161f1') as answer;
reset role;
select results_eq(
  $$select (select answer ->> 'outcome' from second_erase),
           (select count(*)::int from audit.log
             where table_name = 'jobs.jobs'
               and row_id in ('00000000-0000-0000-0000-0000000161c1', '00000000-0000-0000-0000-0000000161c2'))
             = (select n from audit_before_second)$$,
  $$values ('erased', true)$$,
  'Given an erased customer, when the owner erases them again, then no new audit row of their jobs is written'
);

-- Stored answers

select results_eq(
  $$select k.key::text, k.answer is null
      from platform.idempotency_keys k
     where k.key in ('00000000-0000-0000-0000-00000161ee01', '00000000-0000-0000-0000-00000161ee02')
     order by k.key$$,
  $$values ('00000000-0000-0000-0000-00000161ee01', true),
           ('00000000-0000-0000-0000-00000161ee02', false)$$,
  'Given a customer-canceled close saved under an Idempotency-Key, when the owner erases the customer, then that stored answer is null (it held the cancel reason)'
);

select * from finish();
rollback;
