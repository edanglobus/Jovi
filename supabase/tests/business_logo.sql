-- B148 acceptance (Database and Permissions): the business logo. The `logos` bucket, the
-- files.business_logos table and its RLS, Storage RLS on `logos`, and who may run the logo
-- functions. Rows are written only by the definer functions the API calls as jovi_api.
-- Spec: agent-os/specs/2026-12-21-0730-business-logo
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000148' || tag)::uuid
$$;
-- Where a logo of a business lives: <business_id>/<logo_id>.
create function pg_temp.path(business text, logo text) returns text language sql immutable as $$
  select pg_temp.id(business) || '/' || pg_temp.id(logo)
$$;

-- Fixtures, written as the database owner. Olive owns Key Pro (A); Ann is its tech; Dee is its
-- dispatcher (no business.manage). Bob owns Bob Locks (B).
insert into auth.users (id, phone, phone_confirmed_at) values
  (pg_temp.id('a00'), '+15550014800', now()),
  (pg_temp.id('a01'), '+15550014801', now()),
  (pg_temp.id('a02'), '+15550014802', now()),
  (pg_temp.id('b00'), '+15550014810', now());
insert into identity.users (id, phone, name) values
  (pg_temp.id('a00'), '+15550014800', 'Olive'),
  (pg_temp.id('a01'), '+15550014801', 'Ann'),
  (pg_temp.id('a02'), '+15550014802', 'Dee'),
  (pg_temp.id('b00'), '+15550014810', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  (pg_temp.id('00a'), 'Key Pro', 'America/New_York'),
  (pg_temp.id('00b'), 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ae0'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('af0'), pg_temp.id('00a'), 'dispatcher', 'Dispatcher'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select pg_temp.id('00a'), pg_temp.id('ad0'), key from identity.permissions
  union all
  select pg_temp.id('00b'), pg_temp.id('bd0'), key from identity.permissions
  union all
  select pg_temp.id('00a'), pg_temp.id('ae0'), k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k
  union all
  select pg_temp.id('00a'), pg_temp.id('af0'), k
    from unnest(array['job.view_all', 'job.assign']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ae0'), true),
  (pg_temp.id('00a'), pg_temp.id('a02'), pg_temp.id('af0'), true),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'), true);

-- Runs as Storage or PostgREST does for one person: role authenticated with their claims.
create function pg_temp.as_person(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end
$$;

-- True when a row level security policy (or a missing grant) refuses the statement. Any other
-- error is raised, so a missing table can never pass as "refused".
create function pg_temp.refused(statement text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when insufficient_privilege then
  return true;
end
$$;

-- Rows the current role sees.
create function pg_temp.seen(statement text) returns int language plpgsql as $$
declare
  n int;
begin
  execute 'select count(*)::int from (' || statement || ') s' into n;
  return n;
exception when insufficient_privilege then
  return 0;
end
$$;

-- The bucket

select results_eq(
  $$select public, file_size_limit::bigint, (select array_agg(t order by t) from unnest(allowed_mime_types) t)
      from storage.buckets where id = 'logos'$$,
  $$values (false, 2097152::bigint, array['image/jpeg', 'image/png'])$$,
  'Given the migrations ran, when the logos bucket is read, then it is private with a 2 MB limit and PNG and JPEG only'
);

-- The table

select has_table('files', 'business_logos',
  'Given the migrations ran, when files is read, then it has business_logos');

select ok(
  coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'files' and c.relname = 'business_logos'), false),
  'Given files.business_logos, when its settings are read, then row level security is on'
);

select col_not_null('files', 'business_logos', 'business_id',
  'Given files.business_logos, when its columns are read, then business_id is not null');

-- c01: Key Pro's ready logo. c02: Olive's pending logo (no file yet). c03: an old replaced logo.
-- c09: Bob Locks' ready logo.
insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                  uploaded_by, ready_at, ended_at) values
  (pg_temp.id('c01'), pg_temp.id('00a'), 'key-pro.png', 'image/png', 86016, 'ready',
   pg_temp.id('a00'), now(), null),
  (pg_temp.id('c02'), pg_temp.id('00a'), 'key-pro-new.png', 'image/png', 90000, 'pending',
   pg_temp.id('a00'), null, null),
  (pg_temp.id('c03'), pg_temp.id('00a'), 'key-pro-old.jpg', 'image/jpeg', 70000, 'replaced',
   pg_temp.id('a00'), now() - interval '1 day', now()),
  (pg_temp.id('c09'), pg_temp.id('00b'), 'bob.png', 'image/png', 50000, 'ready',
   pg_temp.id('b00'), now(), null);
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('logos', pg_temp.path('00a', 'c01'), pg_temp.id('a00'), '{"size": 86016, "mimetype": "image/png"}');

select throws_ok(
  format($$insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes,
                                             status, uploaded_by, ready_at)
           values (%L, %L, 'two.png', 'image/png', 1000, 'ready', %L, now())$$,
         pg_temp.id('c04'), pg_temp.id('00a'), pg_temp.id('a00')),
  '23505', null,
  'Given a business with a ready logo, when a second ready logo is saved, then the unique index refuses it (one ready logo per business)'
);

-- Table RLS: who sees the rows

select pg_temp.as_person(pg_temp.id('a00'));
create temp table seen_olive on commit drop as
  select pg_temp.seen(format('select 1 from files.business_logos where business_id = %L', pg_temp.id('00a'))) as n;
select pg_temp.as_person(pg_temp.id('a01'));
create temp table seen_ann on commit drop as
  select pg_temp.seen(format('select 1 from files.business_logos where business_id = %L', pg_temp.id('00a'))) as n;
select pg_temp.as_person(pg_temp.id('a02'));
create temp table seen_dee on commit drop as
  select pg_temp.seen(format('select 1 from files.business_logos where business_id = %L', pg_temp.id('00a'))) as n;
select pg_temp.as_person(pg_temp.id('b00'));
create temp table seen_bob on commit drop as
  select pg_temp.seen(format('select 1 from files.business_logos where business_id = %L', pg_temp.id('00a'))) as n;
reset role;
select results_eq(
  $$select (select n from seen_olive), (select n from seen_ann), (select n from seen_dee),
           (select n from seen_bob)$$,
  $$values (3, 0, 0, 0)$$,
  'Given the database (RLS), when a member of business B or a tech of business A selects files.business_logos of business A, then they see no rows (the owner sees them)'
);

create temp table logos_before on commit drop as
  select to_jsonb(l)::text as row from files.business_logos l;
grant select on logos_before to authenticated;
select pg_temp.as_person(pg_temp.id('a00'));
create temp table direct_writes on commit drop as
  select pg_temp.refused(format($$insert into files.business_logos (id, business_id, file_name,
             mime_type, size_bytes, status, uploaded_by)
           values (%L, %L, 'x.png', 'image/png', 10, 'pending', %L)$$,
           pg_temp.id('c05'), pg_temp.id('00a'), pg_temp.id('a00'))) as insert_refused;
reset role;
create function pg_temp.try(statement text) returns void language plpgsql as $$
begin
  execute statement;
exception when insufficient_privilege then
  null;
end
$$;
select pg_temp.as_person(pg_temp.id('a00'));
select pg_temp.try($$update files.business_logos set status = 'removed', file_name = 'moved.png'$$);
select pg_temp.try($$delete from files.business_logos$$);
reset role;
select results_eq(
  $$select (select insert_refused from direct_writes),
           (select count(*)::int from files.business_logos l
             where to_jsonb(l)::text not in (select row from logos_before)),
           (select count(*)::int from files.business_logos)$$,
  $$values (true, 0, 4)$$,
  'Given the database (RLS), when the owner inserts, updates or deletes files.business_logos rows directly, then nothing changes (definer functions only)'
);

-- Storage RLS on the logos bucket

select pg_temp.as_person(pg_temp.id('a00'));
select lives_ok(
  format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('logos', %L, %L, '{"size": 90000, "mimetype": "image/png"}')$$,
         pg_temp.path('00a', 'c02'), pg_temp.id('a00')),
  'Given the owner started a pending logo, when they upload to logos/<business_id>/<logo_id>, then Storage allows it'
);

select pg_temp.as_person(pg_temp.id('b00'));
create temp table bob_storage on commit drop as
  select pg_temp.refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('logos', %L, %L, '{}')$$, pg_temp.path('00a', 'c06'), pg_temp.id('b00'))) as upload_refused,
         pg_temp.seen(format($$select 1 from storage.objects where bucket_id = 'logos' and name = %L$$,
                             pg_temp.path('00a', 'c01'))) as read_seen;
reset role;
select results_eq(
  $$select upload_refused, read_seen from bob_storage$$,
  $$values (true, 0)$$,
  'Given Storage RLS, when a member of business B uploads to or reads from logos/<A''s id>/..., then Storage refuses'
);

-- c07: a second pending logo of Olive's with no file yet, for the refusals below.
reset role;
update files.business_logos set status = 'replaced', ended_at = now() where id = pg_temp.id('c02');
insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                  uploaded_by) values
  (pg_temp.id('c07'), pg_temp.id('00a'), 'key-pro-7.png', 'image/png', 1000, 'pending', pg_temp.id('a00'));
select pg_temp.as_person(pg_temp.id('a01'));
create temp table tech_upload on commit drop as
  select pg_temp.refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('logos', %L, %L, '{}')$$, pg_temp.path('00a', 'c07'), pg_temp.id('a01'))) as refused;
select pg_temp.as_person(pg_temp.id('a00'));
create temp table no_pending_upload on commit drop as
  select pg_temp.refused(format($$insert into storage.objects (bucket_id, name, owner, metadata)
           values ('logos', %L, %L, '{}')$$, pg_temp.path('00a', 'c08'), pg_temp.id('a00'))) as refused;
reset role;
select results_eq(
  $$select (select refused from tech_upload), (select refused from no_pending_upload)$$,
  $$values (true, true)$$,
  'Given Storage RLS, when a tech of business A or an owner with no pending row uploads to logos/<A''s id>/<id>, then Storage refuses'
);

select pg_temp.as_person(pg_temp.id('a00'));
create temp table read_owner on commit drop as
  select pg_temp.seen(format($$select 1 from storage.objects where bucket_id = 'logos' and name = %L$$,
                             pg_temp.path('00a', 'c01'))) as n;
select pg_temp.as_person(pg_temp.id('a01'));
create temp table read_tech on commit drop as
  select pg_temp.seen(format($$select 1 from storage.objects where bucket_id = 'logos' and name = %L$$,
                             pg_temp.path('00a', 'c01'))) as n;
reset role;
select results_eq(
  $$select (select n from read_owner), (select n from read_tech)$$,
  $$values (1, 0)$$,
  'Given Storage RLS, when the owner of business A selects a logo of A, then they see it; a tech of A sees nothing'
);

-- The doors

select is(
  files.current_logo(pg_temp.id('00a')),
  pg_temp.id('c01'),
  'Given a business with a ready logo, when files.current_logo is read, then it answers that logo id'
);

select results_eq(
  $$select has_function_privilege('jovi_api', 'files.current_logo(uuid)', 'execute'),
           has_function_privilege('authenticated', 'files.current_logo(uuid)', 'execute'),
           has_function_privilege('anon', 'files.current_logo(uuid)', 'execute')$$,
  $$values (false, false, false)$$,
  'Given files.current_logo, when its grants are read, then no one may run it (a door for SQL only)'
);

select results_eq(
  $$select p.oid::regprocedure::text,
           has_function_privilege('jovi_api', p.oid, 'execute'),
           has_function_privilege('authenticated', p.oid, 'execute'),
           has_function_privilege('anon', p.oid, 'execute'),
           p.prosecdef
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'files'
       and p.proname in ('start_logo', 'finish_logo', 'logo_of', 'remove_logo', 'logo_target')
     order by p.proname$$,
  $$values ('files.finish_logo(uuid,uuid)', true, false, false, true),
           ('files.logo_of(uuid)', true, false, false, true),
           ('files.logo_target(uuid,uuid)', true, false, false, true),
           ('files.remove_logo(uuid)', true, false, false, true),
           ('files.start_logo(uuid,uuid,text,text,integer)', true, false, false, true)$$,
  'Given the logo functions, when their grants are read, then only jovi_api may run them and each is security definer'
);

select results_eq(
  $$select files.logo_target(pg_temp.id('00a'), pg_temp.id('c01')),
           files.logo_target(pg_temp.id('00a'), pg_temp.id('c03')),
           files.logo_target(pg_temp.id('00b'), pg_temp.id('c01'))$$,
  format($$values (%L::text, null::text, null::text)$$, pg_temp.path('00a', 'c01')),
  'Given files.logo_target, when it is asked for the ready logo, a replaced logo or a logo of another business, then only the ready one answers its path'
);

-- Two finishes in one business (review of PR 573): c10 then c11, both pending with a file. The
-- later one replaces the earlier one; the one-ready index never trips.
insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                  uploaded_by) values
  (pg_temp.id('c10'), pg_temp.id('00a'), 'key-pro-10.png', 'image/png', 1000, 'pending', pg_temp.id('a00')),
  (pg_temp.id('c11'), pg_temp.id('00a'), 'key-pro-11.png', 'image/png', 1000, 'pending', pg_temp.id('a00'));
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('logos', pg_temp.path('00a', 'c10'), pg_temp.id('a00'), '{"size": 1000, "mimetype": "image/png"}'),
  ('logos', pg_temp.path('00a', 'c11'), pg_temp.id('a00'), '{"size": 1000, "mimetype": "image/png"}');
grant usage on schema extensions to jovi_api;
create temp table finishes (name text, answer jsonb);
grant insert, select on finishes to jovi_api;
create function pg_temp.as_api(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;
select pg_temp.as_api(pg_temp.id('a00'));
insert into finishes values ('first', files.finish_logo(pg_temp.id('00a'), pg_temp.id('c10')));
insert into finishes values ('second', files.finish_logo(pg_temp.id('00a'), pg_temp.id('c11')));
reset role;
select results_eq(
  $$select (select string_agg(answer ->> 'outcome', ',' order by name) from finishes),
           (select array_agg(id order by id) from files.business_logos
             where business_id = pg_temp.id('00a') and status = 'ready'),
           (select status from files.business_logos where id = pg_temp.id('c10'))$$,
  format($$values ('finished,finished', array[%L::uuid], 'replaced')$$, pg_temp.id('c11')),
  'Given two pending logos of one business, when both are finished one after the other, then both finish and only the later one is ready'
);
-- A second connection is needed to race two finishes; here we check finish holds the
-- business's logo lock until commit, so a second finish would wait and then replace this one.
select ok(
  (select exists (
     select 1 from pg_locks l,
            pg_catalog.hashtextextended('files.logo:' || pg_temp.id('00a'), 0) k
      where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
        and l.classid::bigint = (k >> 32) & 4294967295 and l.objid::bigint = k & 4294967295)),
  'Given two finishes in one business at once, when the first runs, then it holds the business''s logo lock until commit'
);

select * from finish();
rollback;
