-- B80: the caller's businesses with names, through identity.my_businesses for jovi_api only.
-- Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Olive owns Key Pro and is a tech in Bob Locks; Eve was a tech in Key Pro and is disabled.
-- Gone Locks is removed; Olive is still its owner on paper. In Key Pro, Mia's membership is
-- removed, Ron's role is removed and Dan himself is removed; each row is still active.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000000800a0', '+15550008010', now()),
  ('00000000-0000-0000-0000-0000000800a4', '+15550008014', now()),
  ('00000000-0000-0000-0000-0000000800b0', '+15550008020', now()),
  ('00000000-0000-0000-0000-0000000800a5', '+15550008015', now()),
  ('00000000-0000-0000-0000-0000000800a6', '+15550008016', now()),
  ('00000000-0000-0000-0000-0000000800a7', '+15550008017', now());
insert into identity.users (id, phone, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000800a0', '+15550008010', 'Olive', null),
  ('00000000-0000-0000-0000-0000000800a4', '+15550008014', 'Eve', null),
  ('00000000-0000-0000-0000-0000000800b0', '+15550008020', 'Bob', null),
  ('00000000-0000-0000-0000-0000000800a5', '+15550008015', 'Mia', null),
  ('00000000-0000-0000-0000-0000000800a6', '+15550008016', 'Ron', null),
  ('00000000-0000-0000-0000-0000000800a7', '+15550008017', 'Dan', now());
insert into identity.businesses (id, name, time_zone, default_tech_percent, deleted_at) values
  ('00000000-0000-0000-0000-00000008000a', 'Key Pro', 'America/Denver', 40, null),
  ('00000000-0000-0000-0000-00000008000b', 'Bob Locks', 'America/Chicago', 35, null),
  ('00000000-0000-0000-0000-00000008000c', 'Gone Locks', 'America/Phoenix', 35, now());
insert into identity.roles (id, business_id, key, name, deleted_at) values
  ('00000000-0000-0000-0000-0000000800ad', '00000000-0000-0000-0000-00000008000a', 'owner', 'Owner', null),
  ('00000000-0000-0000-0000-0000000800ae', '00000000-0000-0000-0000-00000008000a', 'technician', 'Technician', null),
  ('00000000-0000-0000-0000-0000000800af', '00000000-0000-0000-0000-00000008000a', 'helper', 'Helper', now()),
  ('00000000-0000-0000-0000-0000000800bd', '00000000-0000-0000-0000-00000008000b', 'owner', 'Owner', null),
  ('00000000-0000-0000-0000-0000000800be', '00000000-0000-0000-0000-00000008000b', 'technician', 'Technician', null),
  ('00000000-0000-0000-0000-0000000800cd', '00000000-0000-0000-0000-00000008000c', 'owner', 'Owner', null);
insert into identity.memberships (business_id, user_id, role_id, active, deleted_at) values
  ('00000000-0000-0000-0000-00000008000a', '00000000-0000-0000-0000-0000000800a0', '00000000-0000-0000-0000-0000000800ad', true, null),
  ('00000000-0000-0000-0000-00000008000a', '00000000-0000-0000-0000-0000000800a4', '00000000-0000-0000-0000-0000000800ae', false, null),
  ('00000000-0000-0000-0000-00000008000a', '00000000-0000-0000-0000-0000000800a5', '00000000-0000-0000-0000-0000000800ae', true, now()),
  ('00000000-0000-0000-0000-00000008000a', '00000000-0000-0000-0000-0000000800a6', '00000000-0000-0000-0000-0000000800af', true, null),
  ('00000000-0000-0000-0000-00000008000a', '00000000-0000-0000-0000-0000000800a7', '00000000-0000-0000-0000-0000000800ae', true, null),
  ('00000000-0000-0000-0000-00000008000b', '00000000-0000-0000-0000-0000000800b0', '00000000-0000-0000-0000-0000000800bd', true, null),
  ('00000000-0000-0000-0000-00000008000b', '00000000-0000-0000-0000-0000000800a0', '00000000-0000-0000-0000-0000000800be', true, null),
  ('00000000-0000-0000-0000-00000008000c', '00000000-0000-0000-0000-0000000800a0', '00000000-0000-0000-0000-0000000800cd', true, null);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid, role_name text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute format('set local role %I', role_name);
end
$$;

select has_function('identity', 'my_businesses', array[]::text[], 'identity.my_businesses() exists');

select is(
  array(select r from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r
         where has_function_privilege(r, 'identity.my_businesses()', 'EXECUTE')),
  array['jovi_api'],
  'given the database function, when called by authenticated, anon or service_role, then it is refused; only jovi_api may run it');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a0', 'jovi_api');
select is(identity.my_businesses(),
  '[{"id": "00000000-0000-0000-0000-00000008000b", "name": "Bob Locks", "owner": false, "features": ["address_search", "emails", "photos"], "locationOn": false},
    {"id": "00000000-0000-0000-0000-00000008000a", "name": "Key Pro", "owner": true, "features": ["address_search", "emails", "photos"], "locationOn": false}]'::jsonb,
  'a person who owns A and is a tech in B gets both by name, owner only for A; a removed business is left out');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800b0', 'jovi_api');
select is(identity.my_businesses(),
  '[{"id": "00000000-0000-0000-0000-00000008000b", "name": "Bob Locks", "owner": true, "features": ["address_search", "emails", "photos"], "locationOn": false}]'::jsonb,
  'the owner of business B never sees business A');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a4', 'jovi_api');
select is(identity.my_businesses(), '[]'::jsonb, 'a turned off tech gets an empty list');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a5', 'jovi_api');
select is(identity.my_businesses(), '[]'::jsonb, 'a tech whose membership was removed gets an empty list');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a6', 'jovi_api');
select is(identity.my_businesses(), '[]'::jsonb, 'a member whose role was removed gets an empty list');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a7', 'jovi_api');
select is(identity.my_businesses(), '[]'::jsonb, 'a removed person gets an empty list');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a0', 'authenticated');
select throws_ok($$ select identity.my_businesses() $$, '42501', null,
  'the app (authenticated) may not call it');

select pg_temp.as_caller('00000000-0000-0000-0000-0000000800a0', 'anon');
select throws_ok($$ select identity.my_businesses() $$, '42501', null, 'anon may not call it');

-- B677: the keys that are on. Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md
reset role;
create function pg_temp.keys_of_bob() returns jsonb language sql as
  $$ select identity.my_businesses() -> 0 -> 'features' $$;

update billing.plan_features set month_limit = 0 where plan = 'early_access' and feature = 'address_search';
update billing.features set paused_since = now() where key = 'address_search';
select pg_temp.as_caller('00000000-0000-0000-0000-0000000800b0', 'jovi_api');
select is(pg_temp.keys_of_bob(), '["address_search", "emails", "photos"]'::jsonb,
  'Given a feature that is on but at its limit or paused, when the list is read, then its key is still there');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(identity.my_businesses() -> 0) k),
  array['features', 'id', 'locationOn', 'name', 'owner'],
  'Given any member, when they read their businesses, then each has the keys that are on and their own location switch, with no plan, number or price');

reset role;
insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
values ('00000000-0000-0000-0000-00000008000b', 'emails', 'counts', false, null);
select pg_temp.as_caller('00000000-0000-0000-0000-0000000800b0', 'jovi_api');
select is(pg_temp.keys_of_bob(), '["address_search", "photos"]'::jsonb,
  'Given a feature turned off, when the list is read again, then its key is gone');

select * from finish();
rollback;
