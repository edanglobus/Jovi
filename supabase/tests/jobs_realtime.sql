-- B122 acceptance: the web dashboard follows jobs.jobs through Supabase Realtime.
-- Spec: agent-os/specs/2026-12-14-2359-web-live-board (Database, Permissions)
-- Realtime sends a row only when the subscriber may select it, so the reads below as
-- `authenticated` are the rows Realtime may send each person.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- Olive owns Key Pro (A), Ann is its tech. Bob owns Bob Locks (B).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000001220a0', '+15550122010', now()),
  ('00000000-0000-0000-0000-0000001220a1', '+15550122011', now()),
  ('00000000-0000-0000-0000-0000001220b0', '+15550122020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000001220a0', '+15550122010', 'Olive'),
  ('00000000-0000-0000-0000-0000001220a1', '+15550122011', 'Ann'),
  ('00000000-0000-0000-0000-0000001220b0', '+15550122020', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000012200a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000012200b', 'Bob Locks', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000001220ad', '00000000-0000-0000-0000-00000012200a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000001220ae', '00000000-0000-0000-0000-00000012200a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000001220bd', '00000000-0000-0000-0000-00000012200b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000012200a'::uuid, '00000000-0000-0000-0000-0000001220ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000012200b', '00000000-0000-0000-0000-0000001220bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220a0', '00000000-0000-0000-0000-0000001220ad', true),
  ('00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220a1', '00000000-0000-0000-0000-0000001220ae', true),
  ('00000000-0000-0000-0000-00000012200b', '00000000-0000-0000-0000-0000001220b0', '00000000-0000-0000-0000-0000001220bd', true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  ('00000000-0000-0000-0000-0000001220e1', '00000000-0000-0000-0000-00000012200a', 'car_lockout', 'Car lockout', 'car', 30),
  ('00000000-0000-0000-0000-0000001220e3', '00000000-0000-0000-0000-00000012200b', 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name) values
  ('00000000-0000-0000-0000-0000001220f1', '00000000-0000-0000-0000-00000012200a', '+15551224444', 'Carla'),
  ('00000000-0000-0000-0000-0000001220f3', '00000000-0000-0000-0000-00000012200b', '+15551226666', null);

-- Key Pro: d1 new, d2 given to Ann. Bob Locks: db new.
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000001220d1', '00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220f1',
   '00000000-0000-0000-0000-0000001220e1', '1 Main St', '00000000-0000-0000-0000-0000001220a0'),
  ('00000000-0000-0000-0000-0000001220d2', '00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220f1',
   '00000000-0000-0000-0000-0000001220e1', '2 Main St', '00000000-0000-0000-0000-0000001220a0'),
  ('00000000-0000-0000-0000-0000001220db', '00000000-0000-0000-0000-00000012200b', '00000000-0000-0000-0000-0000001220f3',
   '00000000-0000-0000-0000-0000001220e3', '9 Elm St', '00000000-0000-0000-0000-0000001220b0');
update jobs.jobs set status = 'accepted', tech_id = '00000000-0000-0000-0000-0000001220a1'
 where id = '00000000-0000-0000-0000-0000001220d2';

-- Database

select is(
  (select count(*)::int from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'jobs' and tablename = 'jobs'),
  1,
  'Given the migrations ran, when the supabase_realtime publication is read, then it holds jobs.jobs exactly once'
);

select is(
  (select relreplident from pg_class where oid = 'jobs.jobs'::regclass),
  'd'::"char",
  'Given the migrations ran, when jobs.jobs is read, then its replica identity is still default'
);

-- Permissions

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001220a0"}', true);
set local role authenticated;
select is(
  (select array_agg(id::text order by id) from jobs.jobs),
  array['00000000-0000-0000-0000-0000001220d1', '00000000-0000-0000-0000-0000001220d2'],
  'Given owner A, when they read jobs.jobs as authenticated, then they see business A''s jobs and none of business B''s (the rows Realtime may send them)'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001220a1"}', true);
set local role authenticated;
select is(
  (select array_agg(id::text order by id) from jobs.jobs),
  array['00000000-0000-0000-0000-0000001220d2'],
  'Given a tech of A without job.view_all, when they read jobs.jobs, then they see only jobs given to them'
);
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok(
  'select count(*) from jobs.jobs',
  '42501',
  null,
  'Given anon, when it reads jobs.jobs, then it is refused'
);
reset role;

select * from finish();
rollback;
