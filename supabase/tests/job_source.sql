-- B1050 acceptance: a job's source, while closing it and after. Spec: agent-os/specs/2027-01-02-1030-source-after-close
-- The API calls this function as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann, Dan and Eve (left) are
-- its techs. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000031a0', '+15550003110', now()),
  ('00000000-0000-0000-0000-0000000031a1', '+15550003111', now()),
  ('00000000-0000-0000-0000-0000000031a3', '+15550003113', now()),
  ('00000000-0000-0000-0000-0000000031a4', '+15550003114', now()),
  ('00000000-0000-0000-0000-0000000031b0', '+15550003120', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000031a0', '+15550003110', 'Olive'),
  ('00000000-0000-0000-0000-0000000031a1', '+15550003111', 'Ann'),
  ('00000000-0000-0000-0000-0000000031a3', '+15550003113', 'Dan'),
  ('00000000-0000-0000-0000-0000000031a4', '+15550003114', 'Eve'),
  ('00000000-0000-0000-0000-0000000031b0', '+15550003120', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000000310a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000000310b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000031ad', '00000000-0000-0000-0000-00000000310a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000031ae', '00000000-0000-0000-0000-00000000310a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000000031bd', '00000000-0000-0000-0000-00000000310b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000000310a'::uuid, '00000000-0000-0000-0000-0000000031ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a0', '00000000-0000-0000-0000-0000000031ad', true),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a1', '00000000-0000-0000-0000-0000000031ae', true),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a3', '00000000-0000-0000-0000-0000000031ae', true),
  ('00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031a4', '00000000-0000-0000-0000-0000000031ae', false),
  ('00000000-0000-0000-0000-00000000310b', '00000000-0000-0000-0000-0000000031b0', '00000000-0000-0000-0000-0000000031bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000000031e1', '00000000-0000-0000-0000-00000000310a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000000031e3', '00000000-0000-0000-0000-00000000310b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  ('00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-00000000310a', '+15551113333', 'Carla', '1 Main St', 6),
  ('00000000-0000-0000-0000-0000000031f2', '00000000-0000-0000-0000-00000000310a', '+15551114444', 'Dora', '2 Main St', 1);
-- d1 Dan's, for Dora; d2 Eve's; d3 the owner's own; d4 Dan's open one; d5 canceled; d6 a copy.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents) values
  ('00000000-0000-0000-0000-0000000031d1', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f2', '00000000-0000-0000-0000-0000000031e1', '2 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a3', now(), '00000000-0000-0000-0000-0000000031a3', 10000, 'cash', 'tech', 40, 4000, 6000),
  ('00000000-0000-0000-0000-0000000031d2', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a4', now(), '00000000-0000-0000-0000-0000000031a4', 10000, 'cash', 'tech', 40, 4000, 6000),
  ('00000000-0000-0000-0000-0000000031d3', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a0', now(), '00000000-0000-0000-0000-0000000031a0', 10000, 'cash', 'tech', 40, 4000, 6000);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id) values
  ('00000000-0000-0000-0000-0000000031d4', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'accepted', '00000000-0000-0000-0000-0000000031a3');
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at, closed_by, cancel_reason) values
  ('00000000-0000-0000-0000-0000000031d5', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'canceled', '00000000-0000-0000-0000-0000000031a3', now(), '00000000-0000-0000-0000-0000000031a3', 'Changed their mind');
-- Only a real pass makes a copy (`jobs.guard_copy`), and closes it.
set local session_replication_role = replica;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by, status, tech_id, closed_at,
                       closed_by, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
                       business_share_cents, is_copy, number, duration_minutes) values
  ('00000000-0000-0000-0000-0000000031d6', '00000000-0000-0000-0000-00000000310a', '00000000-0000-0000-0000-0000000031f1', '00000000-0000-0000-0000-0000000031e1', '1 Main St', '00000000-0000-0000-0000-0000000031a0', 'done', '00000000-0000-0000-0000-0000000031a3', now(), '00000000-0000-0000-0000-0000000031a3', 10000, 'cash', 'tech', 40, 4000, 6000, true, 1999, 30);
set local session_replication_role = origin;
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

create function pg_temp.d(n integer) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000031d' || d.n)::uuid
$$;
create function pg_temp.source(job uuid, source text) returns text language sql as $$
  select jobs.set_lead_source('00000000-0000-0000-0000-00000000310a', source.job, source.source)
$$;
-- Everything of a job but its source and when it was last saved.
create function pg_temp.rest(job uuid) returns jsonb language sql security definer set search_path = '' as $$
  select to_jsonb(j) - 'lead_source' - 'updated_at' from jobs.jobs j where j.id = rest.job
$$;
create function pg_temp.saved(job uuid) returns text language sql security definer set search_path = '' as $$
  select j.lead_source from jobs.jobs j where j.id = saved.job
$$;
create function pg_temp.writes(job uuid) returns bigint language sql security definer set search_path = '' as $$
  select count(*) from audit.log a where a.table_name = 'jobs.jobs' and a.row_id = writes.job
$$;
create temp table kept as select n, pg_temp.rest(pg_temp.d(n)) as rest from unnest(array[1, 4, 5]) n;
grant select on kept to jovi_api;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is((select array_agg(pg_temp.source(pg_temp.d(n), 'yelp')) from unnest(array[1, 4, 5]) n), array['saved', 'saved', 'saved'],
  'Given a done, an open and a canceled job, when the owner sets the source, then it is saved');
select is((select array_agg(pg_temp.saved(pg_temp.d(n))) from unnest(array[1, 4, 5]) n), array['yelp', 'yelp', 'yelp'],
  'Given those jobs, then each has it');
select ok((select bool_and(k.rest = pg_temp.rest(pg_temp.d(k.n))) from kept k),
  'Given those jobs, then the money, the steps and the rest stay as they were');
select is(pg_temp.source(pg_temp.d(1), null), 'saved', 'Given a source, when null is sent, then it is saved');
select is(pg_temp.saved(pg_temp.d(1)), null, 'Given null was sent, then the job has no source');
select ok(pg_temp.fails_with($$ select pg_temp.source(pg_temp.d(1), 'radio') $$, '23514'),
  'Given a word that is not in the list, then it is refused');
select ok(pg_temp.fails_with($$ select pg_temp.source(pg_temp.d(6), 'yelp') $$, 'JV409'),
  'Given a copy of a passed job, then it is refused: the business that sent it decides');
select is(pg_temp.source('00000000-0000-0000-0000-0000000031ff', 'yelp'), 'not_found', 'Given no such job, then not_found');

create temp table log_before as select pg_temp.writes(pg_temp.d(5)) as n;
select pg_temp.source(pg_temp.d(5), 'yelp');
select is(pg_temp.writes(pg_temp.d(5)), (select n from log_before), 'Given the same source again, then nothing is written');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a3');
select is(array[pg_temp.source(pg_temp.d(1), 'google'), pg_temp.source(pg_temp.d(4), 'google')], array['saved', 'saved'],
  'Given a tech, when they set the source of their own job, just closed or open, then it is saved');
select is(array[pg_temp.source(pg_temp.d(2), 'google'), pg_temp.source(pg_temp.d(3), 'google')], array['not_found', 'not_found'],
  'Given a tech, when they ask for another person''s job, then not_found');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a4');
select is(pg_temp.source(pg_temp.d(2), 'google'), 'not_found', 'Given a tech who left, then not_found, their old job too');
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031b0');
select is(pg_temp.source(pg_temp.d(1), 'google'), 'not_found', 'Given the owner of another business, then not_found');

-- d2 came from a file, d3 is deleted.
reset role;
set local session_replication_role = replica;
insert into jobs.imports (id, business_id, file_name, created_by, jobs, charged_cents, left_out_rows, new_customers, first_day, last_day) values
  ('00000000-0000-0000-0000-0000000031c0', '00000000-0000-0000-0000-00000000310a', 'jobs.csv', '00000000-0000-0000-0000-0000000031a0', 1, 10000, 0, 0, '2026-12-01', '2026-12-01');
update jobs.jobs set import_id = '00000000-0000-0000-0000-0000000031c0', tech_id = null, payment_method = null, paid_to = null, tech_percent = null
 where id = pg_temp.d(2);
update jobs.jobs set deleted_at = now() where id = pg_temp.d(3);
set local session_replication_role = origin;
select pg_temp.as_caller('00000000-0000-0000-0000-0000000031a0');
select is(pg_temp.source(pg_temp.d(2), 'yelp'), 'not_found', 'Given a job from a file, then not_found: it stays as its file says');
select is(pg_temp.source(pg_temp.d(3), 'yelp'), 'not_found', 'Given a deleted job, then not_found');

select * from finish();
rollback;
