-- B164: the business time zone for every active member, through identity.member_time_zone for
-- jovi_api only. Spec: agent-os/specs/2026-12-15-1150-business-time-zone
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Olive owns Key Pro, Ann is its tech, Eve was its tech and is disabled, Bob owns Bob Locks.
-- Gone Locks is removed; Olive is still its owner on paper.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000001640a0', '+15550016410', now()),
  ('00000000-0000-0000-0000-0000001640a1', '+15550016411', now()),
  ('00000000-0000-0000-0000-0000001640a4', '+15550016414', now()),
  ('00000000-0000-0000-0000-0000001640b0', '+15550016420', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000001640a0', '+15550016410', 'Olive'),
  ('00000000-0000-0000-0000-0000001640a1', '+15550016411', 'Ann'),
  ('00000000-0000-0000-0000-0000001640a4', '+15550016414', 'Eve'),
  ('00000000-0000-0000-0000-0000001640b0', '+15550016420', 'Bob');
insert into identity.businesses (id, name, time_zone, default_tech_percent, deleted_at) values
  ('00000000-0000-0000-0000-00000016400a', 'Key Pro', 'America/Denver', 40, null),
  ('00000000-0000-0000-0000-00000016400b', 'Bob Locks', 'America/Chicago', 35, null),
  ('00000000-0000-0000-0000-00000016400c', 'Gone Locks', 'America/Phoenix', 35, now());
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000001640ad', '00000000-0000-0000-0000-00000016400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000001640ae', '00000000-0000-0000-0000-00000016400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000001640bd', '00000000-0000-0000-0000-00000016400b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000001640cd', '00000000-0000-0000-0000-00000016400c', 'owner', 'Owner');
insert into identity.memberships (business_id, user_id, role_id, active) values
  ('00000000-0000-0000-0000-00000016400a', '00000000-0000-0000-0000-0000001640a0', '00000000-0000-0000-0000-0000001640ad', true),
  ('00000000-0000-0000-0000-00000016400a', '00000000-0000-0000-0000-0000001640a1', '00000000-0000-0000-0000-0000001640ae', true),
  ('00000000-0000-0000-0000-00000016400a', '00000000-0000-0000-0000-0000001640a4', '00000000-0000-0000-0000-0000001640ae', false),
  ('00000000-0000-0000-0000-00000016400b', '00000000-0000-0000-0000-0000001640b0', '00000000-0000-0000-0000-0000001640bd', true),
  ('00000000-0000-0000-0000-00000016400c', '00000000-0000-0000-0000-0000001640a0', '00000000-0000-0000-0000-0000001640cd', true);

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid, role_name text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute format('set local role %I', role_name);
end
$$;

select has_function('identity', 'member_time_zone', array['uuid'],
  'identity.member_time_zone(uuid) exists');

-- Privileges from the catalog: no error path, so a missing grant reads as false, not a crash.
select is(
  array(select r from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role', 'public']) r
         where exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                        where n.nspname = 'identity' and p.proname = 'member_time_zone')
           and (case when r = 'public'
                     then exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
                                         aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                   where n.nspname = 'identity' and p.proname = 'member_time_zone'
                                     and a.grantee = 0 and a.privilege_type = 'EXECUTE')
                     else has_function_privilege(r, 'identity.member_time_zone(uuid)', 'EXECUTE') end)),
  array['jovi_api'],
  'given the database function, when called by authenticated, anon or service_role, then it is refused; only jovi_api may run it');

select pg_temp.as_caller('00000000-0000-0000-0000-0000001640a0', 'jovi_api');
select is(identity.member_time_zone('00000000-0000-0000-0000-00000016400a'), 'America/Denver',
  'the owner reads the time zone of their business');
select is(identity.member_time_zone('00000000-0000-0000-0000-00000016400b'), null,
  'a member of business A gets null for business B');
select is(identity.member_time_zone('00000000-0000-0000-0000-00000016400c'), null,
  'a member of a removed business gets null');

select pg_temp.as_caller('00000000-0000-0000-0000-0000001640a1', 'jovi_api');
select is(identity.member_time_zone('00000000-0000-0000-0000-00000016400a'), 'America/Denver',
  'a tech reads the time zone of their business');

select pg_temp.as_caller('00000000-0000-0000-0000-0000001640a4', 'jovi_api');
select is(identity.member_time_zone('00000000-0000-0000-0000-00000016400a'), null,
  'a disabled tech gets null');

select pg_temp.as_caller('00000000-0000-0000-0000-0000001640a1', 'authenticated');
select throws_ok(
  $$ select identity.member_time_zone('00000000-0000-0000-0000-00000016400a') $$,
  '42501', null, 'the app (authenticated) may not call it');

select pg_temp.as_caller('00000000-0000-0000-0000-0000001640a1', 'anon');
select throws_ok(
  $$ select identity.member_time_zone('00000000-0000-0000-0000-00000016400a') $$,
  '42501', null, 'anon may not call it');

select * from finish();
rollback;
