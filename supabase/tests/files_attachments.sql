-- B170 acceptance: the four private buckets and the files.attachments table.
-- Spec: agent-os/specs/2026-12-15-1030-storage-base
-- Bucket limits against the shared contract and running the bucket insert again are checked in
-- apps/api/src/modules/files/adapters/http/files.routes.db.test.ts (it reads storageBuckets itself).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000170' || tag)::uuid
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann is its tech with job c01.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550017000', now()),
  (pg_temp.id('a01'), '+15550017001', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550017000', 'Olive'),
  (pg_temp.id('a01'), '+15550017001', 'Ann');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('00a'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('00a'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ae0'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e01'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551117000', 'Carla', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c01'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01') where id = pg_temp.id('c01');
insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                               size_bytes, sha256, uploaded_by, state, finished_at)
  values (pg_temp.id('f02'), pg_temp.id('00a'), pg_temp.id('c01'), 'photo', 'job-media',
          pg_temp.id('00a') || '/' || pg_temp.id('c01') || '/' || pg_temp.id('f02'), 'image/jpeg',
          4000, repeat('a', 64), pg_temp.id('a01'), 'ready', now());

-- Rows a role reads straight from the table; 0 when it may not read it at all.
create function pg_temp.rows_read() returns int language plpgsql as $$
declare
  seen int;
begin
  execute 'select count(*)::int from files.attachments' into seen;
  return seen;
exception when insufficient_privilege then
  return 0;
end
$$;

-- Buckets (product spec 8)

select results_eq(
  $$select id, public from storage.buckets
     where id in ('job-media', 'receipts', 'exports', 'imports') order by id$$,
  $$values ('exports', false), ('imports', false), ('job-media', false), ('receipts', false)$$,
  'Given the migrations ran, when the buckets are read, then job-media, receipts, exports and imports exist and none is public'
);

-- Direct reads: the app reads files through the API only

select set_config('request.jwt.claims',
  json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
set local role authenticated;
create temp table seen_by_owner on commit drop as select pg_temp.rows_read() as n;
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
create temp table seen_by_anon on commit drop as select pg_temp.rows_read() as n;
reset role;
select results_eq(
  $$select (select n from seen_by_owner), (select n from seen_by_anon),
           has_table_privilege('authenticated', 'files.attachments', 'select'),
           has_table_privilege('anon', 'files.attachments', 'select')$$,
  $$values (0, 0, false, false)$$,
  'Given files.attachments, when authenticated or anon reads it directly, then they get nothing'
);

-- Indexes (db-review): the list index is partial, so start, finish and the foreign keys need
-- plain ones.
select has_index('files', 'attachments', 'attachments_job', array['business_id', 'job_id'],
  'Given the migration, when it ran, then files.attachments has a plain (business_id, job_id) index');
select has_index('files', 'attachments', 'attachments_uploaded_by', array['uploaded_by'],
  'Given the migration, when it ran, then files.attachments has an uploaded_by index');

select * from finish();
rollback;
