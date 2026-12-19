-- B170 acceptance: Storage RLS on storage.objects ("checks membership like tables do").
-- Spec: agent-os/specs/2026-12-15-1030-storage-base
-- Storage runs these as role authenticated with the caller's own token (the API signs with it).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000171' || tag)::uuid
$$;
-- Where a file of job c01 of Key Pro lives: business_id/job_id/attachment_id.
create function pg_temp.path(tag text) returns text language sql immutable as $$
  select pg_temp.id('00a') || '/' || pg_temp.id('c01') || '/' || pg_temp.id(tag)
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro; Ann and Dan are its techs, Ann has
-- job c01 (accepted). Bob owns Bob Locks.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550017100', now()),
  (pg_temp.id('a01'), '+15550017101', now()),
  (pg_temp.id('a03'), '+15550017103', now()),
  (pg_temp.id('b00'), '+15550017110', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550017100', 'Olive'),
  (pg_temp.id('a01'), '+15550017101', 'Ann'),
  (pg_temp.id('a03'), '+15550017103', 'Dan'),
  (pg_temp.id('b00'), '+15550017110', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all
  select pg_temp.id('00a'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ae0'), true),
  (pg_temp.id('00a'), pg_temp.id('a03'), pg_temp.id('ae0'), true),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e01'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551117100', 'Carla', '1 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c01'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01') where id = pg_temp.id('c01');

-- f01: Ann's pending photo, no file yet. f02: Ann's finished photo with its file in Storage.
insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                               size_bytes, sha256, uploaded_by, state, finished_at) values
  (pg_temp.id('f01'), pg_temp.id('00a'), pg_temp.id('c01'), 'photo', 'job-media',
   pg_temp.path('f01'), 'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a01'), 'pending', null),
  (pg_temp.id('f02'), pg_temp.id('00a'), pg_temp.id('c01'), 'photo', 'job-media',
   pg_temp.path('f02'), 'image/jpeg', 4000, repeat('b', 64), pg_temp.id('a01'), 'ready', now());
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('job-media', pg_temp.path('f02'), pg_temp.id('a01'), '{"size": 3900, "mimetype": "image/jpeg"}'),
  ('exports', pg_temp.id('00a') || '/report.csv', pg_temp.id('a00'), '{"size": 10, "mimetype": "text/csv"}');

-- Runs as Storage does for one person: role authenticated with their token's claims.
create function pg_temp.as_person(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

-- True when a row level security policy refuses the statement. Any other error is raised, so a
-- missing table or grant can never pass as "refused".
create function pg_temp.rls_refused(statement text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when insufficient_privilege then
  if sqlerrm like '%row-level security%' then return true; end if;
  raise;
end
$$;

-- Objects of a path the current role sees.
create function pg_temp.seen(bucket text, object_name text) returns int language plpgsql as $$
declare
  n int;
begin
  execute 'select count(*)::int from storage.objects where bucket_id = $1 and name = $2'
    into n using bucket, object_name;
  return n;
end
$$;

-- Tries a statement and keeps going whatever Postgres says; the owner checks the rows after.
create function pg_temp.try(statement text) returns void language plpgsql as $$
begin
  execute statement;
exception when insufficient_privilege then
  null;
end
$$;

-- Insert

select pg_temp.as_person(pg_temp.id('a01'));
select lives_ok(
  format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('job-media', %L, %L, '{"size": 4000, "mimetype": "image/jpeg"}')$$,
         pg_temp.path('f01'), pg_temp.id('a01')),
  'Given a pending attachment, when its uploader inserts the object at its path, then it is allowed'
);

select pg_temp.as_person(pg_temp.id('a00'));
select ok(
  pg_temp.rls_refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('job-media', %L, %L, '{}')$$, pg_temp.path('f09'), pg_temp.id('a00'))),
  'Given no pending attachment for a path, when a member inserts an object there, then it is refused'
);

-- f03: a second pending photo of Ann's, so the path has no object yet.
reset role;
insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                               size_bytes, sha256, uploaded_by, state) values
  (pg_temp.id('f03'), pg_temp.id('00a'), pg_temp.id('c01'), 'photo', 'job-media',
   pg_temp.path('f03'), 'image/jpeg', 4000, repeat('c', 64), pg_temp.id('a01'), 'pending');
select pg_temp.as_person(pg_temp.id('a03'));
create temp table refused_dan on commit drop as
  select pg_temp.rls_refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('job-media', %L, %L, '{}')$$, pg_temp.path('f03'), pg_temp.id('a03'))) as refused;
select pg_temp.as_person(pg_temp.id('a00'));
create temp table refused_olive on commit drop as
  select pg_temp.rls_refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('job-media', %L, %L, '{}')$$, pg_temp.path('f03'), pg_temp.id('a00'))) as refused;
reset role;
select results_eq(
  $$select (select refused from refused_dan), (select refused from refused_olive)$$,
  $$values (true, true)$$,
  'Given a pending attachment, when another member of the business inserts at its path, then it is refused'
);

-- Select

select pg_temp.as_person(pg_temp.id('a00'));
create temp table seen_owner on commit drop as select pg_temp.seen('job-media', pg_temp.path('f02')) as n;
select pg_temp.as_person(pg_temp.id('a01'));
create temp table seen_ann on commit drop as select pg_temp.seen('job-media', pg_temp.path('f02')) as n;
select pg_temp.as_person(pg_temp.id('a03'));
create temp table seen_dan on commit drop as select pg_temp.seen('job-media', pg_temp.path('f02')) as n;
select pg_temp.as_person(pg_temp.id('b00'));
create temp table seen_bob on commit drop as select pg_temp.seen('job-media', pg_temp.path('f02')) as n;
reset role;
select results_eq(
  $$select (select n from seen_owner), (select n from seen_ann), (select n from seen_dan),
           (select n from seen_bob)$$,
  $$values (1, 1, 0, 0)$$,
  'Given a finished attachment, when a person who may read its job selects the object, then they see it; anyone else sees nothing'
);

-- Update and delete: no policy, so no one changes a file directly

create temp table objects_before on commit drop as
  select bucket_id, name, owner, metadata::text from storage.objects;
grant select on objects_before to authenticated;
select pg_temp.as_person(pg_temp.id('a00'));
select pg_temp.try($$update storage.objects set name = name || '-moved', metadata = '{}'$$);
select pg_temp.try($$delete from storage.objects$$);
select pg_temp.as_person(pg_temp.id('a01'));
select pg_temp.try($$update storage.objects set name = name || '-moved', metadata = '{}'$$);
select pg_temp.try($$delete from storage.objects$$);
reset role;
select set_eq(
  $$select bucket_id, name, owner, metadata::text from storage.objects$$,
  $$select * from objects_before$$,
  'Given any object, when an authenticated person updates or deletes it, then nothing changes'
);

-- exports and imports: no one reaches them until B173 and the import item

select pg_temp.as_person(pg_temp.id('a00'));
create temp table outside_buckets on commit drop as
  select pg_temp.rls_refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('exports', %L, %L, '{}')$$, pg_temp.id('00a') || '/new.csv', pg_temp.id('a00'))) as export_insert,
         pg_temp.rls_refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('imports', %L, %L, '{}')$$, pg_temp.id('00a') || '/new.csv', pg_temp.id('a00'))) as import_insert,
         pg_temp.seen('exports', pg_temp.id('00a') || '/report.csv') as export_seen;
reset role;
select results_eq(
  $$select export_insert, import_insert, export_seen from outside_buckets$$,
  $$values (true, true, 0)$$,
  'Given the exports and imports buckets, when an authenticated person inserts or selects there, then it is refused'
);

select * from finish();
rollback;
