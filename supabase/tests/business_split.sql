-- B254 acceptance: read the business default share. Spec: agent-os/specs/2026-12-18-2010-default-share-read
-- The API calls identity.business_split as the role jovi_api, with the caller's token claims set.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Fixtures, written as the database owner. Olive owns Key Pro (default 40%), Ann is its tech.
-- Bob owns Bob Locks (default 35%). Gil owns Gone Co, removed.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-0000002540a0', '+15550025410', now()),
  ('00000000-0000-0000-0000-0000002540a1', '+15550025411', now()),
  ('00000000-0000-0000-0000-0000002540b0', '+15550025420', now()),
  ('00000000-0000-0000-0000-0000002540d0', '+15550025440', now());
insert into identity.users (id, phone, name) values
  ('00000000-0000-0000-0000-0000002540a0', '+15550025410', 'Olive'),
  ('00000000-0000-0000-0000-0000002540a1', '+15550025411', 'Ann'),
  ('00000000-0000-0000-0000-0000002540b0', '+15550025420', 'Bob'),
  ('00000000-0000-0000-0000-0000002540d0', '+15550025440', 'Gil');
insert into identity.businesses (id, name, time_zone, default_tech_percent) values
  ('00000000-0000-0000-0000-00000025400a', 'Key Pro', 'America/New_York', 40),
  ('00000000-0000-0000-0000-00000025400b', 'Bob Locks', 'America/Chicago', 35),
  ('00000000-0000-0000-0000-00000025400c', 'Gone Co', 'America/Chicago', 35);
insert into identity.roles (id, business_id, key, name) values
  ('00000000-0000-0000-0000-0000002540ad', '00000000-0000-0000-0000-00000025400a', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002540ae', '00000000-0000-0000-0000-00000025400a', 'technician', 'Technician'),
  ('00000000-0000-0000-0000-0000002540bd', '00000000-0000-0000-0000-00000025400b', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000002540cd', '00000000-0000-0000-0000-00000025400c', 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select o.b, o.r, p.key
    from identity.permissions p,
         (values ('00000000-0000-0000-0000-00000025400a'::uuid, '00000000-0000-0000-0000-0000002540ad'::uuid),
                 ('00000000-0000-0000-0000-00000025400b', '00000000-0000-0000-0000-0000002540bd'),
                 ('00000000-0000-0000-0000-00000025400c', '00000000-0000-0000-0000-0000002540cd')) o(b, r)
  union all
  select '00000000-0000-0000-0000-00000025400a', '00000000-0000-0000-0000-0000002540ae', k
    from unnest(array['job.accept', 'job.update_status', 'job.close']) k;
insert into identity.memberships (business_id, user_id, role_id, tech_percent, active) values
  ('00000000-0000-0000-0000-00000025400a', '00000000-0000-0000-0000-0000002540a0', '00000000-0000-0000-0000-0000002540ad', null, true),
  ('00000000-0000-0000-0000-00000025400a', '00000000-0000-0000-0000-0000002540a1', '00000000-0000-0000-0000-0000002540ae', 50, true),
  ('00000000-0000-0000-0000-00000025400b', '00000000-0000-0000-0000-0000002540b0', '00000000-0000-0000-0000-0000002540bd', null, true),
  ('00000000-0000-0000-0000-00000025400c', '00000000-0000-0000-0000-0000002540d0', '00000000-0000-0000-0000-0000002540cd', null, true);
update identity.businesses set deleted_at = now() where id = '00000000-0000-0000-0000-00000025400c';

grant usage on schema extensions to jovi_api;

create function pg_temp.as_caller(person uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', 'authenticated')::text, true);
  execute 'set local role jovi_api';
end
$$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end
$$;

-- Short ids: u('a1') is Ann, b('a') is Key Pro.
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000002540' || n)::uuid
$$;
create function pg_temp.b(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000025400' || n)::uuid
$$;

-- Runs a statement as the current caller. A missing function or a refusal comes back as
-- {"error": sqlstate}, so a missing function fails its own test and not the whole file.
create function pg_temp.call(statement text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  execute statement into answer;
  return answer;
exception when others then
  return jsonb_build_object('error', sqlstate);
end
$$;
create function pg_temp.read_split(business uuid) returns jsonb language sql as $$
  select pg_temp.call(format('select identity.business_split(%L)', business))
$$;
create function pg_temp.set_split(business uuid, percent int) returns jsonb language sql as $$
  select pg_temp.call(format('select identity.set_business_split(%L, %s::smallint)', business, percent))
$$;
create function pg_temp.audit_rows() returns int language sql security definer as $$
  select count(*)::int from audit.log where business_id = pg_temp.b('a')
$$;

-- Read ----------------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table first_read as select pg_temp.read_split(pg_temp.b('a')) as answer;
select pg_temp.as_owner();
select is(
  (select answer from first_read),
  jsonb_build_object('outcome', 'found',
    'split', jsonb_build_object('business_id', pg_temp.b('a'), 'default_tech_percent', 40)),
  'Given business A with default percent 40, when its owner calls identity.business_split, then it answers found with default_tech_percent 40'
);

select pg_temp.as_caller(pg_temp.u('a0'));
create temp table after_set as select pg_temp.set_split(pg_temp.b('a'), 45) as changed,
  pg_temp.read_split(pg_temp.b('a')) as answer;
select pg_temp.as_owner();
select is(
  (select (answer -> 'split' ->> 'default_tech_percent')::int from after_set),
  45,
  'Given the owner set A''s default to 45 with set_business_split, when they read it again, then it reads 45'
);

create temp table audit_before as select pg_temp.audit_rows() as n;
select pg_temp.as_caller(pg_temp.u('a0'));
create temp table plain_read as select pg_temp.read_split(pg_temp.b('a')) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select answer ->> 'outcome', pg_temp.audit_rows() - (select n from audit_before) from plain_read$$,
  $$values ('found', 0)$$,
  'Given the read, when it runs, then no audit row is written'
);

-- Removed business: the API answers 404 at its door (a token issued after the removal never
-- lists it). A direct call, or a token from before the removal, meets can() first: 42501, so 403.
select pg_temp.as_caller(pg_temp.u('d0'));
create temp table gone_read as select pg_temp.read_split(pg_temp.b('c')) as answer;
select pg_temp.as_owner();
select is(
  (select answer from gone_read),
  jsonb_build_object('error', '42501'),
  'Given business A was removed, when its owner calls identity.business_split, then it raises 42501'
);

-- Permissions ---------------------------------------------------------------------------------

select pg_temp.as_caller(pg_temp.u('a1'));
create temp table tech_read as select pg_temp.read_split(pg_temp.b('a')) as own,
  pg_temp.read_split(pg_temp.b('b')) as other;
select pg_temp.as_caller(pg_temp.u('a0'));
create temp table owner_other as select pg_temp.read_split(pg_temp.b('b')) as other;
select pg_temp.as_owner();
select results_eq(
  $$select t.own ->> 'error', t.other ->> 'error', o.other ->> 'error' from tech_read t, owner_other o$$,
  $$values ('42501', '42501', '42501')$$,
  'Given a caller without team.manage in a business, when they call identity.business_split in the database, then it raises 42501, for another business too'
);

-- Live check: the database reads rights now, not from the token. Bob owns Bob Locks.
update identity.role_permissions set deleted_at = now()
 where role_id = pg_temp.u('bd') and permission_key = 'team.manage';
select pg_temp.as_caller(pg_temp.u('b0'));
create temp table key_removed as select pg_temp.read_split(pg_temp.b('b')) as answer;
select pg_temp.as_owner();
update identity.role_permissions set deleted_at = null
 where role_id = pg_temp.u('bd') and permission_key = 'team.manage';
update identity.memberships set active = false
 where business_id = pg_temp.b('b') and user_id = pg_temp.u('b0');
select pg_temp.as_caller(pg_temp.u('b0'));
create temp table member_inactive as select pg_temp.read_split(pg_temp.b('b')) as answer;
select pg_temp.as_owner();
select results_eq(
  $$select k.answer ->> 'error', m.answer ->> 'error' from key_removed k, member_inactive m$$,
  $$values ('42501', '42501')$$,
  'Given a token minted while the owner could manage the team, when team.manage is taken from their role or their membership is made inactive, then identity.business_split raises 42501'
);

select is(
  (select coalesce(array_agg(r order by r), '{}')
     from (values ('anon'), ('authenticated'), ('service_role'), ('public'), ('jovi_api')) roles(r)
    where has_function_privilege(r, to_regprocedure('identity.business_split(uuid)')::oid, 'EXECUTE')),
  array['jovi_api'],
  'Given identity.business_split, when grants are read, then only `jovi_api` may run it'
);

select * from finish();
rollback;
