-- B597: the saved tax rate for who prices jobs, through identity.business_tax_rate for jovi_api only.
-- Spec: agent-os/specs/2026-12-24-0643-phone-estimates (acceptance, "API: the saved tax rate").
-- The same lines through the real route are in business-tax-rate.routes.db.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.id(tag text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-000000597' || tag)::uuid
$$;

-- Olive owns Bright Home, Ann is its tech, Sam its helper (no job.close), Eve was its tech and is disabled.
-- Bob owns Fast Fix, where Ben is a tech; it saved no rate. Gone Home is removed; Olive still owns it on paper.
insert into auth.users (id, phone, phone_confirmed_at)
  select pg_temp.id(tag), '+1555005970' || n, now()
    from (values ('a00', 0), ('a01', 1), ('a02', 2), ('a03', 3), ('b00', 4), ('b01', 5), ('f00', 6)) p (tag, n);
insert into identity.users (id, phone, name)
  select pg_temp.id(tag), '+1555005970' || n, name
    from (values ('a00', 0, 'Olive'), ('a01', 1, 'Ann'), ('a02', 2, 'Sam'), ('a03', 3, 'Eve'),
                 ('b00', 4, 'Bob'), ('b01', 5, 'Ben'), ('f00', 6, 'Nobody')) p (tag, n, name);
insert into identity.businesses (id, name, time_zone, tax_basis_points, deleted_at) values
  (pg_temp.id('00a'), 'Bright Home', 'America/Denver', 825, null),
  (pg_temp.id('00b'), 'Fast Fix', 'America/Chicago', null, null),
  (pg_temp.id('00c'), 'Gone Home', 'America/Phoenix', 700, now());
insert into identity.roles (id, business_id, key, name) values
  (pg_temp.id('ad0'), pg_temp.id('00a'), 'owner', 'Owner'),
  (pg_temp.id('ad1'), pg_temp.id('00a'), 'technician', 'Technician'),
  (pg_temp.id('ad2'), pg_temp.id('00a'), 'helper', 'Helper'),
  (pg_temp.id('bd0'), pg_temp.id('00b'), 'owner', 'Owner'),
  (pg_temp.id('bd1'), pg_temp.id('00b'), 'technician', 'Technician'),
  (pg_temp.id('cd0'), pg_temp.id('00c'), 'owner', 'Owner');
insert into identity.role_permissions (business_id, role_id, permission_key)
  select r.business_id, r.id, p.key
    from identity.roles r cross join identity.permissions p
   where r.id::text like '00000000-0000-0000-0000-000000597%'
     and (r.key = 'owner' or (r.key = 'technician' and p.key in ('job.accept', 'job.close'))
          or (r.key = 'helper' and p.key = 'job.accept'));
insert into identity.memberships (business_id, user_id, role_id, active) values
  (pg_temp.id('00a'), pg_temp.id('a00'), pg_temp.id('ad0'), true),
  (pg_temp.id('00a'), pg_temp.id('a01'), pg_temp.id('ad1'), true),
  (pg_temp.id('00a'), pg_temp.id('a02'), pg_temp.id('ad2'), true),
  (pg_temp.id('00a'), pg_temp.id('a03'), pg_temp.id('ad1'), false),
  (pg_temp.id('00b'), pg_temp.id('b00'), pg_temp.id('bd0'), true),
  (pg_temp.id('00b'), pg_temp.id('b01'), pg_temp.id('bd1'), true),
  (pg_temp.id('00c'), pg_temp.id('a00'), pg_temp.id('cd0'), true);

-- The function's answer as text, or its error code: one missing function fails each line, not the file.
create function pg_temp.asks(person text, business text) returns text language plpgsql as $$
declare
  answer jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.id(person), 'role', 'authenticated')::text, true);
  execute 'select identity.business_tax_rate($1)' into answer using pg_temp.id(business);
  return answer::text;
exception when others then
  return sqlstate;
end
$$;

select has_function('identity', 'business_tax_rate', array['uuid'],
  'identity.business_tax_rate(uuid) exists');

select is(
  (select case when count(p.oid) = 0 then 'missing'
               else coalesce(string_agg(r, ',' order by r) filter (where
                 case when r = 'public'
                      then exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                    where a.grantee = 0 and a.privilege_type = 'EXECUTE')
                      else has_function_privilege(r, p.oid, 'EXECUTE') end), 'none') end
     from unnest(array['anon', 'authenticated', 'service_role', 'jovi_api', 'public']) r
     left join pg_proc p on p.pronamespace = 'identity'::regnamespace and p.proname = 'business_tax_rate'),
  'jovi_api',
  'Given `identity.business_tax_rate`, then only `jovi_api` may run it');

-- As jsonb, so spaces and the order of the keys don't count; nothing but these two may be there.
select is(pg_temp.asks('a01', '00a'), '{"outcome": "found", "tax_basis_points": 825}'::jsonb::text,
  'Given a business with a rate of 825, when its tech asks, then the answer is 825, and nothing else about the business');
select is(pg_temp.asks('a00', '00a'), '{"outcome": "found", "tax_basis_points": 825}'::jsonb::text,
  'Given a business with a rate of 825, when its owner asks, then the answer is 825');
update identity.businesses set tax_basis_points = 0 where id = pg_temp.id('00a');
select is(pg_temp.asks('a01', '00a'), '{"outcome": "found", "tax_basis_points": 0}'::jsonb::text,
  'Given a saved 0, when a tech asks, then the answer is 0');
select is(pg_temp.asks('b01', '00b'), '{"outcome": "found", "tax_basis_points": null}'::jsonb::text,
  'Given a business with no rate, when a tech asks, then the answer is null');
select is(pg_temp.asks('a02', '00a'), '42501',
  'Given a member without `job.close`, when they ask, then it is refused');
delete from identity.role_permissions
 where role_id = pg_temp.id('ad1') and permission_key = 'job.close';
select is(pg_temp.asks('a01', '00a'), '42501',
  'Given a tech who lost `job.close`, when they ask, then it is refused (checked live)');
select is(
  pg_temp.asks('b01', '00a') || pg_temp.asks('a03', '00a') || pg_temp.asks('f00', '00a'),
  repeat('{"outcome": "not_found"}'::jsonb::text, 3),
  'Given a tech of business B, a disabled member of A or someone in no business, when they ask for A, then not_found');
select is(pg_temp.asks('a00', '00c'), '{"outcome": "not_found"}'::jsonb::text,
  'Given a removed business, when its owner asks, then not_found');
select is(pg_temp.asks('a00', 'fff'), '{"outcome": "not_found"}'::jsonb::text,
  'Given no such business, when it is asked for, then not_found');

select * from finish();
rollback;
