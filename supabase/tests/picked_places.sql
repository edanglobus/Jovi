-- B226 acceptance: one paid Places lookup per picked job. The API remembers the caller's resolved
-- pick in jobs.picked_places and reads it back at create and edit.
-- Spec: agent-os/specs/2026-12-19-0310-places-one-lookup (Database, Permissions)
-- B270 adds: picks stay with their person, and the foreign key on user_id.
-- Spec: agent-os/specs/2026-12-19-0615-picked-places-hardening
-- jobs.remember_pick(business, place_id, place jsonb {city, postal_code, lat, lng}) and
-- jobs.picked_place(business, place_id) -> {city, postal_code, lat, lng} | null need job.create.
-- jobs.delete_old_picks() is the daily pg_cron cleanup (rows older than 24 hours).
-- Every call goes through pg_temp helpers that catch errors, so each test fails on its own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures, written as the database owner. Olive and Opal own Key Pro, Ann is its tech; Bob owns
-- Bob Locks. Pete has a user row and nothing else.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002260a0', '+15552260010', now()),
  ('00000000-0000-0000-0000-0000002260a1', '+15552260011', now()),
  ('00000000-0000-0000-0000-0000002260a2', '+15552260012', now()),
  ('00000000-0000-0000-0000-0000002260a3', '+15552260013', now()),
  ('00000000-0000-0000-0000-0000002260b0', '+15552260020', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002260a0', '+15552260010', 'Olive'),
  ('00000000-0000-0000-0000-0000002260a1', '+15552260011', 'Ann'),
  ('00000000-0000-0000-0000-0000002260a2', '+15552260012', 'Opal'),
  ('00000000-0000-0000-0000-0000002260a3', '+15552260013', 'Pete'),
  ('00000000-0000-0000-0000-0000002260b0', '+15552260020', 'Bob');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000022600a', 'Key Pro', 'America/New_York'),
  ('00000000-0000-0000-0000-00000022600b', 'Bob Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002260ad', '00000000-0000-0000-0000-00000022600a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002260ae', '00000000-0000-0000-0000-00000022600a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002260bd', '00000000-0000-0000-0000-00000022600b', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000022600a'::uuid, '00000000-0000-0000-0000-0000002260ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000022600b', '00000000-0000-0000-0000-0000002260bd', key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000022600a', '00000000-0000-0000-0000-0000002260ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000022600a', '00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-0000002260ad', true),
  ('00000000-0000-0000-0000-00000022600a', '00000000-0000-0000-0000-0000002260a1', '00000000-0000-0000-0000-0000002260ae', true),
  ('00000000-0000-0000-0000-00000022600a', '00000000-0000-0000-0000-0000002260a2', '00000000-0000-0000-0000-0000002260ad', true),
  ('00000000-0000-0000-0000-00000022600b', '00000000-0000-0000-0000-0000002260b0', '00000000-0000-0000-0000-0000002260bd', true);

grant usage on schema extensions to jovi_api;

-- Runs as the API for one caller, like the API's transaction does.
create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

-- Runs a call that answers jsonb; a failure answers {error: sqlstate} and rolls back only itself.
create function pg_temp.try(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return coalesce(answer, 'null'::jsonb);
exception when others then
  return jsonb_build_object('error', sqlstate, 'message', sqlerrm);
end
$$;

create function pg_temp.remember(person uuid, business uuid, place_id text, place jsonb)
returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  answer := pg_temp.try(format('select to_jsonb(jobs.remember_pick(%L, %L, %L::jsonb))',
    business, place_id, place));
  reset role;
  return answer;
end
$$;

create function pg_temp.picked(person uuid, business uuid, place_id text) returns jsonb
language plpgsql as $$
declare
  answer jsonb;
begin
  perform pg_temp.as_caller(person);
  answer := pg_temp.try(format('select jobs.picked_place(%L, %L)', business, place_id));
  reset role;
  return answer;
end
$$;

-- Rows of jobs.picked_places as 'user place city lat', read as the owner. Empty while missing.
create function pg_temp.rows_of(business uuid) returns text[] language plpgsql as $$
declare
  found text[];
begin
  if to_regclass('jobs.picked_places') is null then return array['no table']; end if;
  execute format($q$select coalesce(array_agg(concat_ws(' ', right(user_id::text, 4), place_id,
                       city, lat) order by user_id, place_id), '{}')
                     from jobs.picked_places where business_id = %L$q$, business)
     into found;
  return found;
end
$$;

-- 'true' when the pick's resolved_at is under a minute old, for every row of that place.
create function pg_temp.fresh(place_id text) returns text language plpgsql as $$
declare
  found text;
begin
  if to_regclass('jobs.picked_places') is null then return 'no table'; end if;
  execute format($q$select bool_and(now() - resolved_at < interval '1 minute')::text
                     from jobs.picked_places where place_id = %L$q$, place_id) into found;
  return found;
end
$$;

-- True when reading jobs.picked_places is refused (42501) for that role.
create function pg_temp.read_refused_as(r text, person uuid) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', r)::text, true);
  execute format('set local role %I', r);
  perform count(*) from jobs.picked_places;
  reset role;
  return false;
exception when others then
  reset role;
  return sqlstate = '42501';
end
$$;

-- Runs the cleanup as the owner, with no caller. Null while the function is missing.
create function pg_temp.cleanup() returns integer language plpgsql as $$
declare
  deleted integer;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  execute 'select jobs.delete_old_picks()' into deleted;
  return deleted;
exception when others then
  return null;
end
$$;

-- Database -----------------------------------------------------------------------------------------

do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a',
  'place-old', '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}'); end $$;
do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a',
  'place-new', '{"city": "Austin", "postal_code": "78701", "lat": 30.2672, "lng": -97.7431}'); end $$;
do $$
begin
  if to_regclass('jobs.picked_places') is not null then
    execute $q$update jobs.picked_places set resolved_at = now() - interval '25 hours'
                where place_id = 'place-old'$q$;
    execute $q$update jobs.picked_places set resolved_at = now() - interval '23 hours'
                where place_id = 'place-new'$q$;
  end if;
end
$$;
-- The cleanup runs in its own statement: a query can't see deletes made by a function it calls.
create temp table first_run as select pg_temp.cleanup() as deleted;

select is(
  array[(select deleted::text from first_run)] || pg_temp.rows_of('00000000-0000-0000-0000-00000022600a'),
  array['1', '60a0 place-new Austin 30.2672'],
  'Given a remembered pick, when the cleanup runs, then rows older than 24 hours are deleted and newer rows stay'
);

do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a',
  'place-twice', '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}'); end $$;
do $$
begin
  if to_regclass('jobs.picked_places') is not null then
    execute $q$update jobs.picked_places set resolved_at = now() - interval '2 hours'
                where place_id = 'place-twice'$q$;
  end if;
end
$$;
do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a',
  'place-twice', '{"city": "New York", "postal_code": "10011", "lat": 40.7397, "lng": -73.9971}'); end $$;

select is(
  array[(select concat_ws(' ', a ->> 'city', a ->> 'postal_code', a ->> 'lat', a ->> 'lng')
           from pg_temp.picked('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a', 'place-twice') a),
        (select count(*)::text from unnest(pg_temp.rows_of('00000000-0000-0000-0000-00000022600a')) r
          where r like '%place-twice%'),
        pg_temp.fresh('place-twice')],
  array['New York 10011 40.7397 -73.9971', '1', 'true'],
  'Given the same caller resolves the same `placeId` twice, when it is remembered, then there is one row with the newer place and time'
);

select is(
  array[pg_temp.read_refused_as('authenticated', '00000000-0000-0000-0000-0000002260a0'),
        pg_temp.read_refused_as('anon', null)],
  array[true, true],
  'Given a client role (`authenticated` or `anon`), when it reads `jobs.picked_places`, then it is refused'
);

-- Permissions --------------------------------------------------------------------------------------

select is(
  array[pg_temp.remember('00000000-0000-0000-0000-0000002260a1', '00000000-0000-0000-0000-00000022600a',
          'place-ann', '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}') ->> 'error',
        pg_temp.picked('00000000-0000-0000-0000-0000002260a1', '00000000-0000-0000-0000-00000022600a',
          'place-new') ->> 'error',
        (select count(*)::text from unnest(pg_temp.rows_of('00000000-0000-0000-0000-00000022600a')) r
          where r like '%place-ann%' or r like '60a1%')],
  array['42501', '42501', '0'],
  'Given a tech (no `job.create`), when `jobs.remember_pick` or `jobs.picked_place` is called, then it is refused and nothing is saved or answered'
);

do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a',
  'place-shared', '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}'); end $$;

select is(
  array[pg_temp.picked('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a', 'place-shared') ->> 'city',
        pg_temp.picked('00000000-0000-0000-0000-0000002260b0', '00000000-0000-0000-0000-00000022600b', 'place-shared')::text,
        (pg_temp.picked('00000000-0000-0000-0000-0000002260b0', '00000000-0000-0000-0000-00000022600a', 'place-shared')
           = 'null'::jsonb
         or pg_temp.picked('00000000-0000-0000-0000-0000002260b0', '00000000-0000-0000-0000-00000022600a', 'place-shared') ->> 'error' = '42501')::text],
  array['Brooklyn', 'null', 'true'],
  'Given business A''s owner remembered a pick, when business B''s owner reads `jobs.picked_place` for that `placeId`, then the answer is none'
);

-- Picks stay with their person ---------------------------------------------------------------------

select is(
  pg_temp.picked('00000000-0000-0000-0000-0000002260a2', '00000000-0000-0000-0000-00000022600a', 'place-shared')::text,
  'null',
  'Given business A''s owner remembered a pick, when a second person of business A with `job.create` reads `jobs.picked_place` for that `placeId`, then the answer is none'
);

do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a',
  'place-both', '{"city": "Brooklyn", "postal_code": "11215", "lat": 40.6635, "lng": -73.9826}'); end $$;
do $$ begin perform pg_temp.remember('00000000-0000-0000-0000-0000002260a2', '00000000-0000-0000-0000-00000022600a',
  'place-both', '{"city": "Austin", "postal_code": "78701", "lat": 30.2672, "lng": -97.7431}'); end $$;

select is(
  array[pg_temp.picked('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a', 'place-both') ->> 'city',
        pg_temp.picked('00000000-0000-0000-0000-0000002260a2', '00000000-0000-0000-0000-00000022600a', 'place-both') ->> 'city',
        (select count(*)::text from unnest(pg_temp.rows_of('00000000-0000-0000-0000-00000022600a')) r
          where r like '%place-both%')],
  array['Brooklyn', 'Austin', '2'],
  'Given two people of business A remember the same `placeId`, when each reads `jobs.picked_place`, then each gets their own place and there are two rows'
);

-- Foreign key on user_id ---------------------------------------------------------------------------

select is(
  (select concat_ws(' ', c.contype, c.convalidated::text, c.confrelid::regclass,
                    (select string_agg(a.attname, ',') from pg_attribute a
                      where a.attrelid = c.conrelid and a.attnum = any (c.conkey)))
     from pg_constraint c
    where c.conrelid = 'jobs.picked_places'::regclass and c.conname = 'picked_places_user'),
  'f true identity.users user_id',
  'Given the migrations ran, when the catalog is read, then `jobs.picked_places` has a validated foreign key `picked_places_user` from `user_id` to `identity.users`'
);

-- Writes a pick straight into the table as the owner; answers ok or the sqlstate.
create function pg_temp.write_pick(person uuid, place_id text) returns text language plpgsql as $$
begin
  reset role;
  insert into jobs.picked_places (business_id, user_id, place_id, city, postal_code, lat, lng)
  values ('00000000-0000-0000-0000-00000022600a', person, place_id, 'Brooklyn', '11215', 40.6635, -73.9826);
  return 'ok';
exception when others then
  return sqlstate;
end
$$;

select is(
  array[pg_temp.write_pick('00000000-0000-0000-0000-0000002260ff', 'place-nobody'),
        (select count(*)::text from unnest(pg_temp.rows_of('00000000-0000-0000-0000-00000022600a')) r
          where r like '%place-nobody%')],
  array['23503', '0'],
  'Given a `user_id` with no `identity.users` row, when a pick is written, then it is refused with 23503 and nothing is saved'
);

-- Pete's pick, then his user row goes; each in its own statement, so the count sees the delete.
create temp table pete_pick as
  select pg_temp.write_pick('00000000-0000-0000-0000-0000002260a3', 'place-pete') as written;
create temp table pete_gone as
  with gone as (delete from identity.users where id = '00000000-0000-0000-0000-0000002260a3' returning id)
  select count(*)::text as deleted from gone;

select is(
  array[(select written from pete_pick), (select deleted from pete_gone),
        (select count(*)::text from unnest(pg_temp.rows_of('00000000-0000-0000-0000-00000022600a')) r
          where r like '60a3%')],
  array['ok', '1', '0'],
  'Given a person with a remembered pick and no other rows, when their `identity.users` row is deleted, then their pick is deleted too'
);

-- The cron job and the window ----------------------------------------------------------------------

select is(
  (select count(*)::int from cron.job where command = 'select jobs.delete_old_picks()'
      and schedule ~ '^\d+ \d+ \* \* \*$'),
  1,
  'Given the migrations ran, when cron.job is read, then one daily job runs select jobs.delete_old_picks()'
);

do $$
begin
  if to_regclass('jobs.picked_places') is not null then
    execute $q$update jobs.picked_places set resolved_at = now() - interval '25 hours'
                where place_id = 'place-shared'$q$;
  end if;
end
$$;

select is(
  pg_temp.picked('00000000-0000-0000-0000-0000002260a0', '00000000-0000-0000-0000-00000022600a', 'place-shared')::text,
  'null',
  'Given a pick resolved more than 24 hours ago and not yet swept, when its caller reads `jobs.picked_place`, then the answer is none'
);

select * from finish();
rollback;
