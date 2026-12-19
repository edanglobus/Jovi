-- B202 acceptance: the pending cap in files.start_upload, its index and its grants.
-- Spec: agent-os/specs/2026-12-15-1600-upload-limits
-- The API calls files.start_upload as jovi_api with the caller's claims and the caps from
-- apps/api/src/modules/files/application/limits.ts (20 per job, 50 per person, 24 hours).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000202' || tag)::uuid
$$;

-- Fixtures, written as the database owner. Key Pro (00a): owner Olive, techs Ann and Bo; Ann has
-- jobs c01 and c02, Bo has c03. Lock Co (00b): owner Pat, tech Ann with job c11.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550020200', now()),
  (pg_temp.id('a01'), '+15550020201', now()),
  (pg_temp.id('a02'), '+15550020202', now()),
  (pg_temp.id('a10'), '+15550020210', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550020200', 'Olive'),
  (pg_temp.id('a01'), '+15550020201', 'Ann'),
  (pg_temp.id('a02'), '+15550020202', 'Bo'),
  (pg_temp.id('a10'), '+15550020210', 'Pat');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Lock Co', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner'),
  (pg_temp.id('be0'), pg_temp.id('00b'), 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select b, o, key from identity.permissions,
         (values (pg_temp.id('00a'), pg_temp.id('ad0')), (pg_temp.id('00b'), pg_temp.id('bd0'))) v(b, o)
  union all
  select b, t, k from unnest(array['job.accept', 'job.update_status', 'job.close']) k,
         (values (pg_temp.id('00a'), pg_temp.id('ae0')), (pg_temp.id('00b'), pg_temp.id('be0'))) v(b, t);
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ae0'), true),
  (pg_temp.id('00a'), pg_temp.id('a02'), pg_temp.id('ae0'), true),
  (pg_temp.id('00b'), pg_temp.id('a10'), pg_temp.id('bd0'), true),
  (pg_temp.id('00b'), pg_temp.id('a01'), pg_temp.id('be0'), true);
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e01'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e11'), pg_temp.id('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d01'), pg_temp.id('00a'), '+15551120200', 'Carla', '1 Main St', 3),
  (pg_temp.id('d11'), pg_temp.id('00b'), '+15551120211', 'Dina', '2 Elm St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c01'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c02'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c03'), pg_temp.id('00a'), pg_temp.id('d01'), pg_temp.id('e01'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c11'), pg_temp.id('00b'), pg_temp.id('d11'), pg_temp.id('e11'), '2 Elm St', pg_temp.id('a10'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a01')
 where id in (pg_temp.id('c01'), pg_temp.id('c02'), pg_temp.id('c11'));
update jobs.jobs set status = 'accepted', tech_id = pg_temp.id('a02') where id = pg_temp.id('c03');

grant usage on schema extensions to jovi_api;

-- n files of `person` on `job`, written as the owner: pending (or ready), `age` old, maybe deleted.
create function pg_temp.seed(n int, business uuid, job uuid, person uuid, state text default 'pending',
                             age interval default '0', deleted boolean default false)
returns void language sql as $$
  insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                                 size_bytes, sha256, uploaded_by, state, created_at, finished_at,
                                 deleted_at)
  select f.id, business, job, 'photo', 'job-media', business || '/' || job || '/' || f.id,
         'image/jpeg', 4000, repeat('a', 64), person, state, now() - age,
         case when state = 'ready' then now() end, case when deleted then now() end
    from (select gen_random_uuid() as id from generate_series(1, n)) f
$$;

-- Each line starts from no files.
create function pg_temp.clear() returns void language sql as $$
  delete from files.attachments
$$;

-- Calls files.start_upload as the API for one caller, with the spec's caps. A missing function
-- answers no_function, so one line fails instead of the whole file.
create function pg_temp.start(person uuid, business uuid, file uuid, job uuid,
                              max_job int default 20, max_user int default 50, hours int default 24)
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  begin
    execute 'set local role jovi_api';
    execute 'select files.start_upload($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)' into answer
      using business, file, job, 'photo', 'image/jpeg', 4000, repeat('a', 64), max_job, max_user,
            hours;
    execute 'reset role';
  exception when undefined_function then
    answer := jsonb_build_object('outcome', 'no_function');
  end;
  execute 'reset role';
  return answer;
end
$$;

-- The error code a statement raises as the API, or 'none'.
create function pg_temp.error_of(person uuid, statement text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  begin
    execute 'set local role jovi_api';
    execute statement;
    execute 'reset role';
    return 'none';
  exception when others then
    execute 'reset role';
    return sqlstate;
  end;
end
$$;

create function pg_temp.rows_of(file uuid) returns int language sql as $$
  select count(*)::int from files.attachments where id = file
$$;

-- Per job

select pg_temp.seed(20, pg_temp.id('00a'), pg_temp.id('c01'), pg_temp.id('a01'));
create temp table job_cap as
  select pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f01'), pg_temp.id('c01')) as answer;
select results_eq(
  $$select answer, pg_temp.rows_of(pg_temp.id('f01')) from job_cap$$,
  $$values ('{"outcome": "too_many_pending", "limit": "job"}'::jsonb, 0)$$,
  'Given a person with 20 pending files on a job, when they start a new id on that job, then the answer is `too_many_pending` with limit `job` and no row is added'
);

select is(
  pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f02'), pg_temp.id('c02')) ->> 'outcome',
  'started',
  'Given a person with 20 pending files on job A, when they start a new id on job B, then it is started'
);
select pg_temp.clear();

-- Per person: 19 + 19 + 12 = 50 across jobs, none of them at the job cap.

select pg_temp.seed(19, pg_temp.id('00a'), pg_temp.id('c01'), pg_temp.id('a01'));
select pg_temp.seed(19, pg_temp.id('00a'), pg_temp.id('c02'), pg_temp.id('a01'));
select pg_temp.seed(12, pg_temp.id('00a'), pg_temp.id('c03'), pg_temp.id('a01'));
select is(
  pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f03'), pg_temp.id('c02')),
  '{"outcome": "too_many_pending", "limit": "user"}'::jsonb,
  'Given a person with 50 pending files in a business across jobs, when they start a new id on any job, then the answer is `too_many_pending` with limit `user`'
);

select is(
  pg_temp.start(pg_temp.id('a01'), pg_temp.id('00b'), pg_temp.id('f04'), pg_temp.id('c11')) ->> 'outcome',
  'started',
  'Given a person at the cap in business A, when they start a file in business B, then it is started'
);
select pg_temp.clear();

-- Same id again, finished files

select pg_temp.seed(19, pg_temp.id('00a'), pg_temp.id('c01'), pg_temp.id('a01'));
create temp table own_first as
  select pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f05'), pg_temp.id('c01')) as answer;
create temp table own_again as
  select pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f05'), pg_temp.id('c01')) as answer;
select results_eq(
  $$select a.answer ->> 'outcome', a.answer ->> 'path' = f.answer ->> 'path',
           f.answer ->> 'outcome'
      from own_again a, own_first f$$,
  $$values ('started', true, 'started')$$,
  'Given a person at the cap, when they start one of their own pending ids again, then it answers `started` with the same path'
);

update files.attachments set state = 'ready', finished_at = now() where id = pg_temp.id('f05');
select is(
  pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f06'), pg_temp.id('c01')) ->> 'outcome',
  'started',
  'Given a person at the cap, when one of their files is finished, then a new id can be started'
);
select pg_temp.clear();

-- What does not count

select pg_temp.seed(20, pg_temp.id('00a'), pg_temp.id('c01'), pg_temp.id('a01'), 'ready');
select pg_temp.seed(20, pg_temp.id('00a'), pg_temp.id('c01'), pg_temp.id('a01'), deleted => true);
select pg_temp.seed(20, pg_temp.id('00a'), pg_temp.id('c02'), pg_temp.id('a01'), 'ready');
create temp table not_counted as
  select pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f07'), pg_temp.id('c01')) as answer;
select is(
  (select answer ->> 'outcome' from not_counted),
  'started',
  'Given a person whose pending files are ready or deleted, when they start a new id, then those files do not count'
);
select pg_temp.clear();

select pg_temp.seed(50, pg_temp.id('00a'), pg_temp.id('c01'), pg_temp.id('a01'), age => interval '25 hours');
select is(
  pg_temp.start(pg_temp.id('a01'), pg_temp.id('00a'), pg_temp.id('f08'), pg_temp.id('c01')) ->> 'outcome',
  'started',
  'Given pending files started more than 24 hours ago, when the person starts a new id, then those files do not count'
);
select pg_temp.clear();

-- Ann's 20 pending sit on job c03, now Bo's (given to him after Ann started them).
select pg_temp.seed(20, pg_temp.id('00a'), pg_temp.id('c03'), pg_temp.id('a01'));
select is(
  array[pg_temp.start(pg_temp.id('a02'), pg_temp.id('00a'), pg_temp.id('f09'), pg_temp.id('c03')) ->> 'outcome',
        pg_temp.start(pg_temp.id('a00'), pg_temp.id('00a'), pg_temp.id('f10'), pg_temp.id('c03')) ->> 'outcome'],
  array['started', 'started'],
  'Given tech A at the cap on a job, when tech B or the owner starts a file on that job, then it is started'
);
select pg_temp.clear();

-- Bad caps raise. 42883 (no such function) is not the error we want.

select ok(
  (select bool_and(e not in ('none', '42883')) from unnest(array[
    pg_temp.error_of(pg_temp.id('a01'), format(
      'select files.start_upload(%L, %L, %L, ''photo'', ''image/jpeg'', 4000, %L, null, 50, 24)',
      pg_temp.id('00a'), pg_temp.id('f11'), pg_temp.id('c01'), repeat('a', 64))),
    pg_temp.error_of(pg_temp.id('a01'), format(
      'select files.start_upload(%L, %L, %L, ''photo'', ''image/jpeg'', 4000, %L, 20, 0, 24)',
      pg_temp.id('00a'), pg_temp.id('f12'), pg_temp.id('c01'), repeat('a', 64))),
    pg_temp.error_of(pg_temp.id('a01'), format(
      'select files.start_upload(%L, %L, %L, ''photo'', ''image/jpeg'', 4000, %L, 20, 50, null)',
      pg_temp.id('00a'), pg_temp.id('f13'), pg_temp.id('c01'), repeat('a', 64)))]) e),
  'Given a null or zero cap, when `files.start_upload` is called, then it raises an error'
);

-- Schema

select results_eq(
  $$select indexdef ~ '\(uploaded_by, business_id, created_at\) INCLUDE \(job_id\) WHERE \(\(state = ''pending''::text\) AND \(deleted_at IS NULL\)\)'
      from pg_indexes
     where schemaname = 'files' and tablename = 'attachments'
       and indexname = 'files_attachments_pending_by_uploader'$$,
  $$values (true)$$,
  'Given the migration ran, when the indexes are read, then files.attachments has the pending by uploader partial index'
);

select results_eq(
  $$select to_regprocedure('files.start_upload(uuid,uuid,uuid,text,text,integer,text)') is null,
           p.prosecdef,
           has_function_privilege('jovi_api', p.oid, 'EXECUTE'),
           has_function_privilege('authenticated', p.oid, 'EXECUTE'),
           has_function_privilege('anon', p.oid, 'EXECUTE'),
           has_function_privilege('service_role', p.oid, 'EXECUTE'),
           coalesce(p.proacl::text !~ '(^|[{,])=X', true)
      from pg_proc p
     where p.oid = to_regprocedure(
       'files.start_upload(uuid,uuid,uuid,text,text,integer,text,integer,integer,integer)')$$,
  $$values (true, true, true, false, false, false, true)$$,
  'Given the migration ran, when `files.start_upload` privileges are read, then only `jovi_api` may run it and the old 7-argument function is gone'
);

select * from finish();
rollback;
