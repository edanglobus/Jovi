-- B174 acceptance: storage cleanup each night (queue items, what is stale, permissions).
-- "No platform.queue_kinds row" is checked through the API in the files module's db test.
-- Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup
-- The handler lines are in apps/api/src/modules/files (fake Storage, real Postgres).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000174' || tag)::uuid
$$;
-- Where a file of business b lives; ends in its 3-char tag so answers read short.
create function pg_temp.path(b text, tag text) returns text language sql immutable as $$
  select pg_temp.id(b) || '/' || pg_temp.id('c' || right(b, 2)) || '/' || pg_temp.id(tag)
$$;

-- Fixtures, written as the database owner. Key Pro (00a), Bob Locks (00b) and Cal Keys (00c).
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550017400', now()),
  (pg_temp.id('b00'), '+15550017410', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550017400', 'Olive'),
  (pg_temp.id('b00'), '+15550017410', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago'),
  (pg_temp.id('00c'), 'Cal Keys', 'America/Los_Angeles');
insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes) values
  (pg_temp.id('e0a'), pg_temp.id('00a'), 'rekey', 'Rekey', 'key', 60),
  (pg_temp.id('e0b'), pg_temp.id('00b'), 'rekey', 'Rekey', 'key', 60);
insert into customers.customers (id, business_id, phone, name, last_address, job_count) values
  (pg_temp.id('d0a'), pg_temp.id('00a'), '+15551117400', 'Carla', '1 Main St', 1),
  (pg_temp.id('d0b'), pg_temp.id('00b'), '+15551117410', 'Dina', '2 Main St', 1);
insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by) values
  (pg_temp.id('c0a'), pg_temp.id('00a'), pg_temp.id('d0a'), pg_temp.id('e0a'), '1 Main St', pg_temp.id('a00')),
  (pg_temp.id('c0b'), pg_temp.id('00b'), pg_temp.id('d0b'), pg_temp.id('e0b'), '2 Main St', pg_temp.id('b00'));

-- Attachment rows. d31/d29: photos deleted 31 and 29 days ago. d40: deleted 40 days ago, file
-- already removed. f02: pending row. f01: a live photo. ec1/ec2: receipts deleted 31 and 29
-- days ago. eb1: a kept receipt 400 days old. bd1: Bob Locks' photo deleted 31 days ago.
insert into files.attachments (id, business_id, job_id, kind, bucket, storage_path, mime_type,
                               size_bytes, sha256, uploaded_by, state, finished_at, created_at,
                               deleted_at) values
  (pg_temp.id('d31'), pg_temp.id('00a'), pg_temp.id('c0a'), 'photo', 'job-media', pg_temp.path('00a', 'd31'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', now() - interval '31 days'),
  (pg_temp.id('d29'), pg_temp.id('00a'), pg_temp.id('c0a'), 'photo', 'job-media', pg_temp.path('00a', 'd29'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', now() - interval '29 days'),
  (pg_temp.id('d40'), pg_temp.id('00a'), pg_temp.id('c0a'), 'photo', 'job-media', pg_temp.path('00a', 'd40'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', now() - interval '40 days'),
  (pg_temp.id('f02'), pg_temp.id('00a'), pg_temp.id('c0a'), 'photo', 'job-media', pg_temp.path('00a', 'f02'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'pending', null,
   now() - interval '2 days', null),
  (pg_temp.id('f01'), pg_temp.id('00a'), pg_temp.id('c0a'), 'photo', 'job-media', pg_temp.path('00a', 'f01'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', null),
  (pg_temp.id('ec1'), pg_temp.id('00a'), pg_temp.id('c0a'), 'receipt', 'receipts', pg_temp.path('00a', 'ec1'),
   'application/pdf', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', now() - interval '31 days'),
  (pg_temp.id('ec2'), pg_temp.id('00a'), pg_temp.id('c0a'), 'receipt', 'receipts', pg_temp.path('00a', 'ec2'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', now() - interval '29 days'),
  (pg_temp.id('eb1'), pg_temp.id('00a'), pg_temp.id('c0a'), 'receipt', 'receipts', pg_temp.path('00a', 'eb1'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('a00'), 'ready', now() - interval '400 days',
   now() - interval '400 days', null),
  (pg_temp.id('bd1'), pg_temp.id('00b'), pg_temp.id('c0b'), 'photo', 'job-media', pg_temp.path('00b', 'bd1'),
   'image/jpeg', 4000, repeat('a', 64), pg_temp.id('b00'), 'ready', now() - interval '60 days',
   now() - interval '60 days', now() - interval '31 days');

-- The column comes with the migration; until then this fixture is skipped and the line that
-- needs it fails on the missing function.
do $$
begin
  execute 'update files.attachments set file_removed_at = now() - interval ''9 days'' where id = $1'
    using pg_temp.id('d40');
exception when undefined_column then
  null;
end
$$;

-- Storage objects. e08/e06: exports 8 and 6 days old; i31/i29: imports 31 and 29 days old.
-- 0d2/0e1: job-media with no row, 2 days and 1 hour old. Objects of d29, f01 and f02 have rows.
-- ec0: a receipt with no row. Bob Locks: be8, an 8-day-old export. Cal Keys: three old exports.
insert into storage.objects (bucket_id, name, created_at) values
  ('exports', pg_temp.id('00a') || '/report-e08', now() - interval '8 days'),
  ('exports', pg_temp.id('00a') || '/report-e06', now() - interval '6 days'),
  ('imports', pg_temp.id('00a') || '/sheet-i31', now() - interval '31 days'),
  ('imports', pg_temp.id('00a') || '/sheet-i29', now() - interval '29 days'),
  ('job-media', pg_temp.path('00a', '0d2'), now() - interval '2 days'),
  ('job-media', pg_temp.path('00a', '0e1'), now() - interval '1 hour'),
  ('job-media', pg_temp.path('00a', 'd29'), now() - interval '60 days'),
  ('job-media', pg_temp.path('00a', 'f01'), now() - interval '60 days'),
  ('job-media', pg_temp.path('00a', 'f02'), now() - interval '2 days'),
  ('receipts', pg_temp.path('00a', 'ec0'), now() - interval '40 days'),
  ('receipts', pg_temp.path('00a', 'ec1'), now() - interval '60 days'),
  ('receipts', pg_temp.path('00a', 'ec2'), now() - interval '60 days'),
  ('receipts', pg_temp.path('00a', 'eb1'), now() - interval '400 days'),
  ('exports', pg_temp.id('00b') || '/report-be8', now() - interval '8 days'),
  ('exports', pg_temp.id('00c') || '/report-c10', now() - interval '10 days'),
  ('exports', pg_temp.id('00c') || '/report-c09', now() - interval '9 days'),
  ('exports', pg_temp.id('00c') || '/report-c08', now() - interval '8 days');

-- What files.stale_files answers, as "bucket:tag:attachment tag" in answer order ('-' when no
-- attachment), comma joined. 'missing' while the function is not there, so each line fails alone.
create function pg_temp.stale(business uuid, max integer, only_bucket text default null)
returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute $q$
    select coalesce(string_agg(s.bucket || ':' || right(s.path, 3) || ':'
                                 || coalesce(right(s.attachment_id::text, 3), '-'), ',' order by n), '')
      from files.stale_files($1, $2) with ordinality as s(bucket, path, attachment_id, logo_id, n)
     where $3::text is null or s.bucket = $3$q$
    into answer using business, max, only_bucket;
  return answer;
exception when undefined_function or undefined_table then
  return 'missing';
end
$$;

-- The same answer, sorted, so lines that don't test the order don't depend on it.
create function pg_temp.stale_set(business uuid, only_bucket text default null)
returns text language sql as $$
  select coalesce(string_agg(x, ',' order by x), '')
    from unnest(string_to_array(pg_temp.stale(business, 1000, only_bucket), ',')) x
$$;

-- Runs the nightly enqueue as the owner (pg_cron does); null while the function is missing.
create function pg_temp.enqueue_all() returns int language plpgsql as $$
declare
  answer int;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select files.enqueue_storage_cleanup()' into answer;
  return answer;
exception when undefined_function then
  return null;
end
$$;

-- Queue rows of the cleanup kind for a business, as "state:payload:requested_by".
create function pg_temp.cleanup_rows(business uuid) returns text language sql as $$
  select coalesce(string_agg(state || ':' || payload::text || ':' || coalesce(requested_by::text, '-'),
                             ',' order by id), '')
    from platform.queue where business_id = business and kind = 'files.clean_storage'
$$;

-- Runs a statement as a role; answers the SQLSTATE it fails with, 'missing' when the function
-- is not there yet, 'ok' when it runs.
create function pg_temp.state_as(r text, statement text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', r)::text, true);
  execute format('set local role %I', r);
  execute statement;
  reset role;
  return 'ok';
exception when undefined_function then
  reset role;
  return 'missing';
when others then
  reset role;
  return sqlstate;
end
$$;

-- Nightly queue items ------------------------------------------------------------------------------

create temp table runs (name text primary key, answer int);
insert into runs select 'first', pg_temp.enqueue_all();

select is(
  array[pg_temp.cleanup_rows(pg_temp.id('00a')), pg_temp.cleanup_rows(pg_temp.id('00b'))],
  array['waiting:{}:-', 'waiting:{}:-'],
  'Given two live businesses, when `files.enqueue_storage_cleanup()` runs, then each gets one waiting `files.clean_storage` queue row with payload `{}` and no `requested_by`'
);

insert into runs select 'second', pg_temp.enqueue_all();

select is(
  array[(select answer::text from runs where name = 'second'),
        pg_temp.cleanup_rows(pg_temp.id('00a')), pg_temp.cleanup_rows(pg_temp.id('00b'))],
  array['0', 'waiting:{}:-', 'waiting:{}:-'],
  'Given a business already has a waiting `files.clean_storage` row, when `files.enqueue_storage_cleanup()` runs again, then no second row is added for it'
);

select results_eq(
  $$select jobname::text, schedule::text, command::text from cron.job where jobname = 'clean-storage'$$,
  $$values ('clean-storage', '29 5 * * *', 'select files.enqueue_storage_cleanup()')$$,
  'Given the migrations ran, when `cron.job` is read, then `clean-storage` runs `select files.enqueue_storage_cleanup()` daily at `29 5 * * *`'
);

-- What is stale ------------------------------------------------------------------------------------

select is(
  pg_temp.stale_set(pg_temp.id('00a'), 'exports'),
  'exports:e08:-',
  'Given an `exports` object of the business created 8 days ago and one created 6 days ago, when `files.stale_files` runs, then only the 8-day-old one is answered'
);

select is(
  pg_temp.stale_set(pg_temp.id('00a'), 'imports'),
  'imports:i31:-',
  'Given an `imports` object of the business created 31 days ago and one created 29 days ago, when `files.stale_files` runs, then only the 31-day-old one is answered'
);

-- job-media of Key Pro: d31 (deleted row, attachment id d31) and 0d2 (no row) only.
select ok(
  pg_temp.stale_set(pg_temp.id('00a'), 'job-media') like '%job-media:d31:d31%'
    and pg_temp.stale_set(pg_temp.id('00a'), 'job-media') not like '%d29%',
  'Given a `job-media` attachment deleted 31 days ago and one deleted 29 days ago, when `files.stale_files` runs, then only the 31-day one is answered, with its attachment id'
);

select ok(
  pg_temp.stale_set(pg_temp.id('00a'), 'job-media') like '%d31%'
    and pg_temp.stale_set(pg_temp.id('00a'), 'job-media') not like '%d40%',
  'Given a deleted attachment already marked `file_removed_at`, when `files.stale_files` runs, then it is not answered'
);

select is(
  pg_temp.stale_set(pg_temp.id('00a'), 'job-media'),
  'job-media:0d2:-,job-media:d31:d31',
  'Given a `job-media` object with no attachment row created 2 days ago, one created 1 hour ago, and one whose row is pending, when `files.stale_files` runs, then only the 2-day-old one is answered'
);

-- Receipts of Key Pro (Edan, #406): only ec1, deleted past the 30-day undo window.
select is(
  pg_temp.stale_set(pg_temp.id('00a'), 'receipts'),
  'receipts:ec1:ec1',
  'Given a `receipts` attachment deleted 31 days ago, one deleted 29 days ago, and a kept receipt created 400 days ago, when `files.stale_files` runs, then only the 31-day one is answered, with its attachment id'
);

-- Whole answer of Key Pro: no receipt object without a row, no kept receipt, no live photo.
select is(
  pg_temp.stale_set(pg_temp.id('00a')),
  'exports:e08:-,imports:i31:-,job-media:0d2:-,job-media:d31:d31,receipts:ec1:ec1',
  'Given a `receipts` object with no row, when `files.stale_files` runs, then it is not answered'
);

select ok(
  pg_temp.stale_set(pg_temp.id('00a')) like '%e08%'
    and pg_temp.stale_set(pg_temp.id('00a')) not like '%be8%'
    and pg_temp.stale_set(pg_temp.id('00a')) not like '%bd1%',
  'Given stale files of business B, when `files.stale_files` runs for business A, then none of B''s are answered'
);

select is(
  pg_temp.stale(pg_temp.id('00c'), 2),
  'exports:c10:-,exports:c09:-',
  'Given more stale files than `max`, when `files.stale_files` runs, then it answers `max` rows, oldest first'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  (select string_agg(pg_temp.state_as(r, s), ',' order by r, s)
     from unnest(array['authenticated', 'service_role']) r,
          unnest(array[
            format('select * from files.stale_files(%L, 10)', pg_temp.id('00a')),
            format('select files.mark_files_removed(%L, array[%L]::uuid[])', pg_temp.id('00a'), pg_temp.id('d31')),
            'select files.enqueue_storage_cleanup()']) s),
  '42501,42501,42501,42501,42501,42501',
  'Given the `authenticated` or `service_role` role, when it calls `files.stale_files`, `files.mark_files_removed` or `files.enqueue_storage_cleanup`, then it is refused'
);

select is(
  pg_temp.state_as('jovi_api', 'select files.enqueue_storage_cleanup()'),
  '42501',
  'Given the API role jovi_api, when it calls `files.enqueue_storage_cleanup`, then it is refused (only pg_cron runs it)'
);

-- Marks Bob Locks' row while acting for Key Pro, as the owner; null while the function is missing.
create function pg_temp.mark(business uuid, ids uuid[]) returns int language plpgsql as $$
declare
  answer int;
begin
  reset role;
  execute 'select files.mark_files_removed($1, $2)' into answer using business, ids;
  return answer;
exception when undefined_function then
  return null;
end
$$;

create function pg_temp.removed_at(attachment uuid) returns text language plpgsql as $$
declare
  answer text;
begin
  execute 'select coalesce(file_removed_at::text, ''null'') from files.attachments where id = $1'
    into answer using attachment;
  return answer;
exception when undefined_column then
  return 'missing';
end
$$;

select is(
  array[pg_temp.mark(pg_temp.id('00a'), array[pg_temp.id('bd1')])::text, pg_temp.removed_at(pg_temp.id('bd1'))],
  array['0', 'null'],
  'Given attachment ids of business B, when `files.mark_files_removed` runs for business A, then no row of B changes'
);

select is(
  array[pg_temp.mark(pg_temp.id('00a'), array[pg_temp.id('d31'), pg_temp.id('d29')])::text,
        (pg_temp.removed_at(pg_temp.id('d31')) <> 'null')::text,
        pg_temp.removed_at(pg_temp.id('d29'))],
  array['1', 'true', 'null'],
  'Given a row deleted 31 days ago and one deleted 29 days ago, when `files.mark_files_removed` runs, then only the 31-day row is marked and it answers 1'
);

select is(
  array[pg_temp.mark(pg_temp.id('00a'), array[pg_temp.id('ec1'), pg_temp.id('ec2'), pg_temp.id('eb1')])::text,
        (pg_temp.removed_at(pg_temp.id('ec1')) <> 'null')::text,
        pg_temp.removed_at(pg_temp.id('ec2')), pg_temp.removed_at(pg_temp.id('eb1')),
        (select count(*)::text from files.attachments where id = pg_temp.id('ec1') and deleted_at is not null)],
  array['1', 'true', 'null', 'null', '1'],
  'Given a receipt deleted 31 days ago, one deleted 29 days ago and a kept one, when `files.mark_files_removed` runs, then only the 31-day receipt is marked and its row stays'
);

select * from finish();
rollback;
