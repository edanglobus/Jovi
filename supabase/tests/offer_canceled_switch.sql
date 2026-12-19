-- B257 acceptance: "Job no longer available" follows the "Job changed or canceled" switch.
-- Spec: agent-os/specs/2026-12-18-2115-offer-canceled-switch
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
-- Calls go through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Ids: people and jobs end in 0002570000xx.
create function pg_temp.id(s text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000257' || s)::uuid
$$;
create function pg_temp.key_pro() returns uuid language sql immutable as $$ select pg_temp.id('00000a') $$;
create function pg_temp.bob_locks() returns uuid language sql immutable as $$ select pg_temp.id('00000b') $$;
create function pg_temp.olive() returns uuid language sql immutable as $$ select pg_temp.id('0000a0') $$;
create function pg_temp.ann() returns uuid language sql immutable as $$ select pg_temp.id('0000a1') $$;
create function pg_temp.sam() returns uuid language sql immutable as $$ select pg_temp.id('0000a7') $$;
create function pg_temp.bob() returns uuid language sql immutable as $$ select pg_temp.id('0000b0') $$;
create function pg_temp.job(n text) returns uuid language sql immutable as $$ select pg_temp.id('0000' || n) $$;

-- Fixtures, written as the database owner. Olive owns Key Pro, Bob owns Bob Locks. Sam is a tech
-- in both and turned job_changed off in Key Pro only. Ann is a Key Pro tech with every switch on.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.olive(), '+15552572010', now()),
  (pg_temp.ann(), '+15552572011', now()),
  (pg_temp.sam(), '+15552572017', now()),
  (pg_temp.bob(), '+15552572020', now());
insert into identity.users (id, phone, name) values
  (pg_temp.olive(), '+15552572010', 'Olive'),
  (pg_temp.ann(), '+15552572011', 'Ann'),
  (pg_temp.sam(), '+15552572017', 'Sam'),
  (pg_temp.bob(), '+15552572020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  (pg_temp.key_pro(), 'Key Pro', 'America/New_York', 40),
  (pg_temp.bob_locks(), 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('0000ad'), pg_temp.key_pro(), 'owner', 'Owner'),
  (pg_temp.id('0000ae'), pg_temp.key_pro(), 'technician', 'Technician'),
  (pg_temp.id('0000bd'), pg_temp.bob_locks(), 'owner', 'Owner'),
  (pg_temp.id('0000be'), pg_temp.bob_locks(), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.key_pro(), pg_temp.id('0000ad'), key from identity.permissions
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000bd'), key from identity.permissions
  union all
  select pg_temp.key_pro(), pg_temp.id('0000ae'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.bob_locks(), pg_temp.id('0000be'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.key_pro(), pg_temp.olive(), pg_temp.id('0000ad'), true),
  (pg_temp.key_pro(), pg_temp.ann(), pg_temp.id('0000ae'), true),
  (pg_temp.key_pro(), pg_temp.sam(), pg_temp.id('0000ae'), true),
  (pg_temp.bob_locks(), pg_temp.bob(), pg_temp.id('0000bd'), true),
  (pg_temp.bob_locks(), pg_temp.sam(), pg_temp.id('0000be'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('0000e1'), pg_temp.key_pro(), 'car_lockout', 'Car lockout', 'car', 30),
  (pg_temp.id('0000e2'), pg_temp.bob_locks(), 'car_lockout', 'Car lockout', 'car', 30);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('0000f1'), pg_temp.key_pro(), '+15551112222', 'Carla', '1 Main St', 12),
  (pg_temp.id('0000f2'), pg_temp.bob_locks(), '+15551113333', 'Cody', '2 Oak St', 3);

-- Jobs, all offered: c1 Key Pro (Sam and Ann open) | d1 Bob Locks (Sam open)
insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, address, created_by)
  values
  (pg_temp.job('c1'), pg_temp.key_pro(), pg_temp.id('0000f1'), pg_temp.id('0000e1'), 'offered',
   '1 Main St, Austin', pg_temp.olive()),
  (pg_temp.job('d1'), pg_temp.bob_locks(), pg_temp.id('0000f2'), pg_temp.id('0000e2'), 'offered',
   '2 Oak St, Dallas', pg_temp.bob());
insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by) values
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.sam(), pg_temp.olive()),
  (pg_temp.key_pro(), pg_temp.job('c1'), pg_temp.ann(), pg_temp.olive()),
  (pg_temp.bob_locks(), pg_temp.job('d1'), pg_temp.sam(), pg_temp.bob());
insert into messaging.settings (business_id, user_id, category, enabled) values
  (pg_temp.key_pro(), pg_temp.sam(), 'job_changed', false);
grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- The owner cancels the job; a failure answers {error: sqlstate}.
create function pg_temp.cancel(person uuid, business uuid, n text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    answer := jobs.cancel_job(business, pg_temp.job(n), 'Customer found keys');
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- The person turns a category on or off; a failure answers {error: sqlstate}.
create function pg_temp.set_setting(person uuid, business uuid, category text, enabled boolean)
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  begin
    answer := messaging.set_setting(business, category, enabled);
  exception when others then
    answer := jsonb_build_object('error', sqlstate);
  end;
  reset role;
  return coalesce(answer, 'null'::jsonb);
end
$$;

-- Reads as the database owner.
create function pg_temp.told(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from messaging.notifications
   where job_id = pg_temp.job(n) and user_id = person and category = 'offer_canceled'
$$;
create function pg_temp.pushes(n text, person uuid) returns integer language sql as $$
  select count(*)::integer from platform.outbox
   where name = 'NotificationSaved' and payload ->> 'jobId' = pg_temp.job(n)::text
     and payload ->> 'userId' = person::text and payload ->> 'category' = 'offer_canceled'
$$;

create temp table answers (name text primary key, answer jsonb);
insert into answers values
  ('c1', pg_temp.cancel(pg_temp.olive(), pg_temp.key_pro(), 'c1')),
  ('d1', pg_temp.cancel(pg_temp.bob(), pg_temp.bob_locks(), 'd1')),
  ('set', pg_temp.set_setting(pg_temp.ann(), pg_temp.key_pro(), 'offer_canceled', false));
create function pg_temp.answer(n text) returns jsonb language sql as $$
  select answer from answers where name = n
$$;

-- Database

select results_eq(
  $$values (pg_temp.answer('c1') ->> 'outcome', pg_temp.told('c1', pg_temp.sam()),
            pg_temp.pushes('c1', pg_temp.sam()))$$,
  $$values ('canceled', 0, 0)$$,
  'Given a tech who turned `job_changed` off in a business, when the owner cancels a job they have an open offer on, then they get no `offer_canceled` and no push'
);

select results_eq(
  $$values (pg_temp.told('c1', pg_temp.ann()), pg_temp.pushes('c1', pg_temp.ann()))$$,
  $$values (1, 1)$$,
  'Given a tech with `job_changed` on, when the owner cancels a job they have an open offer on, then they get one `offer_canceled` for the job'
);

select results_eq(
  $$values (pg_temp.answer('set') ->> 'error',
            (select count(*)::integer from messaging.settings
              where user_id = pg_temp.ann() and category = 'offer_canceled'))$$,
  $$values ('23514', 0)$$,
  'Given `messaging.set_setting`, when a tech turns `offer_canceled` off, then the database refuses it and nothing is saved'
);

select throws_ok(
  format($$insert into messaging.settings (business_id, user_id, category, enabled)
           values (%L, %L, 'offer_canceled', false)$$, pg_temp.bob_locks(), pg_temp.sam()),
  '23514', null,
  'Given `messaging.settings`, when a row for `offer_canceled` is written directly, then the database refuses it'
);

select results_eq(
  $$select messaging.switch_of(c) from (values ('offer_canceled'), ('job_changed'),
           ('job_offer'), ('job_closed')) v(c)$$,
  $$values ('job_changed'), ('job_changed'), ('job_offer'), ('job_closed')$$,
  'Given `messaging.switch_of`, when it reads `offer_canceled`, then it answers `job_changed`, and any other category answers itself'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('public'), ('jovi_api')) roles(r)
    where to_regprocedure('messaging.switch_of(text)') is null
       or has_function_privilege(r, to_regprocedure('messaging.switch_of(text)'), 'execute'))
  || (select coalesce(array_agg('service_role cannot'::text), '{}')
        where to_regprocedure('messaging.switch_of(text)') is null
           or not has_function_privilege('service_role', to_regprocedure('messaging.switch_of(text)'), 'execute')),
  '{}'::text[],
  'Given `messaging.switch_of`, when its grants are checked, then only `service_role` runs it'
);

-- Permissions

select results_eq(
  $$values (pg_temp.answer('d1') ->> 'outcome', pg_temp.told('d1', pg_temp.sam()),
            pg_temp.told('c1', pg_temp.sam()))$$,
  $$values ('canceled', 1, 0)$$,
  'Given Sam turned `job_changed` off in business A only, when owners of A and B each cancel a job Sam has an open offer on, then Sam gets `offer_canceled` from B and not from A'
);

select * from finish();
rollback;
