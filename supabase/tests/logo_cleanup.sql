-- B318 acceptance (What is stale, Permissions): logo files no one can reach any more. The new
-- `logos` branch of files.stale_files, files.mark_logos_removed and the file_removed_at column.
-- The handler lines are in apps/api/src/modules/files (fake Storage, fake repo).
-- Spec: agent-os/specs/2026-12-21-2227-logo-reader
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000318' || tag)::uuid
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro (00a); Bob owns Bob Locks (00b).
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550031800', now()),
  (pg_temp.id('b00'), '+15550031810', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550031800', 'Olive'),
  (pg_temp.id('b00'), '+15550031810', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'), true);

-- Key Pro's logos. c1a: replaced 2 days ago. c2a: removed 2 days ago. c3a: replaced 1 hour ago.
-- c4a: pending, started 2 days ago (abandoned). c5a: pending, started 1 hour ago. c6a: the ready
-- logo, started 400 days ago. c7a: replaced 2 days ago, file already removed (set below).
-- Bob Locks: c1b, replaced 2 days ago.
insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                  uploaded_by, created_at, ready_at, ended_at) values
  (pg_temp.id('c1a'), pg_temp.id('00a'), 'one.png', 'image/png', 1000, 'replaced',
   pg_temp.id('a00'), now() - interval '9 days', now() - interval '9 days', now() - interval '2 days'),
  (pg_temp.id('c2a'), pg_temp.id('00a'), 'two.png', 'image/png', 1000, 'removed',
   pg_temp.id('a00'), now() - interval '9 days', now() - interval '9 days', now() - interval '2 days'),
  (pg_temp.id('c3a'), pg_temp.id('00a'), 'three.png', 'image/png', 1000, 'replaced',
   pg_temp.id('a00'), now() - interval '9 days', now() - interval '9 days', now() - interval '1 hour'),
  (pg_temp.id('c4a'), pg_temp.id('00a'), 'four.png', 'image/png', 1000, 'pending',
   pg_temp.id('a00'), now() - interval '2 days', null, null),
  (pg_temp.id('c5a'), pg_temp.id('00a'), 'five.png', 'image/png', 1000, 'pending',
   pg_temp.id('a00'), now() - interval '1 hour', null, null),
  (pg_temp.id('c6a'), pg_temp.id('00a'), 'six.png', 'image/png', 1000, 'ready',
   pg_temp.id('a00'), now() - interval '400 days', now() - interval '400 days', null),
  (pg_temp.id('c7a'), pg_temp.id('00a'), 'seven.png', 'image/png', 1000, 'replaced',
   pg_temp.id('a00'), now() - interval '9 days', now() - interval '9 days', now() - interval '2 days'),
  (pg_temp.id('c1b'), pg_temp.id('00b'), 'bob.png', 'image/png', 1000, 'replaced',
   pg_temp.id('b00'), now() - interval '9 days', now() - interval '9 days', now() - interval '2 days');

-- The column comes with the migration; until then this fixture is skipped and the line that
-- needs it fails on the missing column.
do $$
begin
  execute 'update files.business_logos set file_removed_at = now() - interval ''1 day'' where id = $1'
    using pg_temp.id('c7a');
exception when undefined_column then
  null;
end
$$;

-- B174 files of Key Pro: an export 8 days old and an import 31 days old (both stale).
insert into storage.objects (bucket_id, name, created_at) values
  ('exports', pg_temp.id('00a') || '/report-e08', now() - interval '8 days'),
  ('imports', pg_temp.id('00a') || '/sheet-i31', now() - interval '31 days');

-- What files.stale_files answers, sorted, as "bucket:tag:logo tag" ('-' when no logo id), where
-- tag is 'own' when a logo's path is exactly <business_id>/<logo_id>, else the path's last 3.
-- 'missing' while the function has no logo_id, so each line fails alone.
create function pg_temp.stale(business uuid, only_bucket text default null)
returns text language plpgsql as $$
declare
  answer text;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute $q$
    select coalesce(string_agg(x, ',' order by x), '') from (
      select s.bucket || ':'
             || case when s.logo_id is not null and s.path = $1::text || '/' || s.logo_id::text
                     then 'own' else right(s.path, 3) end
             || ':' || coalesce(right(s.logo_id::text, 3), '-') as x
        from files.stale_files($1, 1000) s
       where $2::text is null or s.bucket = $2) a$q$
    into answer using business, only_bucket;
  return answer;
exception when undefined_function or undefined_column then
  return 'missing';
end
$$;

-- A logo row as "status:ended:file removed" (t or f for set), 'missing' while the column is not
-- there.
create function pg_temp.logo_state(logo uuid) returns text language plpgsql as $$
declare
  answer text;
begin
  execute $q$select status || ':' || (ended_at is not null)::text || ':' || (file_removed_at is not null)::text
                from files.business_logos where id = $1$q$
    into answer using logo;
  return answer;
exception when undefined_column then
  return 'missing';
end
$$;

-- Runs files.mark_logos_removed as the owner (the API runs it as jovi_api); null while missing.
create function pg_temp.mark(business uuid, ids uuid[]) returns int language plpgsql as $$
declare
  answer int;
begin
  reset role;
  execute 'select files.mark_logos_removed($1, $2)' into answer using business, ids;
  return answer;
exception when undefined_function then
  return null;
end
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

-- files.logo_of as the API runs it for Olive.
create function pg_temp.logo_of_olive() returns text language plpgsql as $$
declare
  answer jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id('a00'), 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  answer := files.logo_of(pg_temp.id('00a'));
  reset role;
  return answer::text;
end
$$;

-- What is stale ------------------------------------------------------------------------------------

select ok(
  pg_temp.stale(pg_temp.id('00a'), 'logos') like '%logos:own:c1a%'
    and pg_temp.stale(pg_temp.id('00a'), 'logos') like '%logos:own:c2a%'
    and pg_temp.stale(pg_temp.id('00a'), 'logos') not like '%c3a%',
  'Given a logo `replaced` 2 days ago, one `removed` 2 days ago, and one replaced 1 hour ago, when `files.stale_files` runs, then only the two 2-day ones are answered, in bucket `logos` at `<business_id>/<logo_id>` with their `logo_id`'
);

select ok(
  pg_temp.stale(pg_temp.id('00a'), 'logos') like '%logos:own:c4a%'
    and pg_temp.stale(pg_temp.id('00a'), 'logos') not like '%c5a%',
  'Given a `pending` logo started 2 days ago and one started 1 hour ago, when `files.stale_files` runs, then only the 2-day one is answered (abandoned upload)'
);

select ok(
  pg_temp.stale(pg_temp.id('00a'), 'logos') <> 'missing'
    and pg_temp.stale(pg_temp.id('00a'), 'logos') not like '%c6a%',
  'Given the business''s `ready` logo started 400 days ago, when `files.stale_files` runs, then it is never answered'
);

select is(
  pg_temp.stale(pg_temp.id('00a'), 'logos'),
  'logos:own:c1a,logos:own:c2a,logos:own:c4a',
  'Given a logo already marked `file_removed_at`, when `files.stale_files` runs, then it is not answered'
);

select is(
  array[pg_temp.stale(pg_temp.id('00a')) like '%c1b%',
        pg_temp.stale(pg_temp.id('00b'), 'logos') = 'logos:own:c1b']::text,
  array[false, true]::text,
  'Given stale logos of business B, when `files.stale_files` runs for business A, then none of B''s are answered'
);

select is(
  pg_temp.stale(pg_temp.id('00a')),
  'exports:e08:-,imports:i31:-,logos:own:c1a,logos:own:c2a,logos:own:c4a',
  'Given the B174 stale files, when `files.stale_files` runs, then they are answered as before, with `logo_id` null'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  (select string_agg(pg_temp.state_as(r, s), ',' order by r, s)
     from unnest(array['authenticated', 'service_role']) r,
          unnest(array[
            format('select * from files.stale_files(%L, 10)', pg_temp.id('00a')),
            format('select files.mark_logos_removed(%L, array[%L]::uuid[])', pg_temp.id('00a'), pg_temp.id('c1a'))]) s)
    || ';' || coalesce((select string_agg(p.proname || '=' || has_function_privilege('jovi_api', p.oid, 'execute')::text
                                          || '/' || p.prosecdef::text, ',' order by p.proname)
                          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'files' and p.proname in ('stale_files', 'mark_logos_removed')), ''),
  '42501,42501,42501,42501;mark_logos_removed=true/true,stale_files=true/true',
  'Given the `authenticated` or `service_role` role, when it calls `files.mark_logos_removed` or the new `files.stale_files`, then it is refused (only jovi_api may run them)'
);

select is(
  array[pg_temp.mark(pg_temp.id('00a'), array[pg_temp.id('c1b')])::text, pg_temp.logo_state(pg_temp.id('c1b'))],
  array['0', 'replaced:true:false'],
  'Given logo ids of business B, when `files.mark_logos_removed` runs for business A, then no row of B changes'
);

select is(
  array[pg_temp.mark(pg_temp.id('00a'), array[pg_temp.id('c6a'), pg_temp.id('c3a'), pg_temp.id('c5a')])::text,
        pg_temp.logo_state(pg_temp.id('c6a')), pg_temp.logo_state(pg_temp.id('c3a')),
        pg_temp.logo_state(pg_temp.id('c5a'))],
  array['0', 'ready:false:false', 'replaced:true:false', 'pending:false:false'],
  'Given the `ready` logo, a logo replaced 1 hour ago and a pending one started 1 hour ago, when `files.mark_logos_removed` runs with their ids, then none of them change'
);

create temp table logo_before on commit drop as select pg_temp.logo_of_olive() as answer;

select is(
  array[pg_temp.mark(pg_temp.id('00a'), array[pg_temp.id('c1a'), pg_temp.id('c2a'), pg_temp.id('c4a')])::text,
        pg_temp.logo_state(pg_temp.id('c1a')), pg_temp.logo_state(pg_temp.id('c2a')),
        pg_temp.logo_state(pg_temp.id('c4a'))],
  array['3', 'replaced:true:true', 'removed:true:true', 'removed:true:true'],
  'Given `remove` of logos succeeds, when `files.mark_logos_removed` runs, then each logo row gets `file_removed_at`, and an abandoned `pending` row also becomes `removed` with `ended_at`'
);

select is(
  (select string_agg(right(row_id::text, 3) || ':' || coalesce(before ->> 'status', '') || '>'
                     || coalesce(after ->> 'status', '') || ':'
                     || (after ? 'file_removed_at')::text, ',' order by right(row_id::text, 3))
     from audit.log
    where table_name = 'files.business_logos'
      and action = 'files.logo.file_removed'
      and business_id = pg_temp.id('00a')
      and actor_user_id is null
      and (coalesce(before::text, '') || coalesce(after::text, '')) not like '%.png%'
      and (coalesce(before::text, '') || coalesce(after::text, '')) not like '%/%'),
  'c1a:replaced>replaced:true,c2a:removed>removed:true,c4a:pending>removed:true',
  'Given `files.mark_logos_removed` changed 3 logo rows, then `audit.log` has one `files.logo.file_removed` row per changed row (status before and after, no file name or path), and none for rows it did not change'
);

select is(
  pg_temp.stale(pg_temp.id('00a'), 'logos'),
  '',
  'Given the item ran, when `files.stale_files` runs again, then the same logos are not answered (so `remove` is not called for them)'
);

select is(
  array[pg_temp.logo_state(pg_temp.id('c6a')), pg_temp.logo_of_olive(),
        (pg_temp.logo_of_olive()::jsonb ? 'fileRemovedAt')::text],
  array['ready:false:false', (select answer from logo_before), 'false'],
  'Given a member of business A, when they select `files.business_logos`, then `file_removed_at` changes nothing they see in the logo answers (`files.logo_of` answers as before)'
);

select * from finish();
rollback;
