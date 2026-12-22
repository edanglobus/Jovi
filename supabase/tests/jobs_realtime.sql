-- B122 acceptance: the web dashboard follows jobs.board_changes through Supabase Realtime.
-- Spec: agent-os/specs/2026-12-14-2359-web-live-board (Database, Permissions)
-- Realtime sends a row only when the subscriber may select it, so the reads below as
-- `authenticated` are the rows Realtime may send each person.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
-- Signals run at commit (B420); this test is one transaction, so they run at once here.
set constraints all immediate;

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
    where pubname = 'supabase_realtime' and schemaname = 'jobs' and tablename = 'board_changes'),
  1,
  'Given the migrations ran, when the supabase_realtime publication is read, then it holds jobs.board_changes exactly once'
);

select is(
  (select count(*)::int from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'jobs' and tablename = 'jobs'),
  0,
  'Given the migrations ran, when the supabase_realtime publication is read, then jobs.jobs is not in it'
);

select is(
  (select array_agg(attname::text order by attnum) from pg_attribute
    where attrelid = 'jobs.board_changes'::regclass and attnum > 0 and not attisdropped),
  array['business_id', 'changed_at'],
  'Given jobs.board_changes, when its columns are read, then it has business_id and changed_at only'
);

-- Permissions (the fixture jobs above already gave A and B a row)

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001220a0"}', true);
set local role authenticated;
select is(
  (select array_agg(business_id::text) from jobs.board_changes),
  array['00000000-0000-0000-0000-00000012200a'::text],
  'Given owner A, when they read jobs.board_changes, then they see only business A''s row'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001220b0"}', true);
set local role authenticated;
select is(
  (select array_agg(business_id::text) from jobs.board_changes),
  array['00000000-0000-0000-0000-00000012200b'::text],
  'Given owner B, when they read jobs.board_changes, then they see only business B''s row'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001220a1"}', true);
set local role authenticated;
select is(
  (select count(*)::int from jobs.board_changes),
  0,
  'Given a tech of A without job.view_all, when they read jobs.board_changes, then they see no rows'
);
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok(
  'select count(*) from jobs.board_changes',
  '42501',
  null,
  'Given anon, when it reads jobs.board_changes, then it is refused'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001220a0"}', true);
set local role authenticated;
select throws_ok(
  $$insert into jobs.board_changes (business_id) values ('00000000-0000-0000-0000-00000012200a')$$,
  '42501',
  null,
  'Given owner A, when they insert into jobs.board_changes, then it is refused'
);
select throws_ok(
  'update jobs.board_changes set changed_at = now()',
  '42501',
  null,
  'Given owner A, when they update jobs.board_changes, then it is refused'
);
select throws_ok(
  'delete from jobs.board_changes',
  '42501',
  null,
  'Given owner A, when they delete from jobs.board_changes, then it is refused'
);
reset role;

-- Trigger: clear the signals, write one job of A, and only A's row comes back.

delete from jobs.board_changes;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000001220d3', '00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220f1',
   '00000000-0000-0000-0000-0000001220e1', '3 Main St', '00000000-0000-0000-0000-0000001220a0');
select is(
  (select array_agg(business_id::text) from jobs.board_changes),
  array['00000000-0000-0000-0000-00000012200a'::text],
  'Given a job of A is created, when jobs.board_changes is read, then A''s row is there and B''s is not'
);

delete from jobs.board_changes;
update jobs.jobs set notes = 'Gate code at door' where id = '00000000-0000-0000-0000-0000001220d1';
select is(
  (select array_agg(business_id::text) from jobs.board_changes),
  array['00000000-0000-0000-0000-00000012200a'::text],
  'Given a job of A changes, when jobs.board_changes is read, then A''s row is there'
);

delete from jobs.board_changes;
update jobs.jobs set deleted_at = now() where id = '00000000-0000-0000-0000-0000001220d1';
select is(
  (select array_agg(business_id::text) from jobs.board_changes),
  array['00000000-0000-0000-0000-00000012200a'::text],
  'Given a job of A is soft deleted, when jobs.board_changes is read, then A''s row is there'
);

-- A hard delete (only a scheduled job does it, as service_role) still bumps the row. Setup: d4
-- gets no job_events row (append-only, it would block the delete); rolled back with the test.
alter table jobs.jobs disable trigger record_status_change;
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  ('00000000-0000-0000-0000-0000001220d4', '00000000-0000-0000-0000-00000012200a', '00000000-0000-0000-0000-0000001220f1',
   '00000000-0000-0000-0000-0000001220e1', '4 Main St', '00000000-0000-0000-0000-0000001220a0');
alter table jobs.jobs enable trigger record_status_change;
delete from jobs.board_changes;
set local role service_role;
delete from jobs.jobs where id = '00000000-0000-0000-0000-0000001220d4';
reset role;
select is(
  (select array_agg(business_id::text) from jobs.board_changes),
  array['00000000-0000-0000-0000-00000012200a'::text],
  'Given a job of A is hard deleted by service_role, when jobs.board_changes is read, then A''s row is there'
);

-- Only the trigger writes the signal: no one may call its function.
select ok(
  not has_function_privilege('authenticated', 'jobs.signal_board_change()', 'execute'),
  'Given authenticated, when it asks to execute jobs.signal_board_change(), then it may not'
);
select ok(
  not has_function_privilege('anon', 'jobs.signal_board_change()', 'execute'),
  'Given anon, when it asks to execute jobs.signal_board_change(), then it may not'
);

select * from finish();
rollback;
