-- B483: the caller's own name, through identity.my_name for jovi_api only.
-- Spec: agent-os/specs/2026-12-23-0042-login-person-name
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Olive owns Key Pro and Tess is her tech; Dan is removed.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000048300a0', '+15550048301', now()),
  ('00000000-0000-0000-0000-0000048300a1', '+15550048302', now()),
  ('00000000-0000-0000-0000-0000048300a2', '+15550048303', now());
insert into identity.users (id, phone, name, deleted_at) values
  ('00000000-0000-0000-0000-0000048300a0', '+15550048301', 'Olive Owner', null),
  ('00000000-0000-0000-0000-0000048300a1', '+15550048302', 'Tess Tech', null),
  ('00000000-0000-0000-0000-0000048300a2', '+15550048303', 'Dan', now());
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000483000a', 'Key Pro', 'America/Denver', 40);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000048300ad', '00000000-0000-0000-0000-00000483000a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000048300ae', '00000000-0000-0000-0000-00000483000a', 'technician', 'Technician');
insert into identity.memberships (business_id, user_id, role_id) values
  ('00000000-0000-0000-0000-00000483000a', '00000000-0000-0000-0000-0000048300a0', '00000000-0000-0000-0000-0000048300ad'),
  ('00000000-0000-0000-0000-00000483000a', '00000000-0000-0000-0000-0000048300a1', '00000000-0000-0000-0000-0000048300ae');

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person text, role_name text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', person, true);
  execute format('set local role %I', role_name);
end
$$;

select is(
  array(select r from unnest(array['jovi_api', 'authenticated', 'anon', 'service_role']) r
         where has_function_privilege(r, 'identity.my_name()', 'EXECUTE')),
  array['jovi_api'],
  'given the database function, then only jovi_api may run it');

select pg_temp.as_caller('{"sub": "00000000-0000-0000-0000-0000048300a0"}', 'jovi_api');
select is(identity.my_name(), 'Olive Owner', 'an owner gets their own name, not their tech''s');

select pg_temp.as_caller('{"sub": "00000000-0000-0000-0000-0000048300a1"}', 'jovi_api');
select is(identity.my_name(), 'Tess Tech', 'a tech gets their own name');

select pg_temp.as_caller('{"sub": "00000000-0000-0000-0000-0000048300a2"}', 'jovi_api');
select is(identity.my_name(), null, 'a removed person gets no name');

select pg_temp.as_caller('', 'jovi_api');
select is(identity.my_name(), null, 'with no caller there is no name');

select pg_temp.as_caller('{"sub": "00000000-0000-0000-0000-0000048300a0"}', 'authenticated');
select throws_ok($$ select identity.my_name() $$, '42501', null, 'the app (authenticated) may not call it');

select pg_temp.as_caller('{"sub": "00000000-0000-0000-0000-0000048300a0"}', 'anon');
select throws_ok($$ select identity.my_name() $$, '42501', null, 'anon may not call it');

select * from finish();
rollback;
