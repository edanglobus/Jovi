-- B133 acceptance: who sees the saved customer email on the work view (#310).
-- Spec: agent-os/specs/2026-12-19-0425-customer-email-field
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (disabled) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', now()),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', now()),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', now()),
  ('00000000-0000-0000-0000-0000000040a4', '+15550004014', now()),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000040a0', '+15550004010', 'Olive'),
  ('00000000-0000-0000-0000-0000000040a1', '+15550004011', 'Ann'),
  ('00000000-0000-0000-0000-0000000040a3', '+15550004013', 'Dan'),
  ('00000000-0000-0000-0000-0000000040a4', '+15550004014', 'Eve'),
  ('00000000-0000-0000-0000-0000000040b0', '+15550004020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000400a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000400b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000040ad', '00000000-0000-0000-0000-00000000400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000040ae', '00000000-0000-0000-0000-00000000400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000040bd', '00000000-0000-0000-0000-00000000400b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000400a'::uuid, '00000000-0000-0000-0000-0000000040ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a0', '00000000-0000-0000-0000-0000000040ad', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-0000000040ae', true),
  ('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040a4', '00000000-0000-0000-0000-0000000040ae', false),
  ('00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040b0', '00000000-0000-0000-0000-0000000040bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000040e1', '00000000-0000-0000-0000-00000000400a', 'car_lockout', 'Car lockout', 'car', 40),
  ('00000000-0000-0000-0000-0000000040e3', '00000000-0000-0000-0000-00000000400b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count, email) values
  ('00000000-0000-0000-0000-0000000040f1', '00000000-0000-0000-0000-00000000400a', '+15551114444', 'Dana', '1 Main St', 3, 'dana@example.com'),
  ('00000000-0000-0000-0000-0000000040f2', '00000000-0000-0000-0000-00000000400a', '+15551114445', 'Nora', null, 1, null),
  ('00000000-0000-0000-0000-0000000040f3', '00000000-0000-0000-0000-00000000400b', '+15553334444', 'Bea', null, 1, 'bea@example.com');
-- c1 Ann made for Dana; c2 Olive made for Dana; c3 Ann made for Nora (no email); c4 Ann made
-- for Dana, now Dan's; c9 Bob made in Bob Locks. All taken by their tech.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000040c1', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '1 Main St', '00000000-0000-0000-0000-0000000040a1'),
  ('00000000-0000-0000-0000-0000000040c2', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '1 Main St', '00000000-0000-0000-0000-0000000040a0'),
  ('00000000-0000-0000-0000-0000000040c3', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f2',
   '00000000-0000-0000-0000-0000000040e1', '2 Main St', '00000000-0000-0000-0000-0000000040a1'),
  ('00000000-0000-0000-0000-0000000040c4', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040f1',
   '00000000-0000-0000-0000-0000000040e1', '1 Main St', '00000000-0000-0000-0000-0000000040a1'),
  ('00000000-0000-0000-0000-0000000040c9', '00000000-0000-0000-0000-00000000400b', '00000000-0000-0000-0000-0000000040f3',
   '00000000-0000-0000-0000-0000000040e3', '9 Elm St', '00000000-0000-0000-0000-0000000040b0');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040a1'
 where id in ('00000000-0000-0000-0000-0000000040c1', '00000000-0000-0000-0000-0000000040c2',
              '00000000-0000-0000-0000-0000000040c3');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040a3'
 where id = '00000000-0000-0000-0000-0000000040c4';
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000000040b0'
 where id = '00000000-0000-0000-0000-0000000040c9';
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

-- The customer part of the work view for one caller and job.
create function pg_temp.customer_of(person uuid, business uuid, job uuid) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_caller(person);
  return jobs.work_view(business, job) -> 'customer';
end
$$;

select is(
  pg_temp.customer_of('00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1') ->> 'email',
  'dana@example.com',
  'Given a tech who created their own job and its customer has a saved email, when they open the work view, then customer.email is that email'
);
select is(
  pg_temp.customer_of('00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c2') -> 'email',
  'null'::jsonb,
  'Given a tech working a job the owner created and its customer has a saved email, when they open the work view, then customer.email is null'
);
select is(
  pg_temp.customer_of('00000000-0000-0000-0000-0000000040a1', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c3') -> 'email',
  'null'::jsonb,
  'Given a tech who created their own job and its customer has no email, when they open the work view, then customer.email is null'
);
select is(
  pg_temp.customer_of('00000000-0000-0000-0000-0000000040a3', '00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4') -> 'email',
  'null'::jsonb,
  'Given a tech who created a job that is now assigned to another tech, when the other tech opens the work view, then customer.email is null'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000040a1');
select results_eq(
  $$select jobs.work_view('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c4') ->> 'outcome'
    union all
    select jobs.work_view('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c9') ->> 'outcome'$$,
  $$values ('not_found'), ('not_found')$$,
  'Given jobs.work_view after the migration, when it runs for a job of another tech or another business, then it still answers not_found'
);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000040b0');
-- Bob is not in Key Pro: the database refuses (the API answers not_found before asking).
select ok(
  pg_temp.fails_with($$select jobs.work_view('00000000-0000-0000-0000-00000000400a', '00000000-0000-0000-0000-0000000040c1')$$, '42501'),
  'Given business A''s job created by a tech and a user of business B, when B opens its work view, then they get not_found and no email'
);

reset role;
select ok(
  to_regprocedure('customers.email_by_id(uuid, uuid)') is not null
    and not has_function_privilege('authenticated', to_regprocedure('customers.email_by_id(uuid, uuid)'), 'execute')
    and not has_function_privilege('anon', to_regprocedure('customers.email_by_id(uuid, uuid)'), 'execute'),
  'Given customers.email_by_id, when authenticated or anon calls it directly, then it is refused'
);
select ok(
  to_regprocedure('customers.email_by_id(uuid, uuid)') is not null
    and not has_function_privilege('public', to_regprocedure('customers.email_by_id(uuid, uuid)'), 'execute')
    and not has_function_privilege('jovi_api', to_regprocedure('customers.email_by_id(uuid, uuid)'), 'execute'),
  'Given customers.email_by_id, when the API role or public calls it directly, then it is refused'
);

select * from finish();
rollback;
