-- B316 acceptance: jobs.job_money reads a done job's saved money for Past job's Money card.
-- Spec: agent-os/specs/2026-12-21-1030-past-job-full
-- The API calls it as the role jovi_api, with the caller's token claims set. It answers
-- {outcome: not_found | illegal | found}; found carries the saved amount, payment method, payer,
-- percent, both names, both shares and the parts total of each payer. The API takes the cuts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Fixtures, written as the database owner. Olive owns Bright Home; Dani is its tech at 35%; Mike
-- is an office member with job.view_all. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000316a0', '+15550031600', now()),
  ('00000000-0000-0000-0000-0000000316a1', '+15550031601', now()),
  ('00000000-0000-0000-0000-0000000316a2', '+15550031602', now()),
  ('00000000-0000-0000-0000-0000000316b0', '+15550031610', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000316a0', '+15550031600', 'Olive'),
  ('00000000-0000-0000-0000-0000000316a1', '+15550031601', 'Dani'),
  ('00000000-0000-0000-0000-0000000316a2', '+15550031602', 'Mike'),
  ('00000000-0000-0000-0000-0000000316b0', '+15550031610', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000003160a', 'Bright Home', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000003160b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000316ad', '00000000-0000-0000-0000-00000003160a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000316ae', '00000000-0000-0000-0000-00000003160a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000316af', '00000000-0000-0000-0000-00000003160a', 'office', 'Office'),
  ('00000000-0000-0000-0000-0000000316bd', '00000000-0000-0000-0000-00000003160b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000003160a'::uuid, '00000000-0000-0000-0000-0000000316ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000003160b', '00000000-0000-0000-0000-0000000316bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000003160a', '00000000-0000-0000-0000-0000000316ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000003160a', '00000000-0000-0000-0000-0000000316af', 'job.view_all';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000003160a', '00000000-0000-0000-0000-0000000316a0', '00000000-0000-0000-0000-0000000316ad', null),
  ('00000000-0000-0000-0000-00000003160a', '00000000-0000-0000-0000-0000000316a1', '00000000-0000-0000-0000-0000000316ae', 35),
  ('00000000-0000-0000-0000-00000003160a', '00000000-0000-0000-0000-0000000316a2', '00000000-0000-0000-0000-0000000316af', null),
  ('00000000-0000-0000-0000-00000003160b', '00000000-0000-0000-0000-0000000316b0', '00000000-0000-0000-0000-0000000316bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000316e1', '00000000-0000-0000-0000-00000003160a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000316e3', '00000000-0000-0000-0000-00000003160b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000316f1', '00000000-0000-0000-0000-00000003160a', '+15551316555', 'Carla', '1 Main St', 4),
  ('00000000-0000-0000-0000-0000000316f3', '00000000-0000-0000-0000-00000003160b', '+15553316777', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000316' || n)::uuid, '00000000-0000-0000-0000-00000003160a',
         '00000000-0000-0000-0000-0000000316f1', '00000000-0000-0000-0000-0000000316e1', '1 Main St',
         '00000000-0000-0000-0000-0000000316a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000316c0', '00000000-0000-0000-0000-00000003160b', '00000000-0000-0000-0000-0000000316f3',
   '00000000-0000-0000-0000-0000000316e3', '9 Elm St', '00000000-0000-0000-0000-0000000316b0');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000316' || n)::uuid
$$;

create function pg_temp.bright() returns uuid language sql as $$
  select '00000000-0000-0000-0000-00000003160a'::uuid
$$;

create function pg_temp.money(n text) returns jsonb language sql as $$
  select jobs.job_money(pg_temp.bright(), pg_temp.job(n))
$$;

create function pg_temp.walk(n text, tech uuid, statuses text[]) returns void language plpgsql as $$
declare
  s text;
begin
  update jobs.jobs set tech_id = tech where id = pg_temp.job(n);
  foreach s in array statuses loop
    update jobs.jobs set status = s where id = pg_temp.job(n);
  end loop;
end
$$;

-- c1: $150 cash to Dani, $25 parts of hers and $10 of the business, 35%. c2 arrived, c3
-- canceled, c4 done then deleted, c5 $150 card to the business. Bob's c0 is done.
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000316a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c3', 'c4', 'c5']) n;
select pg_temp.walk('c0', '00000000-0000-0000-0000-0000000316b0', array['accepted', 'on_the_way', 'arrived']);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000316a0');
select jobs.close_job(pg_temp.bright(), pg_temp.job('c1'), 'done', jsonb_build_object(
  'amount_cents', 15000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[{"name": "Pins", "quantity": 1, "cost_cents": 2500, "paid_by": "tech"},
             {"name": "Cylinder", "quantity": 1, "cost_cents": 1000, "paid_by": "business"}]'::jsonb,
  'tech_share_cents', 6525, 'business_share_cents', 8475, 'balance_change_cents', -8475), null);
select jobs.close_job(pg_temp.bright(), pg_temp.job('c3'), 'customer_canceled', null, 'No one home');
select jobs.close_job(pg_temp.bright(), pg_temp.job('c4'), 'done', jsonb_build_object(
  'amount_cents', 1000, 'payment_method', 'card', 'paid_to', 'business', 'tech_percent', 35,
  'parts', '[]'::jsonb, 'tech_share_cents', 350, 'business_share_cents', 650,
  'balance_change_cents', 350), null);
select jobs.close_job(pg_temp.bright(), pg_temp.job('c5'), 'done', jsonb_build_object(
  'amount_cents', 15000, 'payment_method', 'card', 'paid_to', 'business', 'tech_percent', 35,
  'parts', '[]'::jsonb, 'tech_share_cents', 5250, 'business_share_cents', 9750,
  'balance_change_cents', 5250), null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000316b0');
select jobs.close_job('00000000-0000-0000-0000-00000003160b', pg_temp.job('c0'), 'done', jsonb_build_object(
  'amount_cents', 8000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[]'::jsonb, 'tech_share_cents', 2800, 'business_share_cents', 5200,
  'balance_change_cents', -5200), null);
select pg_temp.as_owner();
update jobs.jobs set deleted_at = now() where id = pg_temp.job('c4');

-- The owner reads

select pg_temp.as_caller('00000000-0000-0000-0000-0000000316a0');
select is(
  pg_temp.money('c1'),
  jsonb_build_object('outcome', 'found', 'money', jsonb_build_object(
    'amount_cents', 15000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
    'tech_name', 'Dani', 'business_name', 'Bright Home',
    'tech_share_cents', 6525, 'business_share_cents', 8475,
    'parts_by_tech_cents', 2500, 'parts_by_business_cents', 1000,
    'customer_lines', null, 'parts', '[{"name": "Pins", "quantity": 1, "cost_cents": 2500, "paid_by": "tech", "customer_cents": null},
      {"name": "Cylinder", "quantity": 1, "cost_cents": 1000, "paid_by": "business", "customer_cents": null}]'::jsonb,
    'receipt_sent_at', null, 'tax_basis_points', null, 'tax_cents', 0)),
  'Given parts paid by both the tech and the business, when the owner asks, then each payer''s parts are answered apart with the saved amount, method, payer, percent, names and shares'
);

select is(
  array[pg_temp.money('c5') -> 'money' ->> 'parts_by_tech_cents',
        pg_temp.money('c5') -> 'money' ->> 'parts_by_business_cents',
        pg_temp.money('c5') -> 'money' ->> 'paid_to'],
  array['0', '0', 'business'],
  'Given a done job with no parts paid by card, when the owner asks, then both parts totals are 0 and it is paid to the business'
);

select is(
  array[pg_temp.money('c2') ->> 'outcome', pg_temp.money('c3') ->> 'outcome'],
  array['illegal', 'illegal'],
  'Given an open job (arrived) or a customer canceled job, when the owner asks, then the answer is illegal'
);

select is(
  array[pg_temp.money('c4') ->> 'outcome', pg_temp.money('c9') ->> 'outcome'],
  array['not_found', 'not_found'],
  'Given no such job, or a deleted job, when the owner asks, then not_found'
);

select is(
  pg_temp.money('c0') ->> 'outcome',
  'not_found',
  'Given an owner of business A, when they ask for the money of a business B job, then not_found'
);

select is(
  jobs.job_money('00000000-0000-0000-0000-00000003160b', pg_temp.job('c0')) ->> 'outcome',
  'not_found',
  'Given Olive is not in Bob Locks, when she asks for its job''s money, then not_found'
);

-- Who may read

select pg_temp.as_caller('00000000-0000-0000-0000-0000000316a1');
select is(
  pg_temp.money('c1') ->> 'outcome',
  'not_found',
  'Given a tech without job.view_all, when they ask for their own done job''s money, then not_found'
);

select pg_temp.as_owner();
delete from identity.role_permissions
 where role_id = '00000000-0000-0000-0000-0000000316af' and permission_key = 'job.view_all';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000316a2');
select is(
  pg_temp.money('c1') ->> 'outcome',
  'not_found',
  'Given a member whose job.view_all was turned off, when they ask, then not_found (checked live)'
);

-- The tech left

select pg_temp.as_owner();
insert into identity.erased_members (business_id, user_id, erased_at)
  values (pg_temp.bright(), '00000000-0000-0000-0000-0000000316a1', now());
select pg_temp.as_caller('00000000-0000-0000-0000-0000000316a0');
select is(
  array[pg_temp.money('c1') ->> 'outcome', pg_temp.money('c1') -> 'money' ->> 'tech_name',
        pg_temp.money('c1') -> 'money' ->> 'amount_cents'],
  array['found', null, '15000'],
  'Given the tech of the job is no longer a member, when the owner asks, then tech_name is null and the money is still answered'
);

select pg_temp.as_owner();
select is(
  (select array_agg(r order by r) from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'jobs.job_money(uuid,uuid)'::regprocedure, 'EXECUTE')),
  array['jovi_api'],
  'Given the new function, when its grants are checked, then only the API role runs it'
);

select * from finish();
rollback;
