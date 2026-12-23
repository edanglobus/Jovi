-- B419 acceptance: the file backup's own key opens reads of backed-up files, and nothing else.
-- Spec: agent-os/specs/2026-12-23-0006-backup-files-read-only
-- Storage sets `request.headers` and `storage.operation` for each request, then reads as `anon`.
-- Each "gets nothing" test also reads with the right key, so it can't pass while the rule is missing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000419' || tag)::uuid
$$;

-- Fixtures, written as the database owner: Olive owns Key Pro (00a), Bob owns Bob Locks (00b).
-- Every bucket holds one file of each business.
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550041900', now()),
  (pg_temp.id('b00'), '+15550041910', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550041900', 'Olive'),
  (pg_temp.id('b00'), '+15550041910', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select business, role, key
    from identity.permissions,
         (values (pg_temp.id('00a'), pg_temp.id('ad0')),
                 (pg_temp.id('00b'), pg_temp.id('bd0'))) as owners (business, role);
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'), true);
insert into storage.objects (bucket_id, name, metadata)
  select b.id, pg_temp.id(business) || '/file', '{"size": 10}'
    from storage.buckets b, unnest(array['00a', '00b']) business;

-- Stores the hash of a key, or of none. No table yet: nothing is stored, and the reads show it.
create function pg_temp.store_key(key text) returns void language plpgsql as $$
begin
  execute 'delete from platform.backup_storage_key';
  if key is not null then
    execute 'insert into platform.backup_storage_key (key_hash) values ($1)'
      using sha256(convert_to(key, 'UTF8'));
  end if;
exception when undefined_table then
  null;
end
$$;

create function pg_temp.headers(key text) returns text language sql as $$
  select json_build_object('apikey', 'sb_publishable_test', 'x-backup-key', key)::text
$$;

-- The buckets one request reads files from, `nothing`, or the error. `picked` picks files by
-- `<bucket>/<path>`. Headers null: not set at all.
create function pg_temp.read(
  headers text,
  operation text default 'storage.object.get_authenticated',
  picked text default '.',
  who text default 'anon',
  person uuid default null
) returns text language plpgsql as $$
declare
  answer text;
begin
  if headers is not null then perform set_config('request.headers', headers, true); end if;
  perform set_config('storage.operation', operation, true);
  perform set_config('request.jwt.claims',
    json_strip_nulls(json_build_object('sub', person, 'role', who))::text, true);
  begin
    execute format('set local role %I', who);
    select string_agg(distinct o.bucket_id, ' ' order by o.bucket_id) into answer
      from storage.objects o where o.bucket_id || '/' || o.name ~ picked;
    execute 'reset role';
  exception when others then
    answer := 'error: ' || sqlerrm;
  end;
  return coalesce(answer, 'nothing');
end
$$;

-- What Postgres answers this role: `42501` is "permission denied", `done` is no error.
create function pg_temp.code_of(who text, statement text) returns text language plpgsql as $$
begin
  execute format('set local role %I', who);
  execute statement;
  execute 'reset role';
  return 'done';
exception when others then
  return sqlstate;
end
$$;

-- First of all, while this session has no `request.headers`: once set, it can't be unset.
select pg_temp.store_key('right-key');
create temp table first_read as select pg_temp.read(null) as answer;

-- The access rule

select pg_temp.store_key(null);
create temp table without_stored_key as
  select pg_temp.read(pg_temp.headers('right-key')) as any_key,
         pg_temp.read(pg_temp.headers('')) as empty_key,
         pg_temp.read('{}') as no_key;
select pg_temp.store_key('right-key');
select is(
  (select array[any_key, empty_key, no_key] from without_stored_key)
    || pg_temp.read(pg_temp.headers('right-key'), picked => '^job-media/'),
  array['nothing', 'nothing', 'nothing', 'job-media'],
  'Given no stored key, when `anon` reads files with any `x-backup-key` or none, then it gets no rows'
);

select is(
  pg_temp.read(pg_temp.headers('right-key')),
  'invoices job-media logos receipts',
  'Given a stored key, when `anon` reads with the right key and the operation `storage.object.get_authenticated`, then it gets the files of `job-media`, `receipts`, `logos` and `invoices`'
);

select is(
  array[
    pg_temp.read(pg_temp.headers('wrong-key')),
    pg_temp.read(pg_temp.headers('')),
    pg_temp.read(pg_temp.headers(null)),
    pg_temp.read('{}'),
    pg_temp.read(''),
    (select answer from first_read),
    pg_temp.read(pg_temp.headers('right-key'), picked => '^job-media/')
  ],
  array['nothing', 'nothing', 'nothing', 'nothing', 'nothing', 'nothing', 'job-media'],
  'Given a stored key, when `anon` reads with a wrong, empty or missing key, or with no request headers at all, then it gets no rows and no error'
);

select is(
  array[
    pg_temp.read(pg_temp.headers('right-key'), picked => '^(exports|imports)/'),
    pg_temp.read(pg_temp.headers('right-key'), picked => '^(exports|receipts)/')
  ],
  array['nothing', 'receipts'],
  'Given the right key, when `anon` reads `exports` or `imports`, then it gets no rows'
);

select is(
  (select array_agg(pg_temp.read(pg_temp.headers('right-key'), op, '^job-media/') order by n)
     from unnest(array[
       'storage.object.list', 'storage.object.list_v2', 'storage.object.sign',
       'storage.object.sign_many', 'storage.s3.object.get', 'storage.s3.object.list', '',
       'storage.object.get_authenticated'
     ]) with ordinality as operations (op, n)),
  array['nothing', 'nothing', 'nothing', 'nothing', 'nothing', 'nothing', 'nothing', 'job-media'],
  'Given the right key, when the operation is another one (list, sign, S3) or missing, then it gets no rows'
);

-- Counted by Postgres itself. Once per file, anyone with the public key could make lists slow.
set local track_functions = 'all';
create function pg_temp.checks_run() returns bigint language sql volatile as $$
  select coalesce(sum(calls), 0)::bigint from pg_stat_xact_user_functions
   where schemaname = 'files' and funcname = 'backup_may_read'
$$;
create temp table one_read as
  select pg_temp.checks_run() as before, pg_temp.read(pg_temp.headers('right-key')) as answer;
select is(
  (select array[answer, (pg_temp.checks_run() - before)::text] from one_read),
  array['invoices job-media logos receipts', '1'],
  'Given many files, when `anon` reads them in one query, then the key is checked once, not once per file'
);

-- A new bucket fails here until someone decides: backed up (the rule) or made to expire.
select is(
  array(select b.id from storage.buckets b
         where b.id <> all (string_to_array(pg_temp.read(pg_temp.headers('right-key')), ' '))
         order by b.id),
  array['exports', 'imports'],
  'Given every bucket, when compared with the rule, then each is open to the key or is `exports` or `imports`'
);

-- Permissions

create function pg_temp.all_files() returns text language sql as $$
  select md5(string_agg(o::text, ',' order by o.id)) from storage.objects o
$$;
create temp table files_before as select pg_temp.all_files() as files;
create temp table opened as
  select pg_temp.read(pg_temp.headers('right-key'), picked => '^job-media/') as answer;
-- The read above left the right key and the open operation set for these.
create temp table write_tries as
  select pg_temp.code_of('anon', statement) as code
    from unnest(array[
      $$insert into storage.objects (bucket_id, name) values ('job-media', 'new')$$,
      $$update storage.objects set metadata = '{}'$$,
      $$delete from storage.objects$$
    ]) statement;
select is(
  array[(select answer from opened), (select count(*)::text from write_tries),
        (pg_temp.all_files() = (select files from files_before))::text],
  array['job-media', '3', 'true'],
  'Given the right key, when `anon` adds, changes or deletes a file, then nothing changes'
);

select is(
  array[
    pg_temp.read(pg_temp.headers('right-key'), picked => pg_temp.id('00b') || '/',
                 who => 'authenticated', person => pg_temp.id('a00')),
    pg_temp.read(pg_temp.headers('right-key'), picked => '^job-media/' || pg_temp.id('00b') || '/')
  ],
  array['nothing', 'job-media'],
  'Given a signed-in person of business A who sends the right key, when they read files of business B, then they get no rows'
);

select is(
  (select string_agg(who || ': ' || code, ', ' order by who, statement)
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api']) who,
          unnest(array[
            'select * from platform.backup_storage_key',
            'insert into platform.backup_storage_key default values',
            'update platform.backup_storage_key set set_at = now()',
            'delete from platform.backup_storage_key',
            'truncate platform.backup_storage_key'
          ]) statement,
          pg_temp.code_of(who, statement) code
    where code <> '42501'),
  null,
  'Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they read or change `platform.backup_storage_key`, then Postgres refuses'
);

select is(
  array[
    pg_temp.code_of('authenticated', $$select files.backup_may_read()$$),
    pg_temp.code_of('jovi_api', $$select files.backup_may_read()$$)
  ],
  array['42501', '42501'],
  'Given `authenticated` or `jovi_api`, when they run `files.backup_may_read`, then Postgres refuses'
);

select * from finish();
rollback;
