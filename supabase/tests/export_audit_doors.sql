-- B268 acceptance: the jobs export and the compare export keep their audit rows through their own
-- doors, audit.record_jobs_export(business, jobs) and audit.record_compare_export(business, jobs),
-- called by the API before the file is built. Spec: agent-os/specs/2026-12-19-0230-export-audit-doors
-- The count's value is masked to "changed" like every export door (audit.mask: no audit.columns
-- row can name it, as audit.record_tech_pay_export). Doors the builder must match:
--   ok:  one audit.log row: action export.run, table jobs.jobs (jobs door) or
--        analytics.monthly_stats (compare door), actor auth.uid(), after only {"jobs": n}
--        (ADR 0011); returns its id
--   no caller or not a member (live): 42501. Jobs door right, live: export.run, or no
--   job.view_all (tech: own only). Compare door right, live: export.run and job.view_all and
--   analytics.view_all. Else 42501 (API: 403)
--   jobs null or below 0: 22023
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

select has_function('audit', 'record_jobs_export', array['uuid', 'integer'],
  'audit.record_jobs_export(business, jobs) exists');
select has_function('audit', 'record_compare_export', array['uuid', 'integer'],
  'audit.record_compare_export(business, jobs) exists');

-- Olive owns Key Pro; Ann is its tech; Dina dispatches (job.view_all, no export.run). Each of
-- Nora, Jill and Ella misses one of the compare's three rights. Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002680a0', '+15550026810', now()),
  ('00000000-0000-0000-0000-0000002680a1', '+15550026811', now()),
  ('00000000-0000-0000-0000-0000002680a2', '+15550026812', now()),
  ('00000000-0000-0000-0000-0000002680a5', '+15550026815', now()),
  ('00000000-0000-0000-0000-0000002680a6', '+15550026816', now()),
  ('00000000-0000-0000-0000-0000002680a7', '+15550026817', now()),
  ('00000000-0000-0000-0000-0000002680b0', '+15550026820', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002680a0', '+15550026810', 'Olive'),
  ('00000000-0000-0000-0000-0000002680a1', '+15550026811', 'Ann'),
  ('00000000-0000-0000-0000-0000002680a2', '+15550026812', 'Dina'),
  ('00000000-0000-0000-0000-0000002680a5', '+15550026815', 'Nora'),
  ('00000000-0000-0000-0000-0000002680a6', '+15550026816', 'Jill'),
  ('00000000-0000-0000-0000-0000002680a7', '+15550026817', 'Ella'),
  ('00000000-0000-0000-0000-0000002680b0', '+15550026820', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000026800a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000026800b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002680d0', '00000000-0000-0000-0000-00000026800a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002680d1', '00000000-0000-0000-0000-00000026800a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002680d2', '00000000-0000-0000-0000-00000026800a', 'dispatcher', 'Dispatcher'),
  ('00000000-0000-0000-0000-0000002680d5', '00000000-0000-0000-0000-00000026800a', 'no_export', 'No export'),
  ('00000000-0000-0000-0000-0000002680d6', '00000000-0000-0000-0000-00000026800a', 'no_jobs', 'No jobs'),
  ('00000000-0000-0000-0000-0000002680d7', '00000000-0000-0000-0000-00000026800a', 'no_analytics', 'No analytics'),
  ('00000000-0000-0000-0000-0000002680db', '00000000-0000-0000-0000-00000026800b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.key = 'owner' and r.business_id::text like '00000000-0000-0000-0000-0000002680%'
  union all
  select '00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680d1', k
    from unnest(array['job.accept', 'job.update_status', 'job.close', 'balance.view_own']) k
  union all
  select '00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680d2', k
    from unnest(array['job.view_all', 'job.create']) k
  union all
  select '00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680d5', k
    from unnest(array['job.view_all', 'analytics.view_all']) k
  union all
  select '00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680d6', k
    from unnest(array['export.run', 'analytics.view_all']) k
  union all
  select '00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680d7', k
    from unnest(array['export.run', 'job.view_all']) k;
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680a0', '00000000-0000-0000-0000-0000002680d0'),
  ('00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680a1', '00000000-0000-0000-0000-0000002680d1'),
  ('00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680a2', '00000000-0000-0000-0000-0000002680d2'),
  ('00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680a5', '00000000-0000-0000-0000-0000002680d5'),
  ('00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680a6', '00000000-0000-0000-0000-0000002680d6'),
  ('00000000-0000-0000-0000-00000026800a', '00000000-0000-0000-0000-0000002680a7', '00000000-0000-0000-0000-0000002680d7'),
  ('00000000-0000-0000-0000-00000026800b', '00000000-0000-0000-0000-0000002680b0', '00000000-0000-0000-0000-0000002680db');

create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002680' || n)::uuid
$$;

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- plpgsql and execute, so the file loads before the doors exist (red step).
create function pg_temp.fails_with(statement text, state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  return sqlstate = state;
end
$$;

create function pg_temp.runs(statement text) returns boolean language plpgsql as $$
begin
  execute statement;
  return true;
exception when others then
  return false;
end
$$;

-- kind: 'jobs' or 'compare'.
create function pg_temp.door(kind text, business text, jobs integer) returns text
language sql as $$
  select format('select audit.record_%s_export(%L, %s)', door.kind, pg_temp.id(door.business),
                coalesce(door.jobs::text, 'null'))
$$;

-- Export audit rows on one table by one actor, read as the database owner.
create function pg_temp.rows(table_name text, actor text) returns bigint
language sql security definer as $$
  select count(*) from audit.log l
   where l.action = 'export.run' and l.table_name = rows.table_name
     and l.actor_user_id = pg_temp.id(rows.actor)
$$;

-- Jobs door.
select pg_temp.as_caller('a0');
select lives_ok(pg_temp.door('jobs', '0a', 3),
  'Given an owner with export.run, when the jobs door is called with 3 jobs, then it is kept');
reset role;
select results_eq(
  $$ select business_id, actor_user_id, action, table_name, array(select jsonb_object_keys(after)),
            after
       from audit.log where action = 'export.run' and table_name = 'jobs.jobs'
        and actor_user_id = '00000000-0000-0000-0000-0000002680a0' $$,
  $$ values ('00000000-0000-0000-0000-00000026800a'::uuid, '00000000-0000-0000-0000-0000002680a0'::uuid,
             'export.run', 'jobs.jobs', array['jobs'], '{"jobs": "changed"}'::jsonb) $$,
  'Given an owner with export.run, when the jobs door is called with 3 jobs, then one audit row is written: action export.run, table jobs.jobs, actor the caller, after holds only jobs');

select pg_temp.as_caller('a1');
select ok(pg_temp.runs(pg_temp.door('jobs', '0a', 2)) and pg_temp.rows('jobs.jobs', 'a1') = 1,
  'Given a tech without export.run and without job.view_all, when the jobs door is called, then the row is written');

select pg_temp.as_caller('a2');
select ok(pg_temp.fails_with(pg_temp.door('jobs', '0a', 2), '42501') and pg_temp.rows('jobs.jobs', 'a2') = 0,
  'Given a person with job.view_all but no export.run (checked live), when the jobs door is called, then 42501 and no row');

select pg_temp.as_caller('b0');
select ok(pg_temp.fails_with(pg_temp.door('jobs', '0a', 2), '42501') and pg_temp.rows('jobs.jobs', 'b0') = 0,
  'Given a caller not in the business, when the jobs door is called, then 42501 and no row');

reset role;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role jovi_api;
select ok(pg_temp.fails_with(pg_temp.door('jobs', '0a', 2), '42501'),
  'Given no caller (auth.uid() null), when the jobs door is called, then 42501');

-- Olive's one good row (above) stays the only one.
select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with(pg_temp.door('jobs', '0a', -1), '22023') and pg_temp.rows('jobs.jobs', 'a0') = 1,
  'Given a job count of -1, when the jobs door is called, then 22023 and no row');
select ok(pg_temp.fails_with(pg_temp.door('jobs', '0a', null), '22023') and pg_temp.rows('jobs.jobs', 'a0') = 1,
  'Given a job count of null, when the jobs door is called, then 22023 and no row');

-- Compare door.
select pg_temp.as_caller('a0');
select lives_ok(pg_temp.door('compare', '0a', 5),
  'Given an owner with export.run, job.view_all and analytics.view_all, when the compare door is called with 5 jobs, then it is kept');
reset role;
select results_eq(
  $$ select business_id, actor_user_id, action, table_name, array(select jsonb_object_keys(after)),
            after
       from audit.log where action = 'export.run' and table_name = 'analytics.monthly_stats'
        and actor_user_id = '00000000-0000-0000-0000-0000002680a0' $$,
  $$ values ('00000000-0000-0000-0000-00000026800a'::uuid, '00000000-0000-0000-0000-0000002680a0'::uuid,
             'export.run', 'analytics.monthly_stats', array['jobs'], '{"jobs": "changed"}'::jsonb) $$,
  'Given an owner with export.run, job.view_all and analytics.view_all, when the compare door is called with 5 jobs, then one audit row is written: action export.run, table analytics.monthly_stats, actor the caller, after holds only jobs');

select pg_temp.as_caller('a5');
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', 5), '42501') and pg_temp.rows('analytics.monthly_stats', 'a5') = 0,
  'Given a person missing export.run (checked live), when the compare door is called, then 42501 and no row');
select pg_temp.as_caller('a6');
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', 5), '42501') and pg_temp.rows('analytics.monthly_stats', 'a6') = 0,
  'Given a person missing job.view_all (checked live), when the compare door is called, then 42501 and no row');
select pg_temp.as_caller('a7');
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', 5), '42501') and pg_temp.rows('analytics.monthly_stats', 'a7') = 0,
  'Given a person missing analytics.view_all (checked live), when the compare door is called, then 42501 and no row');

select pg_temp.as_caller('b0');
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', 5), '42501') and pg_temp.rows('analytics.monthly_stats', 'b0') = 0,
  'Given a caller not in the business, when the compare door is called, then 42501 and no row');
reset role;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role jovi_api;
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', 5), '42501'),
  'Given no caller, when the compare door is called, then 42501 and no row');

select pg_temp.as_caller('a0');
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', -1), '22023') and pg_temp.rows('analytics.monthly_stats', 'a0') = 1,
  'Given a job count of -1, when the compare door is called, then 22023 and no row');
select ok(pg_temp.fails_with(pg_temp.door('compare', '0a', null), '22023') and pg_temp.rows('analytics.monthly_stats', 'a0') = 1,
  'Given a job count of null, when the compare door is called, then 22023 and no row');

-- Both doors: jovi_api only, definer with an empty search path (listed in business_isolation.sql).
reset role;
select results_eq(
  $$ select has_function_privilege('jovi_api', p.oid, 'execute'),
            has_function_privilege('authenticated', p.oid, 'execute'),
            has_function_privilege('anon', p.oid, 'execute'),
            has_function_privilege('service_role', p.oid, 'execute'),
            has_function_privilege('public', p.oid, 'execute')
       from pg_proc p where p.oid = to_regprocedure('audit.record_jobs_export(uuid, integer)') $$,
  $$ values (true, false, false, false, false) $$,
  'Given audit.record_jobs_export, when its grants are read, then only jovi_api may execute it');
select results_eq(
  -- proconfig is text[] in the "C" collation: compare inside the query, not row to row.
  $$ select p.prosecdef, p.proconfig = array['search_path=""']
       from pg_proc p where p.oid = to_regprocedure('audit.record_jobs_export(uuid, integer)') $$,
  $$ values (true, true) $$,
  'Given audit.record_jobs_export, when it is read, then it is security definer with search_path = ''''');
select results_eq(
  $$ select has_function_privilege('jovi_api', p.oid, 'execute'),
            has_function_privilege('authenticated', p.oid, 'execute'),
            has_function_privilege('anon', p.oid, 'execute'),
            has_function_privilege('service_role', p.oid, 'execute'),
            has_function_privilege('public', p.oid, 'execute')
       from pg_proc p where p.oid = to_regprocedure('audit.record_compare_export(uuid, integer)') $$,
  $$ values (true, false, false, false, false) $$,
  'Given audit.record_compare_export, when its grants are read, then only jovi_api may execute it');
select results_eq(
  $$ select p.prosecdef, p.proconfig = array['search_path=""']
       from pg_proc p where p.oid = to_regprocedure('audit.record_compare_export(uuid, integer)') $$,
  $$ values (true, true) $$,
  'Given audit.record_compare_export, when it is read, then it is security definer with search_path = ''''');

select * from finish();
rollback;
