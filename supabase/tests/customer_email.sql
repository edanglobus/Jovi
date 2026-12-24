-- B124 acceptance: optional customer email at create job and close.
-- Spec: agent-os/specs/2026-12-15-1700-customer-email
-- The API calls jobs.save_customer_email as the role jovi_api, with the caller's token claims set.
-- Rows and the audit log are read as the database owner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann and Tom are its techs, Mia only
-- sees customers, Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000124a0', '+15550012410', now()),
  ('00000000-0000-0000-0000-0000000124a1', '+15550012411', now()),
  ('00000000-0000-0000-0000-0000000124a2', '+15550012412', now()),
  ('00000000-0000-0000-0000-0000000124a3', '+15550012413', now()),
  ('00000000-0000-0000-0000-0000000124b0', '+15550012420', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000124a0', '+15550012410', 'Olive'),
  ('00000000-0000-0000-0000-0000000124a1', '+15550012411', 'Ann'),
  ('00000000-0000-0000-0000-0000000124a2', '+15550012412', 'Tom'),
  ('00000000-0000-0000-0000-0000000124a3', '+15550012413', 'Mia'),
  ('00000000-0000-0000-0000-0000000124b0', '+15550012420', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000001240a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000001240b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000124ad', '00000000-0000-0000-0000-00000001240a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000124ae', '00000000-0000-0000-0000-00000001240a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000124af', '00000000-0000-0000-0000-00000001240a', 'viewer', 'Viewer'),
  ('00000000-0000-0000-0000-0000000124bd', '00000000-0000-0000-0000-00000001240b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001240a'::uuid, '00000000-0000-0000-0000-0000000124ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001240b', '00000000-0000-0000-0000-0000000124bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124af', 'customer.view';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124a0', '00000000-0000-0000-0000-0000000124ad', null),
  ('00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124a1', '00000000-0000-0000-0000-0000000124ae', 40),
  ('00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124a2', '00000000-0000-0000-0000-0000000124ae', 40),
  ('00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124a3', '00000000-0000-0000-0000-0000000124af', null),
  ('00000000-0000-0000-0000-00000001240b', '00000000-0000-0000-0000-0000000124b0', '00000000-0000-0000-0000-0000000124bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000124e1', '00000000-0000-0000-0000-00000001240a', 'car_lockout', 'Car lockout', 'car', 30);

-- Carla: an open job (new). Dana: a job Ann closed done, and one Tom closed done. Eve: a done job
-- with no open one, to erase.
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000124f1', '00000000-0000-0000-0000-00000001240a', '+15551241001', 'Carla Ruiz', '1 Main St, Austin', 1),
  ('00000000-0000-0000-0000-0000000124f2', '00000000-0000-0000-0000-00000001240a', '+15551241002', 'Dana Ray', '2 Pine St, Austin', 2),
  ('00000000-0000-0000-0000-0000000124f3', '00000000-0000-0000-0000-00000001240a', '+15551241003', 'Eve Stone', '3 Lake Rd, Austin', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  ('00000000-0000-0000-0000-0000000124c1', '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124f1',
   '00000000-0000-0000-0000-0000000124e1', '1 Main St, Austin', '00000000-0000-0000-0000-0000000124a0', 'new', null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by) values
  ('00000000-0000-0000-0000-0000000124d1', '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124f2',
   '00000000-0000-0000-0000-0000000124e1', '2 Pine St, Austin', '00000000-0000-0000-0000-0000000124a0', 'done',
   '00000000-0000-0000-0000-0000000124a1', 10000, 'cash', 'tech', 40, 4000, 6000, now(), '00000000-0000-0000-0000-0000000124a1'),
  ('00000000-0000-0000-0000-0000000124d2', '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124f2',
   '00000000-0000-0000-0000-0000000124e1', '2 Pine St, Austin', '00000000-0000-0000-0000-0000000124a0', 'done',
   '00000000-0000-0000-0000-0000000124a2', 10000, 'cash', 'tech', 40, 4000, 6000, now(), '00000000-0000-0000-0000-0000000124a2'),
  ('00000000-0000-0000-0000-0000000124d3', '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124f3',
   '00000000-0000-0000-0000-0000000124e1', '3 Lake Rd, Austin', '00000000-0000-0000-0000-0000000124a0', 'done',
   '00000000-0000-0000-0000-0000000124a1', 10000, 'cash', 'tech', 40, 4000, 6000, now(), '00000000-0000-0000-0000-0000000124a1'),
  ('00000000-0000-0000-0000-0000000124d4', '00000000-0000-0000-0000-00000001240a', '00000000-0000-0000-0000-0000000124f2',
   '00000000-0000-0000-0000-0000000124e1', '2 Pine St, Austin', '00000000-0000-0000-0000-0000000124a0', 'done',
   '00000000-0000-0000-0000-0000000124a1', 10000, 'cash', 'tech', 40, 4000, 6000, now() - interval '25 hours',
   '00000000-0000-0000-0000-0000000124a1');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- A statement's jsonb answer, or its SQLSTATE when it fails (a missing function too), so one red
-- line does not stop the rest of the plan.
create function pg_temp.answer(statement text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  execute statement into result;
  return result;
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

-- A customer's saved email as text; 'no column' while customers.customers has no email.
create function pg_temp.email_of(customer uuid) returns text language plpgsql as $$
declare
  saved text;
begin
  execute 'select email from customers.customers where id = $1' into saved using customer;
  return coalesce(saved, 'null');
exception when undefined_column then
  return 'no column';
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

-- Column and audit

select has_column('customers', 'customers', 'email',
  'Given customers.customers, when its columns are read, then it has email');

select is(
  (select personal from audit.columns
    where table_name = 'customers.customers' and column_name = 'email'),
  true,
  'Given customers.customers, when the audit column check runs, then email is listed as personal'
);

select is(
  array[pg_temp.fails_with_state($$update customers.customers set email = 'Dana@Example.com'
                                    where id = '00000000-0000-0000-0000-0000000124f2'$$),
        pg_temp.fails_with_state($$update customers.customers set email = 'dana'
                                    where id = '00000000-0000-0000-0000-0000000124f2'$$),
        pg_temp.fails_with_state($$update customers.customers set email = '@example.com'
                                    where id = '00000000-0000-0000-0000-0000000124f2'$$)],
  array['23514', '23514', '23514'],
  'Given customers.customers, when an email in upper case, without @ or with nothing before it is written, then the check refuses it'
);

select is(
  (select array_agg(convalidated) from pg_constraint
    where conrelid = 'customers.customers'::regclass and conname = 'customers_email_check'),
  array[true],
  'Given the email check, when the migrations ran, then it is the named constraint customers_email_check, added not valid and validated later'
);

-- Saving the email (the create path: job.create)

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a0');
create temp table olive_saved as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124c1', 'carla@example.com')$$) as answer;
reset role;

select is(
  (select array[answer ->> 'outcome', answer -> 'customer' ->> 'id', answer -> 'customer' ->> 'email']
     from olive_saved),
  array['saved', '00000000-0000-0000-0000-0000000124f1', 'carla@example.com'],
  'Given an owner, when they save an email for a job they created, then the answer is saved with the customer and that email'
);

select is(
  pg_temp.email_of('00000000-0000-0000-0000-0000000124f1'),
  'carla@example.com',
  'Given an owner, when they create a job with customerEmail, then the customer is saved with that email'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a0');
create temp table olive_null as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124c1', null)$$) as answer;
reset role;

select is(
  array[(select answer ->> 'outcome' from olive_null), pg_temp.email_of('00000000-0000-0000-0000-0000000124f1')],
  array['saved', 'carla@example.com'],
  'Given a customer with a saved email, when a new job is saved without an email (null), then the saved email stays'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a0');
select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                        '00000000-0000-0000-0000-0000000124c1', 'carla.new@example.com')$$);
reset role;

select is(
  pg_temp.email_of('00000000-0000-0000-0000-0000000124f1'),
  'carla.new@example.com',
  'Given a customer with a saved email, when a new email is saved for their job, then the new email is saved'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a0');
create temp table olive_missing as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124cf', 'ghost@example.com')$$) as answer;
reset role;

select is(
  (select answer from olive_missing),
  '{"outcome": "not_found"}'::jsonb,
  'Given no such job, when the owner saves an email for it, then the answer is not_found'
);

-- Saving the email (the close path: closed this job done)

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a1');
create temp table ann_saved as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124d1', 'dana@example.com')$$) as answer;
reset role;

select is(
  array[(select answer ->> 'outcome' from ann_saved), pg_temp.email_of('00000000-0000-0000-0000-0000000124f2')],
  array['saved', 'dana@example.com'],
  'Given a tech with their own arrived job, when they close it done with customerEmail, then the job''s customer is saved with that email'
);

select is(
  (select (answer ? 'customer')::text from ann_saved),
  'false',
  'Given a tech without customer.view, when they save the email of the job they closed, then the answer is saved without the customer'
);

select is(
  (select array[answer ->> 'outcome', (answer ? 'customer')::text] from olive_saved),
  array['saved', 'true'],
  'Given an owner with customer.view, when they save an email, then the answer has the customer'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a1');
create temp table ann_late as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124d4', 'late.dana@example.com')$$) as answer;
reset role;

select is(
  array[(select answer ->> 'sqlstate' from ann_late), pg_temp.email_of('00000000-0000-0000-0000-0000000124f2')],
  array['42501', 'dana@example.com'],
  'Given a tech who closed a job done more than 24 h ago, when they save its customer''s email, then it is refused and the email stays'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a1');
create temp table ann_other as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124d2', 'not.dana@example.com')$$) as answer;
reset role;

select is(
  array[(select answer ->> 'sqlstate' from ann_other), pg_temp.email_of('00000000-0000-0000-0000-0000000124f2')],
  array['42501', 'dana@example.com'],
  'Given a tech, when they call jobs.save_customer_email for a job they did not close, then it is refused'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a3');
create temp table mia_saved as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124c1', 'mia.guess@example.com')$$) as answer;
reset role;

select is(
  array[(select answer ->> 'sqlstate' from mia_saved), pg_temp.email_of('00000000-0000-0000-0000-0000000124f1')],
  array['42501', 'carla.new@example.com'],
  'Given a member without job.create who closed no job, when they call jobs.save_customer_email, then it is refused'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124b0');
create temp table bob_saved as
  select pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124c1', 'bob@example.com')$$) as in_a,
         pg_temp.answer($$select jobs.save_customer_email('00000000-0000-0000-0000-00000001240b',
                            '00000000-0000-0000-0000-0000000124c1', 'bob@example.com')$$) as in_b;
reset role;

select is(
  array[(select in_a ->> 'sqlstate' from bob_saved), (select in_b ->> 'outcome' from bob_saved),
        pg_temp.email_of('00000000-0000-0000-0000-0000000124f1')],
  array['42501', 'not_found', 'carla.new@example.com'],
  'Given business A''s job and a user of business B, when B calls jobs.save_customer_email for it, then it is refused and A''s customer keeps its email'
);

-- Readers answer the email

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a0');
create temp table olive_reads as
  select pg_temp.answer($$select customers.find_by_phone('00000000-0000-0000-0000-00000001240a', '+15551241002')$$) as dana,
         pg_temp.answer($$select customers.find_by_phone('00000000-0000-0000-0000-00000001240a', '+15551241003')$$) as eve;
reset role;

select is(
  (select array[dana ->> 'email', coalesce(eve ->> 'email', 'null'), (eve ? 'email')::text] from olive_reads),
  array['dana@example.com', 'null', 'true'],
  'Given a customer with a saved email, when the owner looks them up by phone, then the answer shows the email; a customer with no email answers email null'
);

-- Grants

select is(
  pg_temp.runners('jobs.save_customer_email(uuid, uuid, text)'),
  array['jovi_api'],
  'Given the authenticated role, when it calls jobs.save_customer_email directly, then it is refused (granted to jovi_api only)'
);

select is(
  pg_temp.runners('customers.set_email(uuid, uuid, text)'),
  '{}'::text[],
  'Given the authenticated role, when it calls customers.set_email directly, then it is refused (granted to no one)'
);

-- Audit log (ADR 0011)

select results_eq(
  $$select count(*)::int,
           bool_and(l.changed_columns @> array['email']),
           bool_and(coalesce(l.before ->> 'email', 'changed') = 'changed' and l.after ->> 'email' = 'changed')
      from audit.log l
     where l.table_name = 'customers.customers' and l.action = 'customers.customers.update'
       and l.row_id = '00000000-0000-0000-0000-0000000124f1'
       and l.changed_columns @> array['email']$$,
  $$values (2, true, true)$$,
  'Given a customer''s email is saved or changed, when the audit log row is written, then the email column shows "changed", never the address'
);

select is(
  (select count(*)::int
     from audit.log l
     cross join lateral (
       select value from jsonb_each_text(coalesce(l.before, '{}'))
       union all select value from jsonb_each_text(coalesce(l.after, '{}'))) kv
    where l.table_name = 'customers.customers' and kv.value like '%@example.com%'),
  0,
  'Given saved emails, when every audit row of customers is read, then none holds an address'
);

-- Erase clears the email (B59)

select pg_temp.fails_with_state($$update customers.customers set email = 'eve@example.com'
                                  where id = '00000000-0000-0000-0000-0000000124f3'$$);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000124a0');
create temp table olive_erase as
  select pg_temp.answer($$select customers.erase('00000000-0000-0000-0000-00000001240a',
                            '00000000-0000-0000-0000-0000000124f3')$$) as answer;
reset role;

select is(
  array[(select answer ->> 'outcome' from olive_erase), pg_temp.email_of('00000000-0000-0000-0000-0000000124f3'),
        (select coalesce(phone, 'null') || coalesce(name, 'null') || coalesce(last_address, 'null')
           from customers.customers where id = '00000000-0000-0000-0000-0000000124f3')],
  array['erased', 'null', 'nullnullnull'],
  'Given a customer with an email, when the owner erases the customer, then the email is gone (null) with the phone, name and last address'
);

select results_eq(
  $$select count(*)::int,
           bool_and(changed_columns @> array['phone', 'name', 'last_address', 'email', 'deleted_at']),
           bool_and(before ->> 'email' = 'changed' and after ->> 'email' = 'changed')
      from audit.log l
     where l.table_name = 'customers.customers' and l.action = 'customers.customers.update'
       and l.row_id = '00000000-0000-0000-0000-0000000124f3'
       and l.changed_columns @> array['deleted_at']$$,
  $$values (1, true, true)$$,
  'Given an erase of a customer with an email, when its audit row is read, then email is among the changed columns and is "changed" before and after'
);

-- B496: a tech fills an empty email, never changes a saved one.
-- Spec: agent-os/specs/2026-12-24-0620-customer-email-after-close
-- Short ids: u('1') Olive (a0), Ann (a1), Tom (a2) as above.
create function pg_temp.u(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000124' || n)::uuid
$$;
-- jobs.save_customer_email in Key Pro, as the API for `person`.
create function pg_temp.save(person text, job uuid, email text) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform pg_temp.as_caller(pg_temp.u(person));
  result := pg_temp.answer(format('select jobs.save_customer_email(%L, %L, %L)',
                                  pg_temp.u('0a'), job, email));
  reset role;
  return result;
end
$$;
create function pg_temp.customer_rows(customer uuid) returns int language sql as $$
  select count(*)::int from audit.log
   where table_name = 'customers.customers' and row_id = customer
$$;

-- f4: no email. f5: a saved one, with an open job (c5) and one Olive closed (d6). f6: erased. d5,
-- d7 and d8: closed done by Ann.
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email, deleted_at)
select pg_temp.u(n), pg_temp.u('0a'), '+1555124100' || right(n, 1), 'B496 ' || n, '4 Elm St', 1, email, gone
  from (values ('f4', null, null), ('f5', 'kept@example.com', null), ('f6', null, now())) v(n, email, gone);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id)
values (pg_temp.u('c5'), pg_temp.u('0a'), pg_temp.u('f5'), pg_temp.u('e1'), '4 Elm St', pg_temp.u('a0'),
        'new', null);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id,
                       amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, closed_at, closed_by)
select pg_temp.u(job), pg_temp.u('0a'), pg_temp.u(customer), pg_temp.u('e1'), '4 Elm St', pg_temp.u('a0'),
       'done', pg_temp.u('a1'), 10000, 'cash', 'tech', 40, 4000, 6000, now(), pg_temp.u(closer)
  from (values ('d5', 'f4', 'a1'), ('d6', 'f5', 'a0'), ('d7', 'f5', 'a1'), ('d8', 'f6', 'a1'))
       v(job, customer, closer);

create temp table filled as select pg_temp.save('a1', pg_temp.u('d5'), 'door@example.com') as answer;
create temp table filled_again as
  select pg_temp.save('a1', pg_temp.u('d5'), 'ann@example.com') as answer;

select is(
  array[(select answer::text from filled_again), pg_temp.email_of(pg_temp.u('f4'))],
  array['{"outcome": "saved"}', 'door@example.com'],
  'Given a customer whose email a tech filled, when the same tech saves another within 24 h, then the first one stays'
);

select results_eq(
  $$select actor_user_id, after ->> 'email', before ->> 'email' is distinct from after ->> 'email' or before ->> 'email' = 'changed'
      from audit.log
     where table_name = 'customers.customers' and row_id = pg_temp.u('f4')
       and action = 'customers.customers.update' and changed_columns @> array['email']
     order by occurred_at limit 1$$,
  $$values (pg_temp.u('a1'), 'changed', true)$$,
  'Given a tech filled an empty email, then its audit row names that tech and shows the email as "changed"'
);

create temp table before_other as select pg_temp.customer_rows(pg_temp.u('f5')) as n;
create temp table other as select pg_temp.save('a1', pg_temp.u('d7'), 'ann@example.com') as answer;

select is(
  array[(select answer::text from other), pg_temp.email_of(pg_temp.u('f5'))],
  array['{"outcome": "saved"}', 'kept@example.com'],
  'Given a customer with a saved email, when the tech who closed their job saves another, then the saved one stays and the answer is the same `saved`'
);

select is(
  pg_temp.customer_rows(pg_temp.u('f5')),
  (select n from before_other),
  'Given a saved email, when a tech''s other one is not used, then the audit log gets no new customer row'
);

create temp table owner_open as
  select pg_temp.save('a0', pg_temp.u('c5'), 'open@example.com') as answer,
         pg_temp.email_of(pg_temp.u('f5')) as email;
create temp table owner_closed as
  select pg_temp.save('a0', pg_temp.u('d6'), 'closed@example.com') as answer;

select is(
  array[(select answer -> 'customer' ->> 'email' from owner_open), (select email from owner_open),
        (select answer -> 'customer' ->> 'email' from owner_closed), pg_temp.email_of(pg_temp.u('f5'))],
  array['open@example.com', 'open@example.com', 'closed@example.com', 'closed@example.com'],
  'Given a customer with a saved email, when the owner saves another for their job, open or closed by the owner, then the new one is saved and the answer has the customer'
);

create temp table erased as select pg_temp.save('a1', pg_temp.u('d8'), 'gone@example.com') as answer;

select is(
  array[(select answer::text from erased), pg_temp.email_of(pg_temp.u('f6'))],
  array['{"outcome": "not_found"}', 'null'],
  'Given an erased customer, when the tech who closed their job saves an email, then the answer is `not_found` and nothing is saved'
);

-- Ann adds job c6 with an email; Tom takes it over, closes it and saves his own.
insert into identity.role_permissions (business_id, role_id, permission_key)
values (pg_temp.u('0a'), pg_temp.u('ae'), 'job.add_own');
select pg_temp.as_caller(pg_temp.u('a1'));
select jobs.add_own_job(new_id => pg_temp.u('c6'), business => pg_temp.u('0a'),
  customer_phone => '+15551241099', customer_name => 'Nia', customer_email => 'nia@example.com',
  job_address => '6 Elm St', job_type => pg_temp.u('e1'), scheduled => null, quoted_cents => null,
  job_notes => null, fields => '{}', allow_open_job => false, place => null);
reset role;
update jobs.jobs set tech_id = pg_temp.u('a2') where id = pg_temp.u('c6');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.u('c6');
update jobs.jobs set status = 'arrived' where id = pg_temp.u('c6');
update jobs.jobs
   set status = 'done', amount_cents = 10000, payment_method = 'cash',
       paid_to = 'tech', tech_percent = 40, tech_share_cents = 4000, business_share_cents = 6000,
       closed_at = now(), closed_by = pg_temp.u('a2')
 where id = pg_temp.u('c6');
select pg_temp.save('a2', pg_temp.u('c6'), 'tom@example.com');

select is(
  array[(select c.email from customers.customers c join jobs.jobs j on j.customer_id = c.id
          where j.id = pg_temp.u('c6')),
        (select customer_email from jobs.tech_adds where job_id = pg_temp.u('c6'))],
  array['nia@example.com', 'nia@example.com'],
  'Given a job tech A added with an email and tech B closed, when B saves another email, then the customer''s email and what A typed both stay'
);

select * from finish();
rollback;
