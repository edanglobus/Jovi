-- B187 acceptance: the owner's tech share preview reads an open job's percents, price and parts,
-- and writes nothing. Spec: agent-os/specs/2026-12-19-0335-job-percent-screens
-- The API calls these functions as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech; Dee dispatches
-- (sees every job, does not manage the team). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000187a0', '+15550187210', now()),
  ('00000000-0000-0000-0000-0000000187a1', '+15550187211', now()),
  ('00000000-0000-0000-0000-0000000187a2', '+15550187212', now()),
  ('00000000-0000-0000-0000-0000000187b0', '+15550187220', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000187a0', '+15550187210', 'Olive'),
  ('00000000-0000-0000-0000-0000000187a1', '+15550187211', 'Ann'),
  ('00000000-0000-0000-0000-0000000187a2', '+15550187212', 'Dee'),
  ('00000000-0000-0000-0000-0000000187b0', '+15550187220', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000001870a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000001870b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000187ad', '00000000-0000-0000-0000-00000001870a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000187ae', '00000000-0000-0000-0000-00000001870a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000187af', '00000000-0000-0000-0000-00000001870a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000000187bd', '00000000-0000-0000-0000-00000001870b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000001870a'::uuid, '00000000-0000-0000-0000-0000000187ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001870b', '00000000-0000-0000-0000-0000000187bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000001870a', '00000000-0000-0000-0000-0000000187ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000001870a', '00000000-0000-0000-0000-0000000187af', k
    from unnest(array['job.view_all', 'customer.view']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000001870a', '00000000-0000-0000-0000-0000000187a0', '00000000-0000-0000-0000-0000000187ad', null),
  ('00000000-0000-0000-0000-00000001870a', '00000000-0000-0000-0000-0000000187a1', '00000000-0000-0000-0000-0000000187ae', 35),
  ('00000000-0000-0000-0000-00000001870a', '00000000-0000-0000-0000-0000000187a2', '00000000-0000-0000-0000-0000000187af', null),
  ('00000000-0000-0000-0000-00000001870b', '00000000-0000-0000-0000-0000000187b0', '00000000-0000-0000-0000-0000000187bd', null);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000187e1', '00000000-0000-0000-0000-00000001870a', 'rekey', 'Rekey', 'key', 60),
  ('00000000-0000-0000-0000-0000000187e3', '00000000-0000-0000-0000-00000001870b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000187f1', '00000000-0000-0000-0000-00000001870a', '+15551115555', 'Carla', '1 Main St', 4),
  ('00000000-0000-0000-0000-0000000187f3', '00000000-0000-0000-0000-00000001870b', '+15553337777', null, null, 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
  select ('00000000-0000-0000-0000-0000000187' || n)::uuid, '00000000-0000-0000-0000-00000001870a',
         '00000000-0000-0000-0000-0000000187f1', '00000000-0000-0000-0000-0000000187e1', '1 Main St',
         '00000000-0000-0000-0000-0000000187a0'
    from unnest(array['c1', 'c2', 'c3', 'c4', 'c5']) n;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000000187c0', '00000000-0000-0000-0000-00000001870b', '00000000-0000-0000-0000-0000000187f3',
   '00000000-0000-0000-0000-0000000187e3', '9 Elm St', '00000000-0000-0000-0000-0000000187b0');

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
  select ('00000000-0000-0000-0000-0000000187' || n)::uuid
$$;

create function pg_temp.key_pro() returns uuid language sql as $$
  select '00000000-0000-0000-0000-00000001870a'::uuid
$$;

create function pg_temp.peek(n text) returns jsonb language sql as $$
  select jobs.job_percent_peek(pg_temp.key_pro(), pg_temp.job(n))
$$;

-- What a peek could change: the jobs, ledger entries and audit rows, as the database owner.
create function pg_temp.footprint() returns text language sql security definer as $$
  select format('%s %s %s',
    (select md5(string_agg(j::text, ',' order by j.id)) from jobs.jobs j),
    (select count(*) from ledger.entries), (select count(*) from audit.log))
$$;

-- c1 Ann (35% of her own), $180 quoted, 40% for this job, $20 of parts saved. c2 Ann accepted,
-- no price, no job percent. c3 canceled, c4 deleted, c5 new with no tech. Bob's c0 is new.
update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000187a1', status = 'accepted',
       quoted_price_cents = 18000, job_percent = 40 where id = pg_temp.job('c1');
insert into jobs.job_parts (business_id, job_id, line, name, quantity, cost_cents, paid_by) values
  (pg_temp.key_pro(), pg_temp.job('c1'), 1, 'Valve', 1, 1500, 'business'),
  (pg_temp.key_pro(), pg_temp.job('c1'), 2, 'Tape', 1, 500, 'tech');
update jobs.jobs set tech_id = '00000000-0000-0000-0000-0000000187a1', status = 'accepted'
 where id = pg_temp.job('c2');
update jobs.jobs set status = 'canceled' where id = pg_temp.job('c3');
update jobs.jobs set deleted_at = now() where id = pg_temp.job('c4');

-- The owner peeks

select pg_temp.as_caller('00000000-0000-0000-0000-0000000187a0');
select is(
  pg_temp.peek('c1'),
  jsonb_build_object('outcome', 'ready', 'job_percent', 40, 'tech_percent', 35,
    'business_percent', 40, 'tech_name', 'Ann', 'quoted_price_cents', 18000, 'parts_cents', 2000, 'tech_owns', false,
    'job_type_percent', null, 'tax_basis_points', null, 'tech_shares_tax', false),
  'Given an open job at 40% with a quoted price and parts, when jobs.job_percent_peek is read, then it answers the job, tech and business percents, the tech name, the price and the parts'
);

select is(
  pg_temp.peek('c2') - 'outcome',
  jsonb_build_object('job_percent', null, 'tech_percent', 35, 'business_percent', 40,
    'tech_name', 'Ann', 'quoted_price_cents', null, 'parts_cents', 0, 'tech_owns', false,
    'job_type_percent', null, 'tax_basis_points', null, 'tech_shares_tax', false),
  'Given an open job with no percent, price or parts, when it is peeked, then they read null and 0'
);

select is(
  pg_temp.peek('c5') - 'outcome',
  jsonb_build_object('job_percent', null, 'tech_percent', null, 'business_percent', 40,
    'tech_name', null, 'quoted_price_cents', null, 'parts_cents', 0, 'tech_owns', false,
    'job_type_percent', null, 'tax_basis_points', null, 'tech_shares_tax', false),
  'Given a job with no tech, when it is peeked, then the tech percent and name are null and the business default is read'
);

select is(
  array[pg_temp.peek('c3') ->> 'outcome', pg_temp.peek('c4') ->> 'outcome',
        jobs.job_percent_peek(pg_temp.key_pro(), pg_temp.job('c0')) ->> 'outcome'],
  array['illegal', 'not_found', 'not_found'],
  'Given a canceled job, when it is peeked, then the answer is illegal; a deleted job or a job of another business is not found'
);

select ok(
  pg_temp.fails_with($$select jobs.job_percent_peek('00000000-0000-0000-0000-00000001870b', '00000000-0000-0000-0000-0000000187c0')$$, '42501'),
  'Given the owner of business A, when they peek a job of business B in business B, then the database refuses (42501)'
);

-- Who may peek

select pg_temp.as_caller('00000000-0000-0000-0000-0000000187a1');
select ok(
  pg_temp.fails_with($$select jobs.job_percent_peek('00000000-0000-0000-0000-00000001870a', '00000000-0000-0000-0000-0000000187c1')$$, '42501'),
  'Given a tech of the business (no team.manage), when they peek, then the database refuses (42501)'
);

-- The job detail shows the price and the job percent

select pg_temp.as_caller('00000000-0000-0000-0000-0000000187a0');
select is(
  array[jobs.job_detail(pg_temp.key_pro(), pg_temp.job('c1')) #>> '{job,quoted_price_cents}',
        jobs.job_detail(pg_temp.key_pro(), pg_temp.job('c1')) #>> '{job,job_percent}',
        jobs.job_detail(pg_temp.key_pro(), pg_temp.job('c2')) #>> '{job,job_percent}'],
  array['18000', '40', null],
  'Given an open job with a quoted price of $180 and a job percent of 40, when the owner reads its detail, then it shows quoted_price_cents 18000 and job_percent 40; a job with none shows null'
);

select pg_temp.as_caller('00000000-0000-0000-0000-0000000187a2');
select is(
  array[jobs.job_detail(pg_temp.key_pro(), pg_temp.job('c1')) #>> '{job,quoted_price_cents}',
        jobs.job_detail(pg_temp.key_pro(), pg_temp.job('c1')) #>> '{job,job_percent}'],
  array['18000', null],
  'Given someone who sees every job but does not manage the team, when they read a job at 40% in its detail, then job_percent is null (split percents are owner-only, product-spec 8.6)'
);

-- No writes, no lock, only the API

select pg_temp.as_owner();
create temp table before_peek as select pg_temp.footprint() as print;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000187a0');
select pg_temp.peek('c1');
select pg_temp.as_owner();
select is(
  pg_temp.footprint(), (select print from before_peek),
  'Given the preview, when it is asked, then nothing is written (no job, ledger entry or audit row changes)'
);

select ok(
  (select p.provolatile = 's' and p.prosecdef from pg_proc p
    where p.oid = 'jobs.job_percent_peek(uuid,uuid)'::regprocedure),
  'Given the peek, when its definition is read, then it is stable (it takes no row lock) and runs as its definer'
);

select is(
  (select array_agg(r order by r) from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, 'jobs.job_percent_peek(uuid,uuid)'::regprocedure, 'EXECUTE')),
  array['jovi_api'],
  'Given the new function, when its grants are checked, then only the API role runs it'
);

select * from finish();
rollback;
