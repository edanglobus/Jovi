-- B83 acceptance: the customer chip shows the last job amount.
-- Spec: agent-os/specs/2026-12-14-2032-customer-last-amount
-- The API calls customers.find_by_phone as the role jovi_api, with the caller's token claims set.
-- jobs.last_done_amount is reached only through it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Olive owns Key Pro, Ann is its tech, Bob owns Bob Locks.
-- Cora works the desk at Key Pro: she sees customers but not jobs (customer.view, no job.view_all).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000083a0', '+15550008310', now()),
  ('00000000-0000-0000-0000-0000000083a1', '+15550008311', now()),
  ('00000000-0000-0000-0000-0000000083b0', '+15550008320', now()),
  ('00000000-0000-0000-0000-0000000083a2', '+15550008312', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000083a0', '+15550008310', 'Olive'),
  ('00000000-0000-0000-0000-0000000083a1', '+15550008311', 'Ann'),
  ('00000000-0000-0000-0000-0000000083b0', '+15550008320', 'Bob'),
  ('00000000-0000-0000-0000-0000000083a2', '+15550008312', 'Cora');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000830a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000830b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000083ad', '00000000-0000-0000-0000-00000000830a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000083ae', '00000000-0000-0000-0000-00000000830a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000083af', '00000000-0000-0000-0000-00000000830a', 'desk', 'Desk'),
  ('00000000-0000-0000-0000-0000000083bd', '00000000-0000-0000-0000-00000000830b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000830a'::uuid, '00000000-0000-0000-0000-0000000083ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000830b', '00000000-0000-0000-0000-0000000083bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000830a', '00000000-0000-0000-0000-0000000083ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select '00000000-0000-0000-0000-00000000830a', '00000000-0000-0000-0000-0000000083af', 'customer.view';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000830a', '00000000-0000-0000-0000-0000000083a0', '00000000-0000-0000-0000-0000000083ad', null),
  ('00000000-0000-0000-0000-00000000830a', '00000000-0000-0000-0000-0000000083a1', '00000000-0000-0000-0000-0000000083ae', 40),
  ('00000000-0000-0000-0000-00000000830a', '00000000-0000-0000-0000-0000000083a2', '00000000-0000-0000-0000-0000000083af', null),
  ('00000000-0000-0000-0000-00000000830b', '00000000-0000-0000-0000-0000000083b0', '00000000-0000-0000-0000-0000000083bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000083e1', '00000000-0000-0000-0000-00000000830a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000083e3', '00000000-0000-0000-0000-00000000830b', 'rekey', 'Rekey', 'key', 60);
-- One customer per acceptance line, so each line has its own ids (learnings: shared transaction).
insert into customers.customers (id, business_id, phone, name, job_count) values
  ('00000000-0000-0000-0000-0000000083f1', '00000000-0000-0000-0000-00000000830a', '+15558300001', 'Carla', 2),
  ('00000000-0000-0000-0000-0000000083f2', '00000000-0000-0000-0000-00000000830a', '+15558300002', 'Dan', 2),
  ('00000000-0000-0000-0000-0000000083f3', '00000000-0000-0000-0000-00000000830a', '+15558300003', 'Eve', 2),
  ('00000000-0000-0000-0000-0000000083f4', '00000000-0000-0000-0000-00000000830a', '+15558300004', 'Fay', 1),
  ('00000000-0000-0000-0000-0000000083f5', '00000000-0000-0000-0000-00000000830a', '+15558300005', 'Gus', 1),
  ('00000000-0000-0000-0000-0000000083f6', '00000000-0000-0000-0000-00000000830a', '+15558300006', 'Hal', 1),
  ('00000000-0000-0000-0000-0000000083f7', '00000000-0000-0000-0000-00000000830a', '+15558300007', 'Ivy', 2),
  ('00000000-0000-0000-0000-0000000083f8', '00000000-0000-0000-0000-00000000830a', '+15558300008', 'Jon', 2),
  ('00000000-0000-0000-0000-0000000083fb', '00000000-0000-0000-0000-00000000830b', '+15558300001', 'Carla B', 1),
  ('00000000-0000-0000-0000-0000000083fc', '00000000-0000-0000-0000-00000000830b', '+15558300006', 'Hal B', 1);

-- A done job with all its money (the shares must add up), closed at the given time.
create function pg_temp.done(n text, business text, customer text, amount bigint,
                             closed timestamptz, deleted timestamptz default null)
returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status,
                         tech_id, amount_cents, payment_method, paid_to, tech_percent,
                         tech_share_cents, business_share_cents, closed_at, closed_by, deleted_at)
  values (('00000000-0000-0000-0000-0000000083' || n)::uuid,
          ('00000000-0000-0000-0000-00000000830' || business)::uuid,
          ('00000000-0000-0000-0000-0000000083' || customer)::uuid,
          ('00000000-0000-0000-0000-0000000083' || case business when 'a' then 'e1' else 'e3' end)::uuid,
          '1 Main St', '00000000-0000-0000-0000-0000000083a0', 'done',
          '00000000-0000-0000-0000-0000000083a1', amount, 'cash', 'business', 40,
          amount * 40 / 100, amount - amount * 40 / 100, closed,
          '00000000-0000-0000-0000-0000000083a0', deleted)
$$;
create function pg_temp.canceled(n text, customer text, closed timestamptz) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status,
                         closed_at, closed_by, cancel_reason)
  values (('00000000-0000-0000-0000-0000000083' || n)::uuid, '00000000-0000-0000-0000-00000000830a',
          ('00000000-0000-0000-0000-0000000083' || customer)::uuid, '00000000-0000-0000-0000-0000000083e1',
          '1 Main St', '00000000-0000-0000-0000-0000000083a0', 'canceled', closed,
          '00000000-0000-0000-0000-0000000083a0', 'Customer canceled')
$$;
create function pg_temp.open(n text, customer text) returns void language sql as $$
  insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  values (('00000000-0000-0000-0000-0000000083' || n)::uuid, '00000000-0000-0000-0000-00000000830a',
          ('00000000-0000-0000-0000-0000000083' || customer)::uuid, '00000000-0000-0000-0000-0000000083e1',
          '1 Main St', '00000000-0000-0000-0000-0000000083a0')
$$;

-- Carla: two done jobs; the one closed last is not the one made last.
select pg_temp.done('11', 'a', 'f1', 18000, '2026-12-10 15:00Z');
select pg_temp.done('12', 'a', 'f1', 12000, '2026-12-09 15:00Z');
-- Dan: a done job, then a canceled one closed later.
select pg_temp.done('21', 'a', 'f2', 15000, '2026-12-09 15:00Z');
select pg_temp.canceled('22', 'f2', '2026-12-11 15:00Z');
-- Eve: one open job and one canceled job.
select pg_temp.open('31', 'f3');
select pg_temp.canceled('32', 'f3', '2026-12-11 15:00Z');
-- Fay: a done job of 20000, corrected to 25000 the way jobs.correct_amount does it (B17).
select pg_temp.done('41', 'a', 'f4', 20000, '2026-12-10 15:00Z');
select platform.open_mark('jobs.correcting', '00000000-0000-0000-0000-000000008341');
update jobs.jobs set amount_cents = 25000, tech_share_cents = 10000, business_share_cents = 15000
 where id = '00000000-0000-0000-0000-000000008341';
select platform.close_mark('jobs.correcting');
-- Gus: a done job for $0.
select pg_temp.done('51', 'a', 'f5', 0, '2026-12-10 15:00Z');
-- Carla and Hal in Bob Locks: later done jobs there must not leak into Key Pro.
select pg_temp.done('61', 'b', 'fb', 99900, '2026-12-12 15:00Z');
select pg_temp.open('62', 'f6');
select pg_temp.done('63', 'b', 'fc', 30000, '2026-12-12 15:00Z');
-- Ivy: a done job, then a later done job that was deleted.
select pg_temp.done('71', 'a', 'f7', 11000, '2026-12-09 15:00Z');
select pg_temp.done('72', 'a', 'f7', 22000, '2026-12-11 15:00Z', now());
-- Jon: two done jobs closed at the same moment; the higher id (uuid v7: made later) wins.
select pg_temp.done('81', 'a', 'f8', 13000, '2026-12-10 15:00Z');
select pg_temp.done('82', 'a', 'f8', 14000, '2026-12-10 15:00Z');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The amount in the lookup answer, as jsonb. A missing key is SQL null, a null amount is 'null'.
create function pg_temp.amount(business text, phone text) returns jsonb language sql as $$
  select customers.find_by_phone(('00000000-0000-0000-0000-00000000830' || business)::uuid, phone)
         -> 'last_job_amount_cents'
$$;

-- Looking up as Olive (owner of Key Pro) and Bob (owner of Bob Locks)

select pg_temp.as_caller('00000000-0000-0000-0000-0000000083a0');

select is(
  pg_temp.amount('a', '+15558300001'), '18000'::jsonb,
  'Given a customer with two done jobs, when the owner looks up the phone, then the answer has the amount of the one closed last'
);

select is(
  pg_temp.amount('a', '+15558300002'), '15000'::jsonb,
  'Given a customer whose last closed job was canceled, when the owner looks up the phone, then the amount is the last done job''s, not the canceled one''s'
);

select is(
  pg_temp.amount('a', '+15558300003'), 'null'::jsonb,
  'Given a customer with only open or canceled jobs, when the owner looks up the phone, then the amount is null'
);

select is(
  pg_temp.amount('a', '+15558300004'), '25000'::jsonb,
  'Given a done job whose amount was corrected, when the owner looks up the phone, then the corrected amount comes back'
);

select is(
  pg_temp.amount('a', '+15558300005'), '0'::jsonb,
  'Given a done job with amount 0, when the owner looks up the phone, then the amount is 0, not null'
);

create temp table key_pro_amounts as
  select pg_temp.amount('a', '+15558300001') as carla, pg_temp.amount('a', '+15558300006') as hal;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000083b0');
create temp table bob_amounts as select pg_temp.amount('b', '+15558300001') as carla;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000083a0');
select is(
  (select jsonb_build_array(k.carla, k.hal, b.carla) from key_pro_amounts k, bob_amounts b),
  '[18000, null, 99900]'::jsonb,
  'Given the same phone with a done job in business B, when the owner of business A looks it up in A, then A''s amount comes back (null if A has no done job)'
);

select is(
  pg_temp.amount('a', '+15558300007'), '11000'::jsonb,
  'Given a deleted done job, when the owner looks up the phone, then it is not the last job'
);

select is(
  pg_temp.amount('a', '+15558300008'), '14000'::jsonb,
  'Given two done jobs closed at the same time, when the owner looks up the phone, then the amount of the one with the higher id comes back'
);
reset role;

-- Permissions

select pg_temp.as_caller('00000000-0000-0000-0000-0000000083a1');
select throws_ok(
  $$select customers.find_by_phone('00000000-0000-0000-0000-00000000830a', '+15558300001')$$,
  '42501', null,
  'Given a tech of the business, when the database lookup runs as them, then it is refused (no amount)'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000083a2');
select is(
  (select jsonb_build_array(r ->> 'name', r -> 'last_job_amount_cents')
     from customers.find_by_phone('00000000-0000-0000-0000-00000000830a', '+15558300001') r),
  '["Carla", null]'::jsonb,
  'Given a member who may see customers but not jobs (customer.view, no job.view_all), when they look up a phone, then they get the customer but the amount is null'
);
reset role;

select ok(
  exists (select 1 from pg_indexes
           where schemaname = 'jobs' and indexname = 'jobs_customer_last_done'
             and indexdef like '%(business_id, customer_id, closed_at DESC NULLS LAST, id DESC)%'
             and indexdef like '%status = ''done''%' and indexdef like '%deleted_at IS NULL%'),
  'Given jobs.jobs, when its indexes are checked, then a partial index serves the last done job per customer'
);

select ok(
  to_regprocedure('jobs.last_done_amount(uuid,uuid)') is not null
  and not exists (
    select 1 from (values ('jovi_api'), ('authenticated'), ('anon'), ('service_role'), ('public')) roles(r)
     where coalesce(has_function_privilege(r, to_regprocedure('jobs.last_done_amount(uuid,uuid)'), 'EXECUTE'), false)),
  'Given jobs.last_done_amount, when its grants are checked, then no role (API, authenticated, anon) may run it directly'
);

select * from finish();
rollback;
