-- B240 acceptance: the owner's correction preview reads a done job's money, with no lock.
-- Spec: agent-os/specs/2026-12-18-2300-web-owner-correction
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech. Bob owns Bob
-- Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000042a0', '+15550004210', now()),
  ('00000000-0000-0000-0000-0000000042a1', '+15550004211', now()),
  ('00000000-0000-0000-0000-0000000042b0', '+15550004220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000042a0', '+15550004210', 'Olive'),
  ('00000000-0000-0000-0000-0000000042a1', '+15550004211', 'Ann'),
  ('00000000-0000-0000-0000-0000000042b0', '+15550004220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000420a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000420b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000042ad', '00000000-0000-0000-0000-00000000420a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000042ae', '00000000-0000-0000-0000-00000000420a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000042bd', '00000000-0000-0000-0000-00000000420b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000420a'::uuid, '00000000-0000-0000-0000-0000000042ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a0', '00000000-0000-0000-0000-0000000042ad', null),
  ('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042a1', '00000000-0000-0000-0000-0000000042ae', 35),
  ('00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042b0', '00000000-0000-0000-0000-0000000042bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000042e1', '00000000-0000-0000-0000-00000000420a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000042e3', '00000000-0000-0000-0000-00000000420b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000042f1', '00000000-0000-0000-0000-00000000420a', '+15551115555', 'Carla', '1 Main St', 4),
  ('00000000-0000-0000-0000-0000000042f3', '00000000-0000-0000-0000-00000000420b', '+15553337777', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000042' || n)::uuid, '00000000-0000-0000-0000-00000000420a',
         '00000000-0000-0000-0000-0000000042f1', '00000000-0000-0000-0000-0000000042e1', '1 Main St',
         '00000000-0000-0000-0000-0000000042a0'
    from unnest(array['c1', 'c2', 'c3', 'c4']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000042c0', '00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042f3',
   '00000000-0000-0000-0000-0000000042e3', '9 Elm St', '00000000-0000-0000-0000-0000000042b0');

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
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

-- True when the statement fails with that SQLSTATE.
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

create function pg_temp.job(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000042' || n)::uuid
$$;

create function pg_temp.key_pro() returns uuid language sql as $$
  select '00000000-0000-0000-0000-00000000420a'::uuid
$$;

create function pg_temp.peek(n text) returns jsonb language sql as $$
  select jobs.correction_peek(pg_temp.key_pro(), pg_temp.job(n))
$$;

-- The database owner walks a job along legal moves.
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

-- What a peek could change: the jobs, ledger entries and audit rows, as the database owner.
create function pg_temp.footprint() returns text language sql security definer as $$
  select format('%s %s %s',
    (select md5(string_agg(j::text, ',' order by j.id)) from jobs.jobs j),
    (select count(*) from ledger.entries), (select count(*) from audit.log))
$$;

-- c1 Ann: $420 cash to Ann, $60 parts of the business and $10 of hers, 35%. c2 arrived, c3
-- canceled, c4 done then deleted. Bob's c0 is done.
select pg_temp.walk(n, '00000000-0000-0000-0000-0000000042a1', array['accepted', 'on_the_way', 'arrived'])
  from unnest(array['c1', 'c2', 'c3', 'c4']) n;
update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000042b0' where id = pg_temp.job('c0');
update jobs.jobs set status = 'accepted' where id = pg_temp.job('c0');
update jobs.jobs set status = 'on_the_way' where id = pg_temp.job('c0');
update jobs.jobs set status = 'arrived' where id = pg_temp.job('c0');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c1'), 'done', jsonb_build_object(
  'amount_cents', 42000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[{"name": "Valve", "quantity": 1, "cost_cents": 6000, "paid_by": "business"},
             {"name": "Tape", "quantity": 1, "cost_cents": 1000, "paid_by": "tech"}]'::jsonb,
  'tech_share_cents', 13250, 'business_share_cents', 28750, 'balance_change_cents', -28750), null);
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c3'), 'customer_canceled', null, 'No one home');
select jobs.close_job(pg_temp.key_pro(), pg_temp.job('c4'), 'done', jsonb_build_object(
  'amount_cents', 1000, 'payment_method', 'card', 'paid_to', 'business', 'tech_percent', 35,
  'parts', '[]'::jsonb, 'tech_share_cents', 350, 'business_share_cents', 650,
  'balance_change_cents', 350), null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000042b0');
select jobs.close_job('00000000-0000-0000-0000-00000000420b', pg_temp.job('c0'), 'done', jsonb_build_object(
  'amount_cents', 8000, 'payment_method', 'cash', 'paid_to', 'tech', 'tech_percent', 35,
  'parts', '[]'::jsonb, 'tech_share_cents', 2800, 'business_share_cents', 5200,
  'balance_change_cents', -5200), null);
select pg_temp.as_owner();
update jobs.jobs set deleted_at = now() where id = pg_temp.job('c4');

-- The owner peeks

select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
select is(
  pg_temp.peek('c1'),
  jsonb_build_object('outcome', 'ready', 'amount_cents', 42000, 'tech_share_cents', 13250,
    'business_share_cents', 28750, 'tech_percent', 35, 'paid_to', 'tech',
    'tax_basis_points', null, 'tax_cents', 0, 'tech_shares_tax', false,
    'parts', '[{"cost_cents": 6000, "paid_by": "business"}, {"cost_cents": 1000, "paid_by": "tech"}]'::jsonb),
  'Given the owner and a done job with parts, when jobs.correction_peek is read, then it answers the saved amount, shares, percent, payer and part lines'
);

select is(
  array[pg_temp.peek('c2') ->> 'outcome', pg_temp.peek('c3') ->> 'outcome',
        pg_temp.peek('c4') ->> 'outcome', pg_temp.peek('c0') ->> 'outcome'],
  array['illegal', 'illegal', 'not_found', 'not_found'],
  'Given a job not done (arrived or canceled), when it is peeked, then the answer is illegal; a deleted job or a job of another business is not found'
);

select ok(
  pg_temp.fails_with($$select jobs.correction_peek('00000000-0000-0000-0000-00000000420b', '00000000-0000-0000-0000-0000000042c0')$$, '42501'),
  'Given the owner of business A, when they peek a job of business B in business B, then the database refuses (42501)'
);

-- Who may peek

select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a1');
select ok(
  pg_temp.fails_with($$select jobs.correction_peek('00000000-0000-0000-0000-00000000420a', '00000000-0000-0000-0000-0000000042c1')$$, '42501'),
  'Given a caller without job.change_amount_after_close (a tech), when they peek, then the database refuses (42501)'
);

-- No writes, no lock

select pg_temp.as_owner();
create temp table before_peek as select pg_temp.footprint() as print;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000042a0');
select pg_temp.peek('c1');
select pg_temp.as_owner();
select is(
  pg_temp.footprint(), (select print from before_peek),
  'Given a peek, when it runs, then no job, ledger entry or audit row changes'
);

select ok(
  (select p.provolatile = 's' and p.prosecdef from pg_proc p
    where p.oid = 'jobs.correction_peek(uuid,uuid)'::regprocedure),
  'Given the peek, when its definition is read, then it is stable (it takes no row lock) and runs as its definer'
);

select is(
  (select array_agg(r order by r) from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'jobs.correction_peek(uuid,uuid)'::regprocedure, 'EXECUTE')),
  array['jovi_api'],
  'Given the new function, when its grants are checked, then only the API role runs it'
);

select ok(
  not exists (select 1 from pg_proc p where p.oid = 'jobs.correction_peek(uuid,uuid)'::regprocedure
               and pg_get_functiondef(p.oid) ilike '%for update%'),
  'Given the peek, when its body is read, then it locks no row (a preview never queues behind a correction or a settle-up)'
);

select * from finish();
rollback;
