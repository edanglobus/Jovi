-- B295 acceptance (Database): the business's Google place for the review link.
-- Spec: agent-os/specs/2026-12-20-2025-google-review-link
-- identity.businesses gets google_place_name and google_place_address next to google_place_id
-- (B127). The API calls identity.update_business(business, name, phone, clear_phone, time_zone,
-- address, clear_address, google_place, clear_google_place, settle_up_weekday (B195)) as jovi_api with the caller's token
-- claims set; google_place is jsonb {place_id, name, address}.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Fixtures, written as the database owner. Gil owns Glen Locks, Tia is its tech (job.accept).
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000295a0', '+15550029510', now()),
  ('00000000-0000-0000-0000-0000000295a1', '+15550029511', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000000295a0', '+15550029510', 'Gil'),
  ('00000000-0000-0000-0000-0000000295a1', '+15550029511', 'Tia');
insert into identity.businesses (id, name, time_zone) values
  ('00000000-0000-0000-0000-00000002950a', 'Glen Locks', 'America/Chicago');
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000000295ad', '00000000-0000-0000-0000-00000002950a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000295ae', '00000000-0000-0000-0000-00000002950a', 'technician', 'Technician');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select '00000000-0000-0000-0000-00000002950a'::uuid, '00000000-0000-0000-0000-0000000295ad'::uuid, key
    from identity.permissions
  union all
  select '00000000-0000-0000-0000-00000002950a', '00000000-0000-0000-0000-0000000295ae', 'job.accept';
insert into identity.memberships (business_id, user_id, role_id, tech_percent) values
  ('00000000-0000-0000-0000-00000002950a', '00000000-0000-0000-0000-0000000295a0', '00000000-0000-0000-0000-0000000295ad', null),
  ('00000000-0000-0000-0000-00000002950a', '00000000-0000-0000-0000-0000000295a1', '00000000-0000-0000-0000-0000000295ae', 35);

grant usage on schema extensions to jovi_api;

create temp table answers (label text primary key, answer text);
grant all on answers to jovi_api;

-- Calls update_business as the API for one caller with only a Google place, and keeps the
-- outcome or the error code. A missing function is kept as 'missing function', never a refusal.
create function pg_temp.try_place(label text, person uuid, place jsonb, clear boolean)
returns void language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
  begin
    execute 'select identity.update_business($1, null, null, false, null, null, false, $2, $3, null)'
      into result using '00000000-0000-0000-0000-00000002950a'::uuid, place, clear;
    insert into answers values (label, coalesce(result ->> 'outcome', 'no outcome'));
  exception
    when undefined_function then insert into answers values (label, 'missing function');
    when others then insert into answers values (label, 'error ' || sqlstate);
  end;
  execute 'reset role';
end
$$;

-- plpgsql, so the file loads before the new columns exist (the tests then fail, not the file).
create function pg_temp.place() returns table (place_id text, name text, address text)
  language plpgsql as $$
begin
  return query select b.google_place_id, b.google_place_name, b.google_place_address
    from identity.businesses b where b.id = '00000000-0000-0000-0000-00000002950a';
exception
  when undefined_column then return query select 'missing column'::text, null::text, null::text;
end
$$;

select has_function(
  'identity', 'update_business',
  array['uuid', 'text', 'text', 'boolean', 'text', 'jsonb', 'boolean', 'jsonb', 'boolean', 'smallint', 'boolean', 'integer', 'boolean', 'boolean'],
  'Given the database, when the business details function is looked up, then identity.update_business takes google_place and clear_google_place'
);

-- The check on the table

select throws_ok(
  $$update identity.businesses set google_place_name = 'Glen Locks'
     where id = '00000000-0000-0000-0000-00000002950a'$$,
  '23514', null,
  'Given identity.businesses, when a row has google_place_name without google_place_id, then the check refuses it'
);

select throws_ok(
  $$update identity.businesses set google_place_id = 'ChIJglen-locks_1'
     where id = '00000000-0000-0000-0000-00000002950a'$$,
  '23514', null,
  'Given identity.businesses, when a row has google_place_id without google_place_name (the other way), then the check refuses it'
);

select ok(
  (select convalidated from pg_catalog.pg_constraint
    where conname = 'businesses_google_place_whole'
      and conrelid = 'identity.businesses'::regclass),
  'Given rows from B127 with a Place ID and no name, when the migration ran, then it backfilled them and the both-or-none check is valid'
);

-- The live check before a paid Places search

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000295a0');
select lives_ok(
  $$ select identity.check_business_manage('00000000-0000-0000-0000-00000002950a') $$,
  'Given the owner, when the API checks business.manage live before a Places search, then it passes'
);
reset role;

select pg_temp.as_caller('00000000-0000-0000-0000-0000000295a1');
select throws_ok(
  $$ select identity.check_business_manage('00000000-0000-0000-0000-00000002950a') $$,
  '42501', null,
  'Given a tech without business.manage, when the API checks it live before a Places search, then it is 42501'
);
reset role;

-- Who may change it

select pg_temp.try_place('tech saves', '00000000-0000-0000-0000-0000000295a1',
  '{"place_id": "ChIJglen-locks_1", "name": "Glen Locks", "address": "9 Oak Ave, Austin, TX"}', false);

select results_eq(
  $$select (select answer from answers where label = 'tech saves'), p.* from pg_temp.place() p$$,
  $$values ('error 42501', null::text, null::text, null::text)$$,
  'Given identity.update_business, when a caller without business.manage in that business calls it directly, then it refuses and nothing changes'
);

select pg_temp.try_place('owner saves', '00000000-0000-0000-0000-0000000295a0',
  '{"place_id": "ChIJglen-locks_1", "name": "Glen Locks", "address": "9 Oak Ave, Austin, TX"}', false);

select results_eq(
  $$select (select answer from answers where label = 'owner saves'), p.* from pg_temp.place() p$$,
  $$values ('updated', 'ChIJglen-locks_1', 'Glen Locks', '9 Oak Ave, Austin, TX')$$,
  'Given identity.update_business, when the owner calls it with a Google place, then the Place ID, name and address are saved'
);

select pg_temp.try_place('owner clears', '00000000-0000-0000-0000-0000000295a0', null, true);

select results_eq(
  $$select (select answer from answers where label = 'owner clears'), p.* from pg_temp.place() p$$,
  $$values ('updated', null::text, null::text, null::text)$$,
  'Given a saved Google place, when the owner calls it with clear_google_place, then the Place ID, name and address are null'
);

-- The audit column list

select results_eq(
  $$select column_name::text, personal from audit.columns
     where table_name = 'identity.businesses'
       and column_name in ('google_place_name', 'google_place_address')
     order by column_name$$,
  $$values ('google_place_address', false), ('google_place_name', false)$$,
  'Given the new columns, when audit.columns is read, then both are listed, not personal'
);

select * from finish();
rollback;
